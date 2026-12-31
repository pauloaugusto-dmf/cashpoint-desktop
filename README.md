# Cashpoint Desktop

Gerenciador financeiro pessoal para desktop construído com Electron, React, Vite, Tailwind CSS e SQLite.

## 🚀 Tecnologias

- **Electron**: Framework desktop multiplataforma
- **React 18 + Vite**: Interface rápida e moderna
- **Tailwind CSS**: Estilização com suporte a temas e layout frameless
- **SQLite (sqlite3 + sqlite)**: Armazenamento persistente local no diretório de usuário (`userData`)
- **Lucide React & Sonner**: Ícones e notificações toast

## 📦 Instalação e Execução

### 1. Instalar dependências
```bash
npm install
```

### 2. Modo de Desenvolvimento
Inicia o Vite e o Electron com Hot Reload:
```bash
npm run dev
```

### 3. Build do Frontend
```bash
npm run build
```

### 4. Gerar Instalador para Windows (NSIS)
Gera o executável de instalação (`.exe`) na pasta `release/`:
```bash
npm run build:win
```

## 🗄️ Estrutura do Banco Local

O banco de dados SQLite é criado automaticamente no diretório `userData` da aplicação (`cashpoint.sqlite`), contendo:
- **accounts**: Contas bancárias, carteiras e saldos
- **credit_cards**: Cartões de crédito, limites, datas de fechamento e vencimento
- **categories**: Categorias de receitas/despesas
- **expenses**: Lançamentos, parcelamentos, status de liquidação e vínculos

## 🤖 Servidor MCP (Conexão com Agentes de IA)

O projeto inclui um servidor **MCP (Model Context Protocol)** somente leitura via `stdio` em `src/mcp/server.js`, permitindo que agentes de IA (Claude Desktop, Cursor, Antigravity, Claude Code, etc.) consultem seus dados financeiros diretamente sem precisar exportar relatórios manualmente.

### Tools disponíveis
- `get_financial_report`: gera o relatório completo em Markdown estruturado (mesma lógica da exportação do app).
- `get_month_summary`: resumo executivo do mês (saldos, despesas pagas/pendentes, comprometimento fixo, sobra estimada e categorias).
- `list_expenses`: lista e filtra despesas por mês, categoria, cartão, conta, frequência, status ou busca por texto.
- `get_cards_usage`: faturas atuais, parcelas futuras, limite livre estimado e itens de cada cartão.
- `get_projection`: projeção de fluxo mensal para os próximos N meses (padrão 12) e parcelas que encerram.
- `get_planned_items`: lista de Desejos & Planos com estimativa de meses de sobra necessários.

### Como configurar no seu cliente de IA

**Usando o Cashpoint instalado no Windows (sem precisar de Node nem WSL):**

```json
{
  "mcpServers": {
    "cashpoint": {
      "command": "C:\\Users\\<seu-usuario>\\AppData\\Local\\Programs\\Cashpoint\\Cashpoint.exe",
      "args": [
        "C:\\Users\\<seu-usuario>\\AppData\\Local\\Programs\\Cashpoint\\resources\\app.asar\\src\\mcp\\server.js"
      ],
      "env": {
        "ELECTRON_RUN_AS_NODE": "1"
      }
    }
  }
}
```

**Ou rodando direto do repositório em desenvolvimento:**

```json
{
  "mcpServers": {
    "cashpoint": {
      "command": "node",
      "args": ["/caminho/absoluto/para/cashpoint-desktop/src/mcp/server.js"],
      "env": {
        "CASHPOINT_DB_PATH": "/caminho/absoluto/para/cashpoint.sqlite"
      }
    }
  }
}
```

> **Dica:** `CASHPOINT_DB_PATH` é opcional quando o banco está no diretório padrão (`%APPDATA%\Cashpoint\cashpoint.sqlite` ou `%APPDATA%\cashpoint-desktop\cashpoint.sqlite` no Windows; `~/.config/Cashpoint/cashpoint.sqlite` ou `~/.config/cashpoint-desktop/cashpoint.sqlite` no Linux).
