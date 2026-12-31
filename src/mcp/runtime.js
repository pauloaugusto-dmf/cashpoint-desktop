#!/usr/bin/env node
// src/mcp/runtime.js
// Servidor MCP (somente leitura) para expor dados financeiros do Cashpoint Desktop via stdio.

const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');

const pkg = require('../../package.json');
const { readOverview } = require('./db');
const {
  generateAiFinancialReport,
  getMonthSummary,
  getCardsUsage,
  getProjection,
  listExpenses,
  getPlannedItemsSummary,
} = require('./queries');

const TOOLS = [
  {
    name: 'get_financial_report',
    description:
      'Gera o relatório financeiro completo do Cashpoint em Markdown estruturado (resumo executivo, contas, cartões, categorias vs média histórica, projeção de 12 meses, evolução mensal, desejos/planos, compromissos ativos e histórico de lançamentos). Ideal para análises amplas, diagnósticos ou simulações.',
    inputSchema: {
      type: 'object',
      properties: {
        reference_month: {
          type: 'string',
          description: 'Mês de referência no formato YYYY-MM (opcional; padrão: mês atual).',
        },
        monthly_income_brl: {
          type: 'number',
          description:
            'Renda mensal líquida em reais (BRL) para sobrescrever o salário salvo nas configurações (opcional).',
        },
        main_goal: {
          type: 'string',
          description: 'Objetivo financeiro principal para contextualizar o relatório (opcional).',
        },
        notes: {
          type: 'string',
          description: 'Observações adicionais de contexto (opcional).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_month_summary',
    description:
      'Retorna o resumo estruturado de um mês: saldo total em contas, despesas totais/pagas/pendentes, comprometimento fixo, sobra mensal estimada, dívida futura em parcelas, detalhamento por conta e gastos por categoria.',
    inputSchema: {
      type: 'object',
      properties: {
        month: {
          type: 'string',
          description: 'Mês de competência no formato YYYY-MM (opcional; padrão: mês atual).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_expenses',
    description:
      'Lista e filtra despesas do Cashpoint. Quando `month` é informado, projeta corretamente parcelas e recorrentes daquele mês. Todos os filtros são opcionais e podem ser combinados.',
    inputSchema: {
      type: 'object',
      properties: {
        month: {
          type: 'string',
          description: 'Mês de competência no formato YYYY-MM (opcional).',
        },
        category: {
          type: 'string',
          description: 'Filtro parcial pelo nome da categoria (ex.: "Alimentação").',
        },
        card: {
          type: 'string',
          description: 'Filtro parcial pelo nome do cartão de crédito.',
        },
        account: {
          type: 'string',
          description: 'Filtro parcial pelo nome da conta.',
        },
        frequency_type: {
          type: 'string',
          enum: ['recurring', 'installment', 'one_time'],
          description: 'Tipo de frequência: recurring, installment ou one_time.',
        },
        status: {
          type: 'string',
          enum: ['paid', 'pending'],
          description: 'Status de pagamento: paid ou pending.',
        },
        search: {
          type: 'string',
          description: 'Busca parcial na descrição da despesa.',
        },
        active_only: {
          type: 'boolean',
          description:
            'Quando `month` não é informado, retorna apenas despesas ativas por padrão (true). Passe false para incluir pausadas/inativas.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_cards_usage',
    description:
      'Retorna o uso de todos os cartões de crédito: limite, fatura atual (total, pago e pendente), parcelas futuras comprometidas, limite livre estimado, percentual de uso, datas de fechamento/vencimento e itens da fatura.',
    inputSchema: {
      type: 'object',
      properties: {
        month: {
          type: 'string',
          description: 'Mês de referência no formato YYYY-MM (opcional; padrão: mês atual).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_projection',
    description:
      'Projeta o fluxo de despesas comprometidas (recorrentes + parcelas + estimativas de custo de vida) para os próximos N meses, incluindo a sobra estimada e quais parcelamentos encerram em cada mês.',
    inputSchema: {
      type: 'object',
      properties: {
        reference_month: {
          type: 'string',
          description: 'Mês base da projeção no formato YYYY-MM (opcional; padrão: mês atual).',
        },
        months: {
          type: 'integer',
          minimum: 1,
          maximum: 36,
          description: 'Quantidade de meses futuros para projetar (padrão: 12, máximo: 36).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_planned_items',
    description:
      'Lista os itens de Desejos & Planos ordenados por prioridade, com valor estimado e quantos meses de sobra mensal seriam necessários para cada item.',
    inputSchema: {
      type: 'object',
      properties: {
        reference_month: {
          type: 'string',
          description:
            'Mês de referência no formato YYYY-MM para cálculo da sobra mensal estimada (opcional; padrão: mês atual).',
        },
      },
      additionalProperties: false,
    },
  },
];

const server = new Server(
  {
    name: 'cashpoint-mcp',
    version: pkg.version || '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  try {
    const overview = await readOverview();

    switch (name) {
      case 'get_financial_report': {
        const options = {
          referenceMonth: args.reference_month,
          monthlyIncomeCents:
            typeof args.monthly_income_brl === 'number' && args.monthly_income_brl > 0
              ? Math.round(args.monthly_income_brl * 100)
              : undefined,
          mainGoal: args.main_goal,
          notes: args.notes,
        };
        const markdown = generateAiFinancialReport(overview, options);
        return {
          content: [{ type: 'text', text: markdown }],
        };
      }

      case 'get_month_summary': {
        const data = getMonthSummary(overview, args.month);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      }

      case 'list_expenses': {
        const data = listExpenses(overview, args);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      }

      case 'get_cards_usage': {
        const data = getCardsUsage(overview, args.month);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      }

      case 'get_projection': {
        const data = getProjection(overview, args.reference_month, args.months);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      }

      case 'get_planned_items': {
        const data = getPlannedItemsSummary(overview, args.reference_month);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      }

      default:
        return {
          isError: true,
          content: [{ type: 'text', text: `Tool desconhecida: ${name}` }],
        };
    }
  } catch (err) {
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: `Erro ao executar ${name}: ${err?.message || String(err)}`,
        },
      ],
    };
  }
});

async function startServer() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[cashpoint-mcp] Servidor MCP iniciado via stdio (somente leitura).');
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[cashpoint-mcp] Erro fatal:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
