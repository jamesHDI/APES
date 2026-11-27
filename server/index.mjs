import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });
dotenv.config({ path: path.join(ROOT_DIR, '.env.local'), override: true });

const API_PORT = Number(process.env.API_PORT || 3001);
const MYSQL_CONFIG = {
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'apes_user',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'apes_v1',
  waitForConnections: true,
  connectionLimit: 15,
  dateStrings: false,
};

const pool = mysql.createPool(MYSQL_CONFIG);

// Table & column metadata loaded dynamically from information_schema
const tableSchemas = new Map();

async function loadSchemaMetadata() {
  const [rows] = await pool.query(
    `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, COLUMN_TYPE
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ?`,
    [MYSQL_CONFIG.database]
  );

  tableSchemas.clear();
  for (const row of rows) {
    const table = row.TABLE_NAME;
    if (!tableSchemas.has(table)) {
      tableSchemas.set(table, {
        columns: new Map(),
      });
    }
    const dataType = String(row.DATA_TYPE || '').toLowerCase();
    const colType = String(row.COLUMN_TYPE || '').toLowerCase();
    tableSchemas.get(table).columns.set(row.COLUMN_NAME, {
      dataType,
      isJson: dataType === 'json',
      isBool: colType === 'tinyint(1)' || dataType === 'boolean',
      isDateTime: dataType === 'datetime' || dataType === 'timestamp',
      isDate: dataType === 'date',
    });
  }
  console.log(`[APES MySQL API] Loaded metadata for ${tableSchemas.size} tables in "${MYSQL_CONFIG.database}"`);
}

function assertTable(table) {
  if (typeof table !== 'string' || !tableSchemas.has(table)) {
    throw new Error(`Unknown or disallowed table: ${table}`);
  }
  return tableSchemas.get(table);
}

function assertColumn(schema, col) {
  if (typeof col !== 'string' || !schema.columns.has(col)) {
    throw new Error(`Unknown column: ${col}`);
  }
  return `\`${col}\``;
}

function toMysqlDateTime(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return value.toISOString().slice(0, 23).replace('T', ' ');
  }
  const str = String(value).trim();
  if (!str) return null;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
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
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (colMeta.isJson) {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (colMeta.isBool) {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value === 'true' || value === 1 || value === '1') return 1;
    if (value === 'false' || value === 0 || value === '0') return 0;
    return value ? 1 : 0;
  }
  if (colMeta.isDateTime) {
    return toMysqlDateTime(value);
  }
  if (colMeta.isDate) {
    return toMysqlDate(value);
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return value;
}

function deserializeRow(schema, row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [key, val] of Object.entries(row)) {
    const colMeta = schema.columns.get(key);
    if (!colMeta || val === null || val === undefined) {
      out[key] = val;
      continue;
    }
    if (colMeta.isBool) {
      out[key] = Boolean(val);
    } else if (colMeta.isJson) {
      if (typeof val === 'string') {
        try {
          out[key] = JSON.parse(val);
        } catch {
          out[key] = val;
        }
      } else {
        out[key] = val;
      }
    } else if (val instanceof Date) {
      out[key] = colMeta.isDate ? val.toISOString().slice(0, 10) : val.toISOString();
    } else {
      out[key] = val;
    }
  }
  return out;
}

function parseOrClause(schema, orExpr, params) {
  if (!orExpr || typeof orExpr !== 'string') return null;
  const parts = orExpr.split(',').map((s) => s.trim()).filter(Boolean);
  const sqlParts = [];

  for (const part of parts) {
    const match = part.match(/^([a-zA-Z0-9_]+)\.(eq|neq|gt|gte|lt|lte|like|ilike|is)\.(.*)$/);
    if (!match) continue;
    const [, col, op, rawVal] = match;
    if (!schema.columns.has(col)) continue;
    const colSql = `\`${col}\``;
    const colMeta = schema.columns.get(col);

    if (op === 'is') {
      const lower = rawVal.toLowerCase();
      if (lower === 'null') sqlParts.push(`${colSql} IS NULL`);
      else if (lower === 'true') sqlParts.push(`${colSql} = 1`);
      else if (lower === 'false') sqlParts.push(`${colSql} = 0`);
      continue;
    }

    if (op === 'ilike') {
      sqlParts.push(`LOWER(${colSql}) LIKE LOWER(?)`);
      params.push(rawVal);
      continue;
    }

    if (op === 'like') {
      sqlParts.push(`${colSql} LIKE ?`);
      params.push(rawVal);
      continue;
    }

    const opMap = { eq: '=', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=' };
    const sqlOp = opMap[op];
    if (!sqlOp) continue;

    let coerced = rawVal;
    if (colMeta.isBool) {
      coerced = rawVal === 'true' || rawVal === '1' ? 1 : 0;
    }
    sqlParts.push(`${colSql} ${sqlOp} ?`);
    params.push(coerced);
  }

  if (sqlParts.length === 0) return null;
  return `(${sqlParts.join(' OR ')})`;
}

function buildWhere(schema, filters = [], orClauses = []) {
  const conditions = [];
  const params = [];

  for (const f of filters) {
    if (!f || !schema.columns.has(f.column)) continue;
    const colSql = `\`${f.column}\``;
    const colMeta = schema.columns.get(f.column);

    switch (f.op) {
      case 'eq':
        conditions.push(`${colSql} = ?`);
        params.push(serializeValue(colMeta, f.value));
        break;
      case 'neq':
        conditions.push(`${colSql} != ?`);
        params.push(serializeValue(colMeta, f.value));
        break;
      case 'gt':
        conditions.push(`${colSql} > ?`);
        params.push(serializeValue(colMeta, f.value));
        break;
      case 'gte':
        conditions.push(`${colSql} >= ?`);
        params.push(serializeValue(colMeta, f.value));
        break;
      case 'lt':
        conditions.push(`${colSql} < ?`);
        params.push(serializeValue(colMeta, f.value));
        break;
      case 'lte':
        conditions.push(`${colSql} <= ?`);
        params.push(serializeValue(colMeta, f.value));
        break;
      case 'like':
        conditions.push(`${colSql} LIKE ?`);
        params.push(String(f.value));
        break;
      case 'ilike':
        conditions.push(`LOWER(${colSql}) LIKE LOWER(?)`);
        params.push(String(f.value));
        break;
      case 'is':
        if (f.value === null) conditions.push(`${colSql} IS NULL`);
        else if (f.value === true) conditions.push(`${colSql} = 1`);
        else if (f.value === false) conditions.push(`${colSql} = 0`);
        break;
      case 'in': {
        const arr = Array.isArray(f.value) ? f.value : [];
        if (arr.length === 0) {
          conditions.push('1 = 0');
        } else {
          conditions.push(`${colSql} IN (${arr.map(() => '?').join(', ')})`);
          for (const item of arr) params.push(serializeValue(colMeta, item));
        }
        break;
      }
      default:
        break;
    }
  }

  for (const expr of orClauses) {
    const clause = parseOrClause(schema, expr, params);
    if (clause) conditions.push(clause);
  }

  return {
    sql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

function buildSelectColumns(schema, columns) {
  if (!columns || columns === '*') return '*';
  const rawCols = String(columns)
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  if (rawCols.length === 0 || rawCols.includes('*')) return '*';
  if (rawCols.length === 1 && rawCols[0].toLowerCase() === 'count') {
    return 'COUNT(*) AS count';
  }
  const valid = rawCols.filter((c) => schema.columns.has(c)).map((c) => `\`${c}\``);
  return valid.length > 0 ? valid.join(', ') : '*';
}

function sanitizeRowForWrite(schema, row, ensureId = false) {
  const clean = {};
  for (const [key, value] of Object.entries(row || {})) {
    if (!schema.columns.has(key)) continue;
    if (value === undefined) continue;
    clean[key] = serializeValue(schema.columns.get(key), value);
  }
  if (ensureId && schema.columns.has('id') && !clean.id) {
    clean.id = crypto.randomUUID();
  }
  return clean;
}

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '25mb' }));

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      database: 'mysql',
      dbName: MYSQL_CONFIG.database,
      tables: tableSchemas.size,
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Unified Supabase-compatible MySQL query endpoint
app.post('/api/db/query', async (req, res) => {
  try {
    const {
      table,
      operation = 'select',
      columns = '*',
      filters = [],
      orClauses = [],
      orders = [],
      limit,
      range,
      single = false,
      maybeSingle = false,
      payload,
      returning = false,
    } = req.body || {};

    const schema = assertTable(table);
    const tableSql = `\`${table}\``;

    if (operation === 'select') {
      const selectSql = buildSelectColumns(schema, columns);
      const { sql: whereSql, params } = buildWhere(schema, filters, orClauses);

      let orderSql = '';
      if (Array.isArray(orders) && orders.length > 0) {
        const orderParts = orders
          .filter((o) => o && schema.columns.has(o.column))
          .map((o) => `\`${o.column}\` ${o.ascending === false ? 'DESC' : 'ASC'}`);
        if (orderParts.length > 0) orderSql = `ORDER BY ${orderParts.join(', ')}`;
      }

      let limitSql = '';
      if (Array.isArray(range) && range.length === 2) {
        const from = Math.max(0, Number(range[0]) || 0);
        const to = Math.max(from, Number(range[1]) || from);
        limitSql = `LIMIT ${to - from + 1} OFFSET ${from}`;
      } else if (typeof limit === 'number' && limit >= 0) {
        limitSql = `LIMIT ${Math.floor(limit)}`;
      }

      const [rows] = await pool.query(
        `SELECT ${selectSql} FROM ${tableSql} ${whereSql} ${orderSql} ${limitSql}`,
        params
      );

      const data = Array.isArray(rows) ? rows.map((r) => deserializeRow(schema, r)) : rows;
      if (single) {
        if (!data || data.length === 0) {
          return res.json({ data: null, error: { code: 'PGRST116', message: 'No rows found' } });
        }
        return res.json({ data: data[0], error: null });
      }
      if (maybeSingle) {
        return res.json({ data: data && data.length > 0 ? data[0] : null, error: null });
      }
      return res.json({ data, error: null, count: Array.isArray(data) ? data.length : null });
    }

    if (operation === 'insert' || operation === 'upsert') {
      const items = Array.isArray(payload) ? payload : [payload];
      const cleanedItems = items
        .map((item) => sanitizeRowForWrite(schema, item, true))
        .filter((item) => Object.keys(item).length > 0);

      if (cleanedItems.length === 0) {
        return res.json({ data: [], error: null });
      }

      const writtenIds = [];
      for (const row of cleanedItems) {
        const cols = Object.keys(row);
        const colSql = cols.map((c) => `\`${c}\``).join(', ');
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => row[c]);

        if (operation === 'upsert') {
          const updateCols = cols.filter((c) => c !== 'id');
          const updateSql =
            updateCols.length > 0
              ? updateCols.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')
              : '`id` = VALUES(`id`)';
          await pool.query(
            `INSERT INTO ${tableSql} (${colSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateSql}`,
            values
          );
        } else {
          await pool.query(
            `INSERT INTO ${tableSql} (${colSql}) VALUES (${placeholders})`,
            values
          );
        }
        if (row.id) writtenIds.push(row.id);
      }

      if (returning && writtenIds.length > 0 && schema.columns.has('id')) {
        const selectSql = buildSelectColumns(schema, columns);
        const [rows] = await pool.query(
          `SELECT ${selectSql} FROM ${tableSql} WHERE \`id\` IN (${writtenIds.map(() => '?').join(', ')})`,
          writtenIds
        );
        const data = rows.map((r) => deserializeRow(schema, r));
        if (single || maybeSingle) {
          return res.json({ data: data[0] ?? null, error: null });
        }
        return res.json({ data, error: null });
      }

      const fallback = cleanedItems.map((r) => deserializeRow(schema, r));
      if (single || maybeSingle) return res.json({ data: fallback[0] ?? null, error: null });
      return res.json({ data: fallback, error: null });
    }

    if (operation === 'update') {
      const clean = sanitizeRowForWrite(schema, payload, false);
      const cols = Object.keys(clean);
      if (cols.length === 0) {
        return res.json({ data: [], error: null });
      }

      const setSql = cols.map((c) => `\`${c}\` = ?`).join(', ');
      const setParams = cols.map((c) => clean[c]);
      const { sql: whereSql, params: whereParams } = buildWhere(schema, filters, orClauses);

      await pool.query(
        `UPDATE ${tableSql} SET ${setSql} ${whereSql}`,
        [...setParams, ...whereParams]
      );

      if (returning) {
        const selectSql = buildSelectColumns(schema, columns);
        const [rows] = await pool.query(
          `SELECT ${selectSql} FROM ${tableSql} ${whereSql}`,
          whereParams
        );
        const data = rows.map((r) => deserializeRow(schema, r));
        if (single || maybeSingle) return res.json({ data: data[0] ?? null, error: null });
        return res.json({ data, error: null });
      }

      return res.json({ data: null, error: null });
    }

    if (operation === 'delete') {
      const { sql: whereSql, params } = buildWhere(schema, filters, orClauses);
      await pool.query(`DELETE FROM ${tableSql} ${whereSql}`, params);
      return res.json({ data: null, error: null });
    }

    return res.status(400).json({ data: null, error: { message: `Unsupported operation: ${operation}` } });
  } catch (err) {
    console.error('[APES MySQL API Error]', err.message);
    return res.status(200).json({
      data: null,
      error: {
        code: err.code || 'MYSQL_ERROR',
        message: err.message || 'Database query failed',
      },
    });
  }
});

// Local disk storage replacement for Supabase Storage buckets
const UPLOADS_ROOT = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });

app.post(
  '/api/storage/:bucket/*',
  express.raw({ type: '*/*', limit: '25mb' }),
  (req, res) => {
    try {
      const bucket = String(req.params.bucket || 'public').replace(/[^a-zA-Z0-9_-]/g, '');
      const relPath = String(req.params[0] || '').replace(/\.\./g, '').replace(/^\/+/, '');
      if (!relPath) {
        return res.status(400).json({ data: null, error: { message: 'Missing file path' } });
      }
      const targetPath = path.join(UPLOADS_ROOT, bucket, relPath);
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, req.body);
      res.json({ data: { path: relPath }, error: null });
    } catch (err) {
      res.status(500).json({ data: null, error: { message: err.message } });
    }
  }
);

app.use('/api/storage', express.static(UPLOADS_ROOT));

// ── SMTP Mailer (Outlook / Office 365 / Gmail / Custom SMTP) ─────────────────
function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || user || 'noreply@apes.local').trim();
  return { host, port, secure, user, pass, from, configured: Boolean(host && user && pass) };
}

function createTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.configured) return null;
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: false },
  });
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

app.get('/api/email/status', (_req, res) => {
  const cfg = getSmtpConfig();
  res.json({
    configured: cfg.configured,
    host: cfg.host || null,
    port: cfg.port,
    from: cfg.from,
  });
});

// Forgot Password -> Generate MySQL reset token + send SMTP email
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const redirectTo = String(req.body?.redirectTo || 'http://localhost:3001/?reset_password=true').trim();
    if (!email) return res.json({ data: {}, error: { message: 'Email is required' } });

    const [rows] = await pool.query(
      'SELECT id, email, name, first_name FROM employees WHERE LOWER(email) = ? LIMIT 1',
      [email]
    );
    const emp = rows[0];
    if (!emp) {
      // Do not reveal account non-existence
      return res.json({ data: {}, error: null });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(rawToken);
    const expiresAt = toMysqlDateTime(new Date(Date.now() + 60 * 60 * 1000)); // 1 hour

    await pool.query(
      `INSERT INTO password_reset_tokens (id, employee_id, email, token_hash, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), emp.id, emp.email, tokenHash, expiresAt]
    );

    const sep = redirectTo.includes('?') ? '&' : '?';
    const resetLink = `${redirectTo}${sep}token=${encodeURIComponent(rawToken)}`;

    const transporter = createTransporter();
    const cfg = getSmtpConfig();

    if (!transporter) {
      console.warn(`[APES SMTP] SMTP not configured in .env. Reset link for ${emp.email}: ${resetLink}`);
      return res.json({
        data: {},
        error: { message: 'SMTP is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in .env.' },
      });
    }

    await transporter.sendMail({
      from: cfg.from,
      to: emp.email,
      subject: 'APES Password Reset Request',
      text: `Hello ${emp.first_name || emp.name || ''},\n\nClick the link below to reset your APES password (expires in 1 hour):\n${resetLink}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #0f172a; margin-top: 0;">APES Password Reset</h2>
          <p style="color: #334155;">Hello ${emp.first_name || emp.name || ''},</p>
          <p style="color: #334155;">We received a request to reset your APES account password. Click the button below to choose a new password (link expires in 1 hour):</p>
          <p style="margin: 24px 0;">
            <a href="${resetLink}" style="background: #dc2626; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Reset Password</a>
          </p>
          <p style="color: #64748b; font-size: 12px;">Or paste this link into your browser:<br/><a href="${resetLink}">${resetLink}</a></p>
          <p style="color: #94a3b8; font-size: 12px;">If you did not request this reset, you can safely ignore this email.</p>
        </div>
      `,
    });

    console.log(`[APES SMTP] Password reset email sent to ${emp.email}`);
    return res.json({ data: {}, error: null });
  } catch (err) {
    console.error('[APES SMTP] Password reset email failed:', err.message);
    return res.json({ data: {}, error: { message: err.message } });
  }
});

// Verify Reset Token -> returns recovery session for App.tsx
app.post('/api/auth/verify-reset-token', async (req, res) => {
  try {
    const rawToken = String(req.body?.token || '').trim();
    if (!rawToken) return res.json({ data: { session: null }, error: null });

    const tokenHash = sha256(rawToken);
    const [rows] = await pool.query(
      `SELECT employee_id, email, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP(3)
       LIMIT 1`,
      [tokenHash]
    );
    const rec = rows[0];
    if (!rec) {
      return res.json({ data: { session: null }, error: { message: 'Reset link is invalid or has expired.' } });
    }
    return res.json({
      data: {
        session: {
          user: { id: rec.employee_id, email: rec.email },
        },
      },
      error: null,
    });
  } catch (err) {
    return res.json({ data: { session: null }, error: { message: err.message } });
  }
});

// Consume Reset Token after password update
app.post('/api/auth/consume-reset-token', async (req, res) => {
  try {
    const rawToken = String(req.body?.token || '').trim();
    if (rawToken) {
      await pool.query(
        'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP(3) WHERE token_hash = ? AND used_at IS NULL',
        [sha256(rawToken)]
      );
    }
    return res.json({ data: { ok: true }, error: null });
  } catch (err) {
    return res.json({ data: null, error: { message: err.message } });
  }
});

// Evaluation Deployment Notification Emails via SMTP
app.post('/api/email/send-eval', async (req, res) => {
  try {
    const { recipients = [], deploymentTitle = 'Performance Evaluation', period = '', deadline = '', deployedBy = 'POD' } = req.body || {};
    const transporter = createTransporter();
    const cfg = getSmtpConfig();

    if (!transporter) {
      return res.json({
        data: { sent: 0, failed: recipients.length, errors: ['SMTP is not configured in .env'] },
        error: null,
      });
    }

    let sent = 0;
    let failed = 0;
    const errors = [];

    for (const r of recipients) {
      if (!r?.email || !String(r.email).includes('@')) continue;
      try {
        await transporter.sendMail({
          from: cfg.from,
          to: r.email,
          subject: `APES Evaluation Assigned: ${deploymentTitle}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
              <h2 style="color: #0f172a; margin-top: 0;">New Performance Evaluation Assigned</h2>
              <p style="color: #334155;">Hello ${r.name || ''},</p>
              <p style="color: #334155;">A new performance evaluation has been deployed for you by <strong>${deployedBy}</strong>:</p>
              <ul style="color: #334155;">
                <li><strong>Evaluation:</strong> ${deploymentTitle}</li>
                ${period ? `<li><strong>Period:</strong> ${period}</li>` : ''}
                ${deadline ? `<li><strong>Deadline:</strong> ${deadline}</li>` : ''}
              </ul>
              <p style="color: #334155;">Please log in to APES to review and complete your evaluation.</p>
            </div>
          `,
        });
        sent += 1;
      } catch (err) {
        failed += 1;
        errors.push(`${r.email}: ${err.message}`);
      }
    }

    return res.json({ data: { sent, failed, errors }, error: null });
  } catch (err) {
    return res.json({ data: null, error: { message: err.message } });
  }
});

// Lightweight auth compatibility endpoints
app.post('/api/auth/sign-in', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const [rows] = await pool.query('SELECT * FROM employees WHERE LOWER(email) = ? LIMIT 1', [email]);
    const emp = rows[0] || null;
    if (!emp) return res.json({ data: { user: null, session: null }, error: { message: 'Invalid login credentials' } });
    res.json({ data: { user: { id: emp.id, email: emp.email }, session: { user: { id: emp.id, email: emp.email } } }, error: null });
  } catch (err) {
    res.json({ data: { user: null, session: null }, error: { message: err.message } });
  }
});

app.post('/api/auth/noop', (_req, res) => {
  res.json({ data: { session: null, user: null }, error: null });
});

// Serve built frontend in production if dist/ exists
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

loadSchemaMetadata()
  .then(() => {
    app.listen(API_PORT, '0.0.0.0', () => {
      console.log(`[APES MySQL API] Listening on http://localhost:${API_PORT} (MySQL DB: ${MYSQL_CONFIG.database})`);
    });
  })
  .catch((err) => {
    console.error('[APES MySQL API] Failed to initialize MySQL connection:', err.message);
    process.exit(1);
  });
