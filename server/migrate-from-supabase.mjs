import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });
dotenv.config({ path: path.join(ROOT_DIR, '.env.local'), override: true });

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();

if (!SUPABASE_URL || !SUPABASE_KEY || SUPABASE_URL.includes('your-project-ref')) {
  console.error('\nMissing Supabase credentials!');
  console.error('Run with:');
  console.error('  SUPABASE_URL="https://YOUR_REF.supabase.co" SUPABASE_KEY="YOUR_KEY" node server/migrate-from-supabase.mjs\n');
  process.exit(1);
}

const TABLES = [
  'departments',
  'positions',
  'employees',
  'evaluation_cycles',
  'evaluation_templates',
  'core_values',
  'kpis',
  'evaluations',
  'calibration_requests',
  'kpi_ratings',
  'core_value_ratings',
  'digital_signatures',
  'evidence_files',
  'notifications',
  'direct_messages',
  'audit_logs',
  'evaluation_history',
  'evaluation_scorecard_archives',
];

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'apes_user',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'apes_v1',
});

function toMysqlDateTime(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = new Date(String(value).trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 23).replace('T', ' ');
}

function toMysqlDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str.slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function serializeValue(colMeta, value) {
  if (value === undefined || value === null) return null;
  if (colMeta.isJson) return typeof value === 'string' ? value : JSON.stringify(value);
  if (colMeta.isBool) return value === true || value === 1 || value === 'true' || value === '1' ? 1 : 0;
  if (colMeta.isDateTime) return toMysqlDateTime(value);
  if (colMeta.isDate) return toMysqlDate(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

async function fetchAllFromSupabase(table) {
  const allRows = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${offset}-${offset + pageSize - 1}`,
        Prefer: 'count=exact',
      },
    });

    if (!res.ok) {
      const text = await res.text();
      if (res.status === 404 || text.includes('does not exist')) {
        return { rows: [], skipped: true, reason: `Table not in Supabase (${res.status})` };
      }
      throw new Error(`Supabase fetch failed for "${table}" (${res.status}): ${text}`);
    }

    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return { rows: allRows, skipped: false };
}

async function main() {
  const dbName = process.env.MYSQL_DATABASE || 'apes_v1';
  const [colRows] = await pool.query(
    `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, COLUMN_TYPE
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ?`,
    [dbName]
  );

  const schemas = new Map();
  for (const r of colRows) {
    if (!schemas.has(r.TABLE_NAME)) schemas.set(r.TABLE_NAME, new Map());
    const dt = String(r.DATA_TYPE || '').toLowerCase();
    const ct = String(r.COLUMN_TYPE || '').toLowerCase();
    schemas.get(r.TABLE_NAME).set(r.COLUMN_NAME, {
      isJson: dt === 'json',
      isBool: ct === 'tinyint(1)' || dt === 'boolean',
      isDateTime: dt === 'datetime' || dt === 'timestamp',
      isDate: dt === 'date',
    });
  }

  console.log(`\n[Supabase -> MySQL] Migrating from ${SUPABASE_URL} into MySQL "${dbName}"...\n`);

  const summary = [];
  for (const table of TABLES) {
    const colMap = schemas.get(table);
    if (!colMap) continue;

    const { rows, skipped, reason } = await fetchAllFromSupabase(table);
    if (skipped) {
      summary.push({ table, fetched: 0, inserted: 0, note: reason });
      continue;
    }

    // Clear dummy seed rows only when Supabase actually has real rows for this table
    if (rows.length > 0) {
      await pool.query(`DELETE FROM \`${table}\``);
    }

    let inserted = 0;
    let failed = 0;
    for (const row of rows) {
      const clean = {};
      for (const [k, v] of Object.entries(row)) {
        if (!colMap.has(k) || v === undefined) continue;
        clean[k] = serializeValue(colMap.get(k), v);
      }
      const cols = Object.keys(clean);
      if (cols.length === 0) continue;

      const colSql = cols.map((c) => `\`${c}\``).join(', ');
      const placeholders = cols.map(() => '?').join(', ');
      const updateCols = cols.filter((c) => c !== 'id');
      const updateSql =
        updateCols.length > 0
          ? updateCols.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')
          : '`id` = VALUES(`id`)';

      try {
        await pool.query(
          `INSERT INTO \`${table}\` (${colSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateSql}`,
          cols.map((c) => clean[c])
        );
        inserted += 1;
      } catch (err) {
        failed += 1;
        console.warn(`  [Warn] ${table} row ${clean.id ?? '?'}: ${err.message}`);
      }
    }

    summary.push({
      table,
      fetched: rows.length,
      inserted,
      note: failed > 0 ? `${failed} skipped` : 'OK',
    });
  }

  console.table(summary);
  console.log('\n[Supabase -> MySQL] Migration complete!\n');
  await pool.end();
}

main().catch((err) => {
  console.error('\n[Supabase -> MySQL] Migration failed:', err.message);
  process.exit(1);
});
