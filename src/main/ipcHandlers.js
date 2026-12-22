// src/main/ipcHandlers.js
const { ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const db = require('./sqlite');
const { generateAiFinancialReport } = require('./aiReportGenerator');

function setupIpcHandlers() {
  // Overview
  ipcMain.handle('finance:getOverview', async () => await db.getOverview());

  // Accounts
  ipcMain.handle('accounts:get', async () => await db.getAccounts());
  ipcMain.handle('accounts:add', async (event, account) => await db.addAccount(account));
  ipcMain.handle('accounts:update', async (event, id, account) => await db.updateAccount(id, account));
  ipcMain.handle('accounts:delete', async (event, id) => await db.deleteAccount(id));

  // Credit Cards
  ipcMain.handle('cards:get', async () => await db.getCreditCards());
  ipcMain.handle('cards:add', async (event, card) => await db.addCreditCard(card));
  ipcMain.handle('cards:update', async (event, id, card) => await db.updateCreditCard(id, card));
  ipcMain.handle('cards:delete', async (event, id) => await db.deleteCreditCard(id));

  // Categories
  ipcMain.handle('categories:get', async () => await db.getCategories());
  ipcMain.handle('categories:add', async (event, category) => await db.addCategory(category));
  ipcMain.handle('categories:update', async (event, id, category) => await db.updateCategory(id, category));
  ipcMain.handle('categories:delete', async (event, id) => await db.deleteCategory(id));

  // Expenses
  ipcMain.handle('expenses:get', async () => await db.getExpenses());
  ipcMain.handle('expenses:add', async (event, expense) => await db.addExpense(expense));
  ipcMain.handle('expenses:update', async (event, id, expense) => await db.updateExpense(id, expense));
  ipcMain.handle('expenses:togglePaid', async (event, id, isPaid, competenceMonth) => await db.toggleExpensePaid(id, isPaid, competenceMonth));
  ipcMain.handle('expenses:toggleMultiplePaid', async (event, ids, isPaid, competenceMonth) => await db.toggleExpensesPaid(ids, isPaid, competenceMonth));
  ipcMain.handle('expenses:toggleActive', async (event, id, isActive) => await db.toggleExpenseActive(id, isActive));
  ipcMain.handle('expenses:delete', async (event, id) => await db.deleteExpense(id));

  // Planned Items (Desejos & Planos)
  ipcMain.handle('plannedItems:get', async () => await db.getPlannedItems());
  ipcMain.handle('plannedItems:add', async (event, item) => await db.addPlannedItem(item));
  ipcMain.handle('plannedItems:update', async (event, id, item) => await db.updatePlannedItem(id, item));
  ipcMain.handle('plannedItems:delete', async (event, id) => await db.deletePlannedItem(id));

  // App Settings
  ipcMain.handle('settings:get', async () => await db.getSettings());
  ipcMain.handle('settings:set', async (event, key, value) => await db.setSetting(key, value));

  // Backup & Restore
  ipcMain.handle('data:export', async () => {
    const data = await db.getAllData();
    const dateStr = new Date().toISOString().split('T')[0];
    const { filePath } = await dialog.showSaveDialog({
      title: 'Exportar Backup Financeiro',
      defaultPath: `cashpoint_backup_${dateStr}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });

    if (filePath) {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      return true;
    }
    return false;
  });

  ipcMain.handle('data:exportAiReport', async (event, options = {}) => {
    const overview = await db.getOverview();
    const markdown = generateAiFinancialReport(overview, options);
    const dateStr = new Date().toISOString().split('T')[0];
    const { filePath } = await dialog.showSaveDialog({
      title: 'Exportar Relatório Financeiro para IA',
      defaultPath: `cashpoint-analise-${dateStr}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });

    if (filePath) {
      fs.writeFileSync(filePath, markdown, 'utf-8');
      return { saved: true, filePath };
    }
    return { saved: false };
  });

  ipcMain.handle('data:import', async () => {
    const { filePaths } = await dialog.showOpenDialog({
      title: 'Importar Backup Financeiro',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });

    if (filePaths && filePaths.length > 0) {
      const content = fs.readFileSync(filePaths[0], 'utf-8');
      const data = JSON.parse(content);
      await db.importData(data);
      return true;
    }
    return false;
  });

  // Window Controls (frameless titlebar)
  ipcMain.handle('window:minimize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win.minimize();
  });

  ipcMain.handle('window:maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.handle('window:close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win.close();
  });
}

module.exports = { setupIpcHandlers };
