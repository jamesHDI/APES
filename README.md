# APES — Automated Performance Evaluation System (Ubuntu + MySQL 8)

Full-stack Employee Performance Evaluation & Core Values Management System built with **React + TypeScript + Vite + Tailwind CSS**, an **Express + Node.js** backend API, **MySQL 8**, and **SMTP (`nodemailer`)** email delivery.

---

## Tech Stack

- **OS / Runtime:** Ubuntu (WSL2 or Ubuntu Server 24.04 LTS), Node.js 22+ / 24 LTS
- **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS, Lucide Icons
- **Backend API:** Express (`server/index.mjs`), `mysql2/promise`, `nodemailer` (SMTP)
- **Database:** MySQL 8 (`apes_v1` — 19 relational InnoDB tables)
- **File Storage:** Local disk uploads served via `/api/storage/:bucket/*` (`server/uploads/`)

---

## Architecture Overview

```text
Browser (http://localhost:3001 or https://apes.yourdomain.com)
   │
   ├── Static React SPA (dist/)
   └── /api/*  ──►  Express Server (server/index.mjs, port 3001)
                       ├── /api/health                 → MySQL connectivity & table count
                       ├── /api/db/query               → Schema-validated MySQL CRUD engine
                       ├── /api/storage/:bucket/*      → Local disk uploads (avatars, signatures, PDFs)
                       ├── /api/auth/reset-password    → Tokenized SMTP Forgot Password flow
                       ├── /api/auth/verify-reset-token
                       ├── /api/auth/consume-reset-token
                       ├── /api/email/send-eval        → SMTP evaluation deployment emails
                       └── /api/email/status           → SMTP configuration check
                                   │
                                   ▼
                         MySQL 8 Database (apes_v1)
```

---

## Project Structure

```text
APES-main/
├── mysql_schema.sql              # MySQL 8 relational schema (19 tables for apes_v1)
├── .env.example                  # Template for MySQL & SMTP environment variables
├── package.json                  # Scripts & dependencies (frontend + Express/MySQL/SMTP)
├── vite.config.ts                # Vite build config + /api dev proxy to port 3001
├── public/                       # Static branding assets (HDI logos & emblem)
│
├── server/                       # Node.js + Express + MySQL 8 Backend
│   ├── index.mjs                 # Main API server, MySQL query engine, SMTP mailer, static SPA host
│   ├── seed.mjs                  # Seeds master departments, employees, & template into MySQL
│   ├── migrate-from-supabase.mjs # One-shot read-only migration tool (Supabase -> MySQL)
│   └── uploads/                  # Local uploaded files (gitignored)
│
└── src/                          # React + TypeScript Frontend
    ├── App.tsx                   # Main app shell, role-based routing, & recovery modal handling
    ├── main.tsx                  # React entry point
    ├── index.css                 # Tailwind & theme styles
    ├── types/
    │   └── index.ts              # Core TypeScript interfaces (User, Evaluation, DirectMessage, etc.)
    ├── constants/
    │   ├── masterOrganization.ts # Master companies & employee directory
    │   └── masterSalesTemplate.ts# Master evaluation scorecard template
    ├── services/
    │   ├── supabaseClient.ts     # MySQL API client adapter (/api/db/query, /api/storage, /api/auth, /api/email)
    │   ├── supabaseService.ts    # Data access layer for employees, evaluations, templates, DMs, notifications
    │   ├── authService.ts        # Strict DB authentication & password reset dispatch
    │   ├── emailService.ts       # Evaluation deployment email trigger
    │   ├── notificationService.ts# Workflow & announcement notifications
    │   ├── storage.ts            # Local cache & offline helpers
    │   ├── computationEngine.ts  # KPI & Core Values score calculation engine
    │   ├── validationService.ts  # Hierarchy & completeness validation before submission
    │   └── templateValidation.ts # Evaluation template weight & structure validation
    ├── utils/
    │   ├── workflowUtils.ts      # Active evaluation lookup & reviewer resolution
    │   ├── deploymentRules.ts    # Campaign deadline & access lock rules
    │   ├── supervisorMatching.ts # Immediate Supervisor matching helpers
    │   └── crypto.ts             # Password hashing & verification
    └── components/
        ├── dashboards/           # Compact two-column, no-scroll role dashboards
        │   ├── EmployeeDashboard.tsx
        │   ├── PODDashboard.tsx
        │   ├── AdminDashboard.tsx
        │   ├── SupervisorDashboard.tsx
        │   ├── DeptHeadDashboard.tsx
        │   ├── PresidentDashboard.tsx
        │   └── HRDashboard.tsx
        ├── evaluation/           # EvaluationForm, printable scorecard, history view
        ├── messenger/            # MessengerModal (direct chat, concerns, reply-to-specific-message)
        ├── auth/                 # LoginModal (no public self-registration), ChangePasswordModal, RegisterEmployeeModal
        ├── admin/                # EmployeeManagement, DepartmentManagement, Deployment, WorkflowMonitoring, SystemAdminPanel
        ├── templates/            # TemplateBuilder
        ├── calibration/          # CalibrationRequestForm & CalibrationRequestsManager
        ├── workflow/             # WorkflowProgressBar & EvaluationProgressCard
        ├── layout/               # Navbar, Sidebar, MobileBottomNav
        ├── profile/              # MyProfile
        ├── reports/              # ReportsCenter
        └── common/               # StatusBadge, AnnouncementModal, ErrorBoundary
```

---

## MySQL 8 Database Structure (`apes_v1`)

Defined in [mysql_schema.sql](./mysql_schema.sql) — **19 InnoDB tables**:

| Category | Tables |
| :--- | :--- |
| **Organization & Users** | `departments`, `positions`, `employees`, `password_reset_tokens` |
| **Templates & Cycles** | `evaluation_cycles`, `evaluation_templates`, `core_values`, `kpis` |
| **Evaluations & Scoring** | `evaluations`, `kpi_ratings`, `core_value_ratings`, `calibration_requests` |
| **Sign-Off & Evidence** | `digital_signatures`, `evidence_files` |
| **History & Auditing** | `audit_logs`, `evaluation_history`, `evaluation_scorecard_archives` |
| **Communication** | `notifications`, `direct_messages` *(includes `reply_to_id`, `reply_to_sender_name`, `reply_to_message`)* |

---

## Evaluation Workflows

- **Regular Employee Workflow:**
  `Self Evaluation (draft)` → `Immediate Supervisor Review (pending_supervisor)` → `POD Final Review (pending_pod)` → `Completed / Archived`
- **Department Head Workflow:**
  `Self Evaluation (draft)` → `President Review (pending_president)` → `POD Final Review (pending_pod)` → `Completed / Archived`

---

## Key Features

- **Strict Database Authentication:** Validates directly against `apes_v1.employees`; public self-registration is disabled (accounts are created by Admin/HR/POD via **Employee Directory → Create Account**).
- **SMTP Email Delivery:** Supports Outlook/Microsoft 365, Gmail, or custom SMTP for **Forgot Password** (1-hour SHA-256 tokens stored in `password_reset_tokens`) and evaluation campaign notifications.
- **Simple Two-Column Dashboards:** Viewport-fitted left/right dashboard layout with no main page scrollbar and deduplicated role navigation.
- **Messenger with Threaded Replies:** Direct messaging, performance concern tagging, and **reply-to-specific-message** with jump-to-original highlight.

---

## Local Ubuntu Setup

### 1. Configure Environment
Copy `.env.example` to `.env` and fill in your MySQL and SMTP credentials:
```bash
cp .env.example .env
nano .env
```

### 2. Initialize MySQL 8 Database
```bash
sudo service mysql start
sudo mysql < mysql_schema.sql
```

### 3. Install, Seed (Optional), Build & Run
```bash
npm install
npm run build

# Optional: seed initial master departments, employees, & template
node server/seed.mjs

# Start production server (serves both React UI & MySQL API on port 3001)
npm start
```
Open **`http://localhost:3001/`** in your browser.

### Development Mode (with Vite Hot Reload)
- **Terminal 1 (API):** `npm run dev:api` *(port 3001)*
- **Terminal 2 (UI):** `npm run dev` *(port 3000, proxies `/api` to 3001)*

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm start` | Run Express + MySQL API and serve built `dist/` on port `3001` |
| `npm run dev:api` | Run Express + MySQL API server (`server/index.mjs`) |
| `npm run dev` | Run Vite frontend dev server on port `3000` |
| `npm run build` | Type-check (`tsc`) and build production frontend (`dist/`) |
| `node server/seed.mjs` | Seed master departments, employees, and template into `apes_v1` |
| `node server/migrate-from-supabase.mjs` | One-time read-only migration from Supabase into MySQL `apes_v1` |

---

## Production Deployment (Ubuntu VPS / AWS EC2 / Lightsail)

1. Provision an **Ubuntu 24.04 LTS** server with **Node.js 24**, **MySQL 8**, **PM2**, and **Nginx**.
2. Export and import your database (`mysqldump -u apes_user -p apes_v1 > apes_v1_backup.sql`).
3. Configure production `.env` with strong MySQL & SMTP credentials.
4. Build and run with PM2:
   ```bash
   npm install && npm run build
   pm2 start server/index.mjs --name apes
   pm2 save && pm2 startup
   ```
5. Proxy **Nginx** (ports `80`/`443` with `client_max_body_size 25M;`) to `http://127.0.0.1:3001` and enable HTTPS via `certbot --nginx`.
