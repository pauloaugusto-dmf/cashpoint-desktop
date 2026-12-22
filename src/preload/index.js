// src/preload/index.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Overview
  getOverview: () => ipcRenderer.invoke('finance:getOverview'),

  // Accounts
  getAccounts: () => ipcRenderer.invoke('accounts:get'),
  addAccount: (account) => ipcRenderer.invoke('accounts:add', account),
  updateAccount: (id, account) => ipcRenderer.invoke('accounts:update', id, account),
  deleteAccount: (id) => ipcRenderer.invoke('accounts:delete', id),

  // Credit Cards
  getCreditCards: () => ipcRenderer.invoke('cards:get'),
  addCreditCard: (card) => ipcRenderer.invoke('cards:add', card),
  updateCreditCard: (id, card) => ipcRenderer.invoke('cards:update', id, card),
  deleteCreditCard: (id) => ipcRenderer.invoke('cards:delete', id),

  // Categories
  getCategories: () => ipcRenderer.invoke('categories:get'),
  addCategory: (category) => ipcRenderer.invoke('categories:add', category),
  updateCategory: (id, category) => ipcRenderer.invoke('categories:update', id, category),
  deleteCategory: (id) => ipcRenderer.invoke('categories:delete', id),

  // Expenses
  getExpenses: () => ipcRenderer.invoke('expenses:get'),
  addExpense: (expense) => ipcRenderer.invoke('expenses:add', expense),
  updateExpense: (id, expense) => ipcRenderer.invoke('expenses:update', id, expense),
  toggleExpensePaid: (id, isPaid, competenceMonth) => ipcRenderer.invoke('expenses:togglePaid', id, isPaid, competenceMonth),
  toggleExpensesPaid: (ids, isPaid, competenceMonth) => ipcRenderer.invoke('expenses:toggleMultiplePaid', ids, isPaid, competenceMonth),
  toggleExpenseActive: (id, isActive) => ipcRenderer.invoke('expenses:toggleActive', id, isActive),
  deleteExpense: (id) => ipcRenderer.invoke('expenses:delete', id),

  // Planned Items (Desejos & Planos)
  getPlannedItems: () => ipcRenderer.invoke('plannedItems:get'),
  addPlannedItem: (item) => ipcRenderer.invoke('plannedItems:add', item),
  updatePlannedItem: (id, item) => ipcRenderer.invoke('plannedItems:update', id, item),
  deletePlannedItem: (id) => ipcRenderer.invoke('plannedItems:delete', id),

  // App Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSetting: (key, value) => ipcRenderer.invoke('settings:set', key, value),

  // Backup & Restore
  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),
  exportAiReport: (options) => ipcRenderer.invoke('data:exportAiReport', options),
});

contextBridge.exposeInMainWorld('windowControls', {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
});
