// src/mcp/db.js
// Leitura direta (somente leitura) do banco SQLite do Cashpoint sem depender do Electron.

const fs = require('fs');
const os = require('os');
const path = require('path');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

function getDefaultCandidatePaths() {
  const home = os.homedir();
  const candidates = [];

  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    candidates.push(path.join(appData, 'Cashpoint', 'cashpoint.sqlite'));
    candidates.push(path.join(appData, 'cashpoint-desktop', 'cashpoint.sqlite'));
  } else if (process.platform === 'darwin') {
    const appSupport = path.join(home, 'Library', 'Application Support');
    candidates.push(path.join(appSupport, 'Cashpoint', 'cashpoint.sqlite'));
    candidates.push(path.join(appSupport, 'cashpoint-desktop', 'cashpoint.sqlite'));
  } else {
    const configHome = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
    candidates.push(path.join(configHome, 'Cashpoint', 'cashpoint.sqlite'));
    candidates.push(path.join(configHome, 'cashpoint-desktop', 'cashpoint.sqlite'));
  }

  return candidates;
}

function resolveDatabasePath(explicitPath) {
  const envPath = explicitPath || process.env.CASHPOINT_DB_PATH;
  if (envPath && envPath.trim()) {
    const resolved = path.resolve(envPath.trim());
    if (!fs.existsSync(resolved)) {
      throw new Error(
        `Banco de dados não encontrado em CASHPOINT_DB_PATH: ${resolved}`
      );
    }
    return resolved;
  }

  const candidates = getDefaultCandidatePaths();
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Banco cashpoint.sqlite não encontrado automaticamente.\n` +
      `Caminhos verificados:\n- ${candidates.join('\n- ')}\n` +
      `Defina a variável de ambiente CASHPOINT_DB_PATH apontando para o arquivo cashpoint.sqlite.`
  );
}

async function tableExists(db, tableName) {
  const row = await db.get(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?;",
    [tableName]
  );
  return Boolean(row);
}

async function readOverview(explicitPath) {
  const dbPath = resolveDatabasePath(explicitPath);
  const db = await open({
    filename: dbPath,
    driver: sqlite3.Database,
    mode: sqlite3.OPEN_READONLY,
  });

  try {
    await db.exec('PRAGMA busy_timeout = 5000;');

    const accounts = await db.all('SELECT * FROM accounts ORDER BY name ASC;');
    const creditCards = await db.all('SELECT * FROM credit_cards ORDER BY name ASC;');
    const categories = await db.all('SELECT * FROM categories ORDER BY name ASC;');
    const expenses = await db.all(`
      SELECT
        e.*,
        c.name as category_name,
        c.color as category_color,
        a.name as account_name,
        cc.name as credit_card_name
      FROM expenses e
      LEFT JOIN categories c ON e.category_id = c.id
      LEFT JOIN accounts a ON e.account_id = a.id
      LEFT JOIN credit_cards cc ON e.credit_card_id = cc.id
      ORDER BY e.created_at DESC;
    `);

    const expensePayments = (await tableExists(db, 'expense_payments'))
      ? await db.all('SELECT expense_id, competence_month, is_paid FROM expense_payments;')
      : [];

    const plannedItems = (await tableExists(db, 'planned_items'))
      ? await db.all(`
          SELECT
            p.*,
            c.name as category_name,
            c.color as category_color
          FROM planned_items p
          LEFT JOIN categories c ON p.category_id = c.id
          ORDER BY
            CASE p.priority
              WHEN 'urgent' THEN 1
              WHEN 'high' THEN 2
              WHEN 'medium' THEN 3
              WHEN 'low' THEN 4
              ELSE 5
            END ASC,
            p.created_at DESC;
        `)
      : [];

    const settings = {};
    if (await tableExists(db, 'app_settings')) {
      const settingsRows = await db.all('SELECT key, value FROM app_settings;');
      for (const row of settingsRows) {
        settings[row.key] = row.value;
      }
    }

    return {
      dbPath,
      accounts,
      creditCards,
      categories,
      expenses,
      expensePayments,
      plannedItems,
      settings,
    };
  } finally {
    await db.close();
  }
}

module.exports = {
  getDefaultCandidatePaths,
  resolveDatabasePath,
  readOverview,
};
