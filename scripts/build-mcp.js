// scripts/build-mcp.js
// Empacota o servidor MCP em um único arquivo CommonJS (dist/mcp/server.js),
// mantendo apenas o módulo nativo sqlite3 como externo (já empacotado pelo electron-builder).

const path = require('path');
const esbuild = require('esbuild');

async function buildMcp() {
  const rootDir = path.resolve(__dirname, '..');
  const entryPoint = path.join(rootDir, 'src', 'mcp', 'runtime.js');
  const outfile = path.join(rootDir, 'dist', 'mcp', 'server.js');

  await esbuild.build({
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'cjs',
    external: ['sqlite3'],
    legalComments: 'none',
    logLevel: 'info',
  });
}

buildMcp().catch((err) => {
  console.error('[build-mcp] Falha ao empacotar servidor MCP:', err);
  process.exit(1);
});
