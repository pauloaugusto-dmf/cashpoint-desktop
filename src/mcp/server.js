#!/usr/bin/env node
// src/mcp/server.js
// Ponto de entrada do servidor MCP.
// Em builds empacotados (app.asar), carrega automaticamente o bundle autocontido em dist/mcp/server.js
// (que embute @modelcontextprotocol/sdk e dependências transitivas via esbuild).

const fs = require('fs');
const path = require('path');

function loadRuntime() {
  const bundledPath = path.join(__dirname, '..', '..', 'dist', 'mcp', 'server.js');
  const isPackaged = __dirname.includes('app.asar');

  if (isPackaged && fs.existsSync(bundledPath)) {
    return require(bundledPath);
  }

  try {
    return require('./runtime');
  } catch (err) {
    if (fs.existsSync(bundledPath)) {
      return require(bundledPath);
    }
    throw err;
  }
}

const { startServer } = loadRuntime();

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[cashpoint-mcp] Erro fatal:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
