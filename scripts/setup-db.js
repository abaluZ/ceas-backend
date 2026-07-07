// Script para inicializar la base de datos en Railway
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌ Debes pasar DATABASE_URL');
  process.exit(1);
}

const SQL_DIR = path.join(__dirname, '../../base de datos');
const files = [
  'schema.sql',
  'rls.sql',
  'audit_triggers.sql',
  'seed.sql',
  'seed_usuarios_prueba.sql',
];

// Divide el SQL en sentencias individuales (respeta $$ blocks)
function splitStatements(sql) {
  const statements = [];
  let current = '';
  let inDollarQuote = false;
  let dollarTag = '';
  const lines = sql.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    // Ignorar comentarios de línea sola
    if (!inDollarQuote && trimmed.startsWith('--')) {
      continue;
    }

    current += line + '\n';

    // Detectar inicio/fin de bloques $$...$$
    const dollarMatches = line.match(/\$[^$]*\$/g) || [];
    for (const tag of dollarMatches) {
      if (!inDollarQuote) {
        inDollarQuote = true;
        dollarTag = tag;
      } else if (tag === dollarTag) {
        inDollarQuote = false;
        dollarTag = '';
      }
    }

    if (!inDollarQuote && trimmed.endsWith(';')) {
      const stmt = current.trim();
      if (stmt && stmt !== ';') statements.push(stmt);
      current = '';
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

async function runFile(client, filename) {
  const filepath = path.join(SQL_DIR, filename);
  if (!fs.existsSync(filepath)) {
    console.warn(`⚠️  No encontrado: ${filename} — saltando`);
    return;
  }
  const sql = fs.readFileSync(filepath, 'utf8');
  const statements = splitStatements(sql);
  console.log(`\n▶ ${filename} (${statements.length} sentencias)`);

  let ok = 0;
  for (const stmt of statements) {
    try {
      await client.query(stmt);
      ok++;
    } catch (err) {
      const msg = err.message.toLowerCase();
      const isIgnorable = msg.includes('already exists') ||
        msg.includes('duplicate') ||
        msg.includes('does not exist') ||
        msg.includes('múltiple');
      if (isIgnorable) {
        // ok, continúa
      } else {
        console.warn(`  ⚠️  ${err.message.split('\n')[0]}`);
      }
    }
  }
  console.log(`  ✅ ${ok}/${statements.length} sentencias OK`);
}

async function main() {
  console.log('🚀 Inicializando base de datos Railway...\n');
  const client = new Client({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    statement_timeout: 30000,
    query_timeout: 30000,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL Railway');

    for (const file of files) {
      await runFile(client, file);
    }
    console.log('\n🎉 Base de datos lista!');
  } catch (err) {
    console.error('\n❌ Error:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
