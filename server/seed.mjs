import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { buildSync } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });
dotenv.config({ path: path.join(ROOT_DIR, '.env.local'), override: true });

async function loadTsModule(relPath) {
  const result = buildSync({
    entryPoints: [path.join(ROOT_DIR, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return import(dataUrl);
}

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'apes_user',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'apes_v1',
});

async function main() {
  const { MASTER_EMPLOYEES } = await loadTsModule('src/constants/masterOrganization.ts');
  const { MASTER_SALES_EVALUATION_TEMPLATE } = await loadTsModule('src/constants/masterSalesTemplate.ts');

  // 1. Derive unique departments from MASTER_EMPLOYEES
  const deptMap = new Map();
  for (const emp of MASTER_EMPLOYEES) {
    if (!emp.departmentId) continue;
    if (!deptMap.has(emp.departmentId)) {
      deptMap.set(emp.departmentId, {
        id: emp.departmentId,
        code: emp.departmentId.replace(/^dept_/i, '').toUpperCase().slice(0, 50),
        name: emp.departmentName || emp.departmentId,
        employee_count: 0,
      });
    }
    deptMap.get(emp.departmentId).employee_count += 1;
  }

  for (const dept of deptMap.values()) {
    await pool.query(
      `INSERT INTO departments (id, code, name, employee_count, is_active)
       VALUES (?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE name = VALUES(name), employee_count = VALUES(employee_count)`,
      [dept.id, dept.code, dept.name, dept.employee_count]
    );
  }

  // 2. Seed all MASTER_EMPLOYEES
  let empCount = 0;
  for (const emp of MASTER_EMPLOYEES) {
    const email = (emp.email || `${emp.id}@hdiadventures.com`).trim();
    const username = (emp.username || email.split('@')[0]).trim();
    const fullName = emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim();

    await pool.query(
      `INSERT INTO employees (
        id, user_id, employee_number, first_name, middle_name, last_name, name,
        email, department_id, department_name, position, role, employment_status,
        immediate_superior_id, immediate_superior_name, department_head_id, department_head_name,
        username, password, requires_password_change, avatar_url,
        is_active, is_approved, approval_status, is_department_head
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        first_name = VALUES(first_name),
        last_name = VALUES(last_name),
        name = VALUES(name),
        department_id = VALUES(department_id),
        department_name = VALUES(department_name),
        position = VALUES(position),
        role = VALUES(role),
        is_active = VALUES(is_active),
        is_approved = VALUES(is_approved),
        approval_status = VALUES(approval_status)`,
      [
        emp.id,
        emp.id,
        emp.employeeNumber || null,
        emp.firstName || '',
        emp.middleName || null,
        emp.lastName || '',
        fullName,
        email,
        emp.departmentId || null,
        emp.departmentName || '',
        emp.position || '',
        emp.role || 'employee',
        emp.employmentStatus || 'Regular',
        emp.immediateSuperiorId || null,
        emp.immediateSuperiorName || null,
        emp.departmentHeadId || null,
        emp.departmentHeadName || null,
        username,
        emp.password || 'password123',
        emp.requiresPasswordChange ? 1 : 0,
        emp.avatarUrl || null,
        emp.isActive !== false ? 1 : 0,
        emp.isApproved !== false ? 1 : 0,
        emp.approvalStatus || 'approved',
        emp.role === 'dept_head' ? 1 : 0,
      ]
    );
    empCount += 1;
  }

  // 3. Seed MASTER_SALES_EVALUATION_TEMPLATE + core_values + kpis
  const tpl = MASTER_SALES_EVALUATION_TEMPLATE;
  await pool.query(
    `INSERT INTO evaluation_templates (
      id, title, department_id, department_name, evaluation_period,
      eligibility_weight, core_values_weight, full_payload, is_active, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    ON DUPLICATE KEY UPDATE
      title = VALUES(title),
      full_payload = VALUES(full_payload),
      status = VALUES(status)`,
    [
      tpl.id,
      tpl.title,
      tpl.departmentId || null,
      tpl.departmentName || '',
      tpl.evaluationPeriod || '',
      tpl.formulaConfig?.eligibilityWeight ?? 85,
      tpl.formulaConfig?.coreValuesWeight ?? 15,
      JSON.stringify(tpl),
      tpl.status || 'deployed',
    ]
  );

  for (const cv of tpl.coreValues || []) {
    await pool.query(
      `INSERT INTO core_values (id, template_id, name, description, weight_percent, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), weight_percent = VALUES(weight_percent)`,
      [cv.id, tpl.id, cv.name, cv.description || null, cv.weightPercent ?? 0, cv.sortOrder ?? 0]
    );
  }

  let kpiCount = 0;
  for (const kra of tpl.kraCategories || []) {
    for (const kpi of kra.kpis || []) {
      await pool.query(
        `INSERT INTO kpis (id, template_id, kra_name, kpi_name, description, weight_percent, evidence_required)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE kpi_name = VALUES(kpi_name), weight_percent = VALUES(weight_percent)`,
        [
          kpi.id,
          tpl.id,
          kra.name,
          kpi.name,
          kpi.description || null,
          kpi.weightPercent ?? 0,
          kpi.evidenceRequired ? 1 : 0,
        ]
      );
      kpiCount += 1;
    }
  }

  console.log(
    `[APES MySQL Seed] Seeded ${deptMap.size} departments, ${empCount} employees, 1 master template, ${(tpl.coreValues || []).length} core values, and ${kpiCount} KPIs into "${process.env.MYSQL_DATABASE || 'apes_v1'}".`
  );
  await pool.end();
}

main().catch((err) => {
  console.error('[APES MySQL Seed] Failed:', err.message);
  process.exit(1);
});
