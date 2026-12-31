// src/mcp/queries.js
// Consultas financeiras estruturadas para as tools do servidor MCP do Cashpoint.

const {
  generateAiFinancialReport,
  formatBRL,
  formatYearMonth,
  parseYearMonth,
  getExpenseCompetence,
  getExpensesForMonth,
  getRemainingFutureInstallments,
  formatPaymentMethod,
  translateFrequency,
  translatePriority,
} = require('../main/aiReportGenerator');

function centsToReais(cents) {
  return Number(((cents || 0) / 100).toFixed(2));
}

function moneyObj(cents) {
  if (cents === null || cents === undefined) return null;
  return {
    amount_brl: centsToReais(cents),
    formatted: formatBRL(cents),
  };
}

function resolveRefMonth(referenceMonth) {
  const now = new Date();
  if (referenceMonth) {
    const parsed = parseYearMonth(referenceMonth);
    if (!parsed) {
      throw new Error(
        `Formato de mês inválido: "${referenceMonth}". Use YYYY-MM (ex.: 2026-04).`
      );
    }
    return parsed;
  }
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function buildPaymentsMap(overview) {
  const map = new Map();
  for (const p of overview?.expensePayments || []) {
    map.set(`${p.expense_id}:${p.competence_month}`, p.is_paid ? 1 : 0);
  }
  return map;
}

function getSettingsBudgets(overview) {
  const settings = overview?.settings || {};
  const monthlySalaryCents = parseInt(settings.monthly_salary_cents || '0', 10) || 0;
  const monthlyFoodBudgetCents = Math.max(
    0,
    parseInt(settings.monthly_food_budget_cents || '0', 10) || 0
  );
  const monthlyFixedBillsBudgetCents = Math.max(
    0,
    parseInt(settings.monthly_fixed_bills_budget_cents || '0', 10) || 0
  );
  const monthlyEstimatedLivingCostCents =
    monthlyFoodBudgetCents + monthlyFixedBillsBudgetCents;

  return {
    monthlySalaryCents: monthlySalaryCents > 0 ? monthlySalaryCents : null,
    monthlyFoodBudgetCents,
    monthlyFixedBillsBudgetCents,
    monthlyEstimatedLivingCostCents,
  };
}

function getMonthSummary(overview, referenceMonth) {
  const ref = resolveRefMonth(referenceMonth);
  const refMonthStr = formatYearMonth(ref.year, ref.monthIndex);
  const paymentsMap = buildPaymentsMap(overview);
  const budgets = getSettingsBudgets(overview);

  const accounts = overview?.accounts || [];
  const expenses = overview?.expenses || [];

  const monthExpenses = getExpensesForMonth(
    expenses,
    ref.year,
    ref.monthIndex,
    ref.year,
    ref.monthIndex,
    paymentsMap
  );

  const totalBalanceCents = accounts.reduce((s, a) => s + (a.balance_cents || 0), 0);
  const monthTotalCents = monthExpenses.reduce((s, e) => s + (e.amount_cents || 0), 0);
  const monthPaidCents = monthExpenses
    .filter((e) => e.is_paid === 1)
    .reduce((s, e) => s + (e.amount_cents || 0), 0);
  const monthPendingCents = monthExpenses
    .filter((e) => !e.is_paid)
    .reduce((s, e) => s + (e.amount_cents || 0), 0);
  const fixedCommitmentCents = monthExpenses
    .filter((e) => e.frequency_type === 'recurring' || e.frequency_type === 'installment')
    .reduce((s, e) => s + (e.amount_cents || 0), 0);

  const projectedEndOfMonthBalanceCents = totalBalanceCents - monthPendingCents;
  const estimatedMonthlySurplusCents =
    budgets.monthlySalaryCents !== null
      ? budgets.monthlySalaryCents - monthTotalCents - budgets.monthlyEstimatedLivingCostCents
      : null;

  const totalFutureInstallmentDebtCents = expenses
    .filter((e) => e.frequency_type === 'installment' && e.is_active !== 0)
    .reduce((sum, exp) => {
      const rem = getRemainingFutureInstallments(exp, ref.year, ref.monthIndex);
      return sum + rem * (exp.amount_cents || 0);
    }, 0);

  // Breakdown por categoria no mês
  const categoryTotals = new Map();
  for (const exp of monthExpenses) {
    const cat = exp.category_name || 'Sem Categoria';
    categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + (exp.amount_cents || 0));
  }
  const byCategory = Array.from(categoryTotals.entries())
    .map(([category, cents]) => ({
      category,
      total: moneyObj(cents),
      percent_of_month:
        monthTotalCents > 0 ? Number(((cents / monthTotalCents) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total.amount_brl - a.total.amount_brl);

  // Breakdown por conta
  const accountsSummary = accounts.map((acc) => {
    const accExps = monthExpenses.filter(
      (e) => e.target_type === 'account' && e.account_id === acc.id
    );
    const total = accExps.reduce((s, e) => s + (e.amount_cents || 0), 0);
    const pending = accExps
      .filter((e) => !e.is_paid)
      .reduce((s, e) => s + (e.amount_cents || 0), 0);
    return {
      id: acc.id,
      name: acc.name,
      balance: moneyObj(acc.balance_cents),
      month_expenses: moneyObj(total),
      month_pending: moneyObj(pending),
    };
  });

  return {
    reference_month: refMonthStr,
    currency: 'BRL',
    income_and_budgets: {
      monthly_salary: moneyObj(budgets.monthlySalaryCents),
      monthly_food_budget: moneyObj(budgets.monthlyFoodBudgetCents),
      monthly_fixed_bills_budget: moneyObj(budgets.monthlyFixedBillsBudgetCents),
      monthly_estimated_living_cost: moneyObj(budgets.monthlyEstimatedLivingCostCents),
    },
    kpis: {
      total_accounts_balance: moneyObj(totalBalanceCents),
      month_total_expenses: moneyObj(monthTotalCents),
      month_paid_expenses: moneyObj(monthPaidCents),
      month_pending_expenses: moneyObj(monthPendingCents),
      fixed_commitment: moneyObj(fixedCommitmentCents),
      projected_end_of_month_balance: moneyObj(projectedEndOfMonthBalanceCents),
      estimated_monthly_surplus: moneyObj(estimatedMonthlySurplusCents),
      total_future_installment_debt: moneyObj(totalFutureInstallmentDebtCents),
      active_expenses_count: monthExpenses.length,
    },
    accounts: accountsSummary,
    by_category: byCategory,
  };
}

function getCardsUsage(overview, referenceMonth) {
  const ref = resolveRefMonth(referenceMonth);
  const refMonthStr = formatYearMonth(ref.year, ref.monthIndex);
  const paymentsMap = buildPaymentsMap(overview);
  const creditCards = overview?.creditCards || [];
  const expenses = overview?.expenses || [];

  const currentMonthExpenses = getExpensesForMonth(
    expenses,
    ref.year,
    ref.monthIndex,
    ref.year,
    ref.monthIndex,
    paymentsMap
  );

  const cards = creditCards.map((card) => {
    const cardCurrentExps = currentMonthExpenses.filter(
      (e) => e.target_type === 'card' && e.credit_card_id === card.id
    );
    const currentInvoiceCents = cardCurrentExps.reduce((s, e) => s + (e.amount_cents || 0), 0);
    const paidInvoiceCents = cardCurrentExps
      .filter((e) => e.is_paid === 1)
      .reduce((s, e) => s + (e.amount_cents || 0), 0);
    const pendingInvoiceCents = currentInvoiceCents - paidInvoiceCents;

    const futureInstallmentsCents = expenses
      .filter(
        (e) =>
          e.target_type === 'card' &&
          e.credit_card_id === card.id &&
          e.frequency_type === 'installment' &&
          e.is_active !== 0
      )
      .reduce((s, exp) => {
        const rem = getRemainingFutureInstallments(exp, ref.year, ref.monthIndex);
        return s + rem * (exp.amount_cents || 0);
      }, 0);

    const totalCommittedCents = currentInvoiceCents + futureInstallmentsCents;
    const limitCents = card.limit_cents || 0;
    const freeLimitCents = Math.max(0, limitCents - totalCommittedCents);
    const usagePercent =
      limitCents > 0 ? Number(((totalCommittedCents / limitCents) * 100).toFixed(1)) : null;

    return {
      id: card.id,
      name: card.name,
      closing_day: card.closing_day,
      due_day: card.due_day,
      limit: moneyObj(limitCents),
      current_invoice: moneyObj(currentInvoiceCents),
      current_invoice_paid: moneyObj(paidInvoiceCents),
      current_invoice_pending: moneyObj(pendingInvoiceCents),
      future_installments: moneyObj(futureInstallmentsCents),
      total_committed: moneyObj(totalCommittedCents),
      estimated_free_limit: moneyObj(freeLimitCents),
      usage_percent: usagePercent,
      current_invoice_items: cardCurrentExps.map((e) => ({
        id: e.id,
        description: e.description,
        category: e.category_name || 'Sem Categoria',
        frequency: translateFrequency(e.frequency_type),
        installment:
          e.frequency_type === 'installment'
            ? `${e.current_installment || 1}/${e.total_installments || 1}`
            : null,
        amount: moneyObj(e.amount_cents),
        is_paid: e.is_paid === 1,
      })),
    };
  });

  return {
    reference_month: refMonthStr,
    cards,
  };
}

function getProjection(overview, referenceMonth, months = 12) {
  const ref = resolveRefMonth(referenceMonth);
  const refMonthStr = formatYearMonth(ref.year, ref.monthIndex);
  const clampedMonths = Math.min(36, Math.max(1, Number(months) || 12));
  const paymentsMap = buildPaymentsMap(overview);
  const budgets = getSettingsBudgets(overview);
  const expenses = overview?.expenses || [];

  const projection = [];
  for (let offset = 1; offset <= clampedMonths; offset++) {
    const d = new Date(ref.year, ref.monthIndex + offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const label = formatYearMonth(y, m);
    const mExps = getExpensesForMonth(
      expenses,
      y,
      m,
      ref.year,
      ref.monthIndex,
      paymentsMap
    );

    const recCents = mExps
      .filter((e) => e.frequency_type === 'recurring')
      .reduce((s, e) => s + (e.amount_cents || 0), 0);
    const instExps = mExps.filter((e) => e.frequency_type === 'installment');
    const instCents = instExps.reduce((s, e) => s + (e.amount_cents || 0), 0);
    const totalCommittedCents =
      recCents + instCents + budgets.monthlyEstimatedLivingCostCents;
    const surplusCents =
      budgets.monthlySalaryCents !== null
        ? budgets.monthlySalaryCents - totalCommittedCents
        : null;

    const endingInstallments = instExps
      .filter((e) => e.current_installment === (e.total_installments || 1))
      .map((e) => ({
        description: e.description,
        installment: `${e.current_installment}/${e.total_installments}`,
        freed_monthly_amount: moneyObj(e.amount_cents),
      }));

    projection.push({
      month: label,
      recurring: moneyObj(recCents),
      installments: moneyObj(instCents),
      estimated_living_cost: moneyObj(budgets.monthlyEstimatedLivingCostCents),
      total_committed: moneyObj(totalCommittedCents),
      estimated_surplus: moneyObj(surplusCents),
      ending_installments: endingInstallments,
    });
  }

  return {
    reference_month: refMonthStr,
    months_projected: clampedMonths,
    monthly_salary: moneyObj(budgets.monthlySalaryCents),
    projection,
  };
}

function listExpenses(overview, filters = {}) {
  const expenses = overview?.expenses || [];
  const paymentsMap = buildPaymentsMap(overview);
  const now = new Date();
  const refNow = { year: now.getFullYear(), monthIndex: now.getMonth() };

  let items;
  let targetMonthStr = null;

  if (filters.month) {
    const parsed = resolveRefMonth(filters.month);
    targetMonthStr = formatYearMonth(parsed.year, parsed.monthIndex);
    items = getExpensesForMonth(
      expenses,
      parsed.year,
      parsed.monthIndex,
      refNow.year,
      refNow.monthIndex,
      paymentsMap
    );
  } else {
    items = expenses.map((e) => ({ ...e }));
    if (filters.active_only !== false) {
      items = items.filter((e) => e.is_active !== 0);
    }
  }

  if (filters.category) {
    const needle = String(filters.category).trim().toLowerCase();
    items = items.filter((e) =>
      (e.category_name || 'Sem Categoria').toLowerCase().includes(needle)
    );
  }

  if (filters.card) {
    const needle = String(filters.card).trim().toLowerCase();
    items = items.filter(
      (e) =>
        e.target_type === 'card' &&
        (e.credit_card_name || '').toLowerCase().includes(needle)
    );
  }

  if (filters.account) {
    const needle = String(filters.account).trim().toLowerCase();
    items = items.filter(
      (e) =>
        e.target_type === 'account' &&
        (e.account_name || '').toLowerCase().includes(needle)
    );
  }

  if (filters.frequency_type) {
    items = items.filter((e) => e.frequency_type === filters.frequency_type);
  }

  if (filters.status === 'paid') {
    items = items.filter((e) => e.is_paid === 1);
  } else if (filters.status === 'pending') {
    items = items.filter((e) => !e.is_paid);
  }

  if (filters.search) {
    const needle = String(filters.search).trim().toLowerCase();
    items = items.filter((e) =>
      (e.description || '').toLowerCase().includes(needle)
    );
  }

  const totalCents = items.reduce((s, e) => s + (e.amount_cents || 0), 0);

  return {
    month: targetMonthStr,
    count: items.length,
    total: moneyObj(totalCents),
    expenses: items.map((e) => {
      const comp = getExpenseCompetence(e, now);
      return {
        id: e.id,
        description: e.description,
        category: e.category_name || 'Sem Categoria',
        frequency_type: e.frequency_type,
        frequency_label: translateFrequency(e.frequency_type),
        installment:
          e.frequency_type === 'installment'
            ? `${e.current_installment || 1}/${e.total_installments || 1}`
            : null,
        amount: moneyObj(e.amount_cents),
        payment_method: formatPaymentMethod(e),
        competence_month:
          e.competence_month || formatYearMonth(comp.year, comp.monthIndex),
        due_day: e.due_day || null,
        is_paid: e.is_paid === 1,
        is_active: e.is_active !== 0,
      };
    }),
  };
}

function getPlannedItemsSummary(overview, referenceMonth) {
  const summary = getMonthSummary(overview, referenceMonth);
  const surplusBrl = summary.kpis.estimated_monthly_surplus?.amount_brl ?? null;
  const plannedItems = overview?.plannedItems || [];
  const totalCents = plannedItems.reduce(
    (s, p) => s + (p.estimated_amount_cents || 0),
    0
  );

  return {
    reference_month: summary.reference_month,
    estimated_monthly_surplus: summary.kpis.estimated_monthly_surplus,
    total_planned: moneyObj(totalCents),
    count: plannedItems.length,
    items: plannedItems.map((p) => {
      const amountBrl = centsToReais(p.estimated_amount_cents);
      const monthsOfSurplus =
        surplusBrl && surplusBrl > 0 && amountBrl > 0
          ? Number((amountBrl / surplusBrl).toFixed(1))
          : null;
      return {
        id: p.id,
        name: p.name,
        category: p.category_name || 'Sem Categoria',
        priority: p.priority,
        priority_label: translatePriority(p.priority),
        estimated_amount: moneyObj(p.estimated_amount_cents),
        estimated_months_of_surplus: monthsOfSurplus,
        notes: p.notes || null,
      };
    }),
  };
}

module.exports = {
  generateAiFinancialReport,
  getMonthSummary,
  getCardsUsage,
  getProjection,
  listExpenses,
  getPlannedItemsSummary,
};
