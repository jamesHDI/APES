-- ==============================================================================
-- APES PERFORMANCE EVALUATION & CORE VALUES MANAGEMENT SYSTEM (v1)
-- MySQL 8.0+ Relational Schema (Converted from Supabase PostgreSQL Schema)
-- Database: apes_v1
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS apes_v1
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE apes_v1;

-- 1. DEPARTMENTS TABLE
CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(100) PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    head_user_id VARCHAR(100),
    head_name VARCHAR(150),
    default_template_id VARCHAR(100),
    employee_count INT DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. POSITIONS TABLE
CREATE TABLE IF NOT EXISTS positions (
    id VARCHAR(100) PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    department_id VARCHAR(100),
    level VARCHAR(50),
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_positions_department_id (department_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. EMPLOYEES & USERS PROFILE TABLE
CREATE TABLE IF NOT EXISTS employees (
    id VARCHAR(100) PRIMARY KEY,
    user_id VARCHAR(100),
    employee_number VARCHAR(50) UNIQUE,
    first_name VARCHAR(100) NOT NULL DEFAULT '',
    middle_name VARCHAR(100),
    last_name VARCHAR(100) NOT NULL DEFAULT '',
    suffix VARCHAR(20),
    name VARCHAR(150),
    email VARCHAR(150) UNIQUE NOT NULL,
    personal_email VARCHAR(150),
    contact_number VARCHAR(50),
    department_id VARCHAR(100),
    department_name VARCHAR(150) NOT NULL DEFAULT '',
    position VARCHAR(150) NOT NULL DEFAULT '',
    role VARCHAR(50) NOT NULL DEFAULT 'employee',
    employment_status VARCHAR(50) DEFAULT 'Regular',
    date_hired DATE,
    immediate_superior_id VARCHAR(100),
    immediate_superior_name VARCHAR(150),
    department_head_id VARCHAR(100),
    department_head_name VARCHAR(150),
    default_template_id VARCHAR(100),
    username VARCHAR(100) UNIQUE,
    password VARCHAR(255),
    requires_password_change TINYINT(1) DEFAULT 0,
    avatar_url LONGTEXT,
    is_active TINYINT(1) DEFAULT 1,
    is_approved TINYINT(1) DEFAULT 1,
    approval_status VARCHAR(50) DEFAULT 'approved',
    hr_rejection_remarks TEXT,
    is_department_head TINYINT(1) DEFAULT 0,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_employees_department_id (department_id),
    INDEX idx_employees_role (role),
    INDEX idx_employees_approval_status (approval_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. EVALUATION CYCLES TABLE
CREATE TABLE IF NOT EXISTS evaluation_cycles (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    period VARCHAR(100) NOT NULL,
    start_date DATE,
    end_date DATE,
    status VARCHAR(50) DEFAULT 'active',
    total_assigned INT DEFAULT 0,
    completed_count INT DEFAULT 0,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. EVALUATION TEMPLATES TABLE
CREATE TABLE IF NOT EXISTS evaluation_templates (
    id VARCHAR(100) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    department_id VARCHAR(100),
    department_name VARCHAR(150) NOT NULL DEFAULT '',
    evaluation_period VARCHAR(100) NOT NULL DEFAULT '',
    eligibility_weight DECIMAL(5,2) DEFAULT 85.00,
    core_values_weight DECIMAL(5,2) DEFAULT 15.00,
    full_payload JSON,
    is_active TINYINT(1) DEFAULT 1,
    status VARCHAR(50) DEFAULT 'draft',
    created_by_role VARCHAR(50),
    created_by_user_id VARCHAR(100),
    created_by_name VARCHAR(150),
    pod_remarks TEXT,
    submitted_at DATETIME(3),
    reviewed_at DATETIME(3),
    start_date DATE,
    end_date DATE,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_templates_department_id (department_id),
    INDEX idx_templates_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5B. CORE VALUES TABLE
CREATE TABLE IF NOT EXISTS core_values (
    id VARCHAR(100) PRIMARY KEY,
    template_id VARCHAR(100) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    weight_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_core_values_template_id (template_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. KPIS TABLE
CREATE TABLE IF NOT EXISTS kpis (
    id VARCHAR(100) PRIMARY KEY,
    template_id VARCHAR(100),
    kra_name VARCHAR(150) NOT NULL,
    kpi_name VARCHAR(255) NOT NULL,
    description TEXT,
    weight_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    evidence_required TINYINT(1) DEFAULT 0,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_kpis_template_id (template_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. EVALUATIONS TABLE (SCORECARDS)
CREATE TABLE IF NOT EXISTS evaluations (
    id VARCHAR(100) PRIMARY KEY,
    cycle_id VARCHAR(100),
    template_id VARCHAR(100),
    workflow_type VARCHAR(50) NOT NULL DEFAULT 'WORKFLOW_REGULAR',
    employee_id VARCHAR(100),
    user_id VARCHAR(100),
    employee_name VARCHAR(150) NOT NULL DEFAULT '',
    employee_email VARCHAR(150),
    department_name VARCHAR(150) NOT NULL DEFAULT '',
    position VARCHAR(150) NOT NULL DEFAULT '',
    appraisal_period VARCHAR(100) NOT NULL DEFAULT '',
    appraisal_date DATE,
    status VARCHAR(50) NOT NULL DEFAULT 'draft',
    released_by VARCHAR(150),
    released_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    eligibility_score DECIMAL(5,2) DEFAULT 0.00,
    core_values_score DECIMAL(5,2) DEFAULT 0.00,
    final_rating DECIMAL(5,2) DEFAULT 0.00,
    rating_classification VARCHAR(100) DEFAULT 'Unsatisfactory',
    appraisee_summary_comment TEXT,
    supervisor_summary_comment TEXT,
    president_summary_comment TEXT,
    pod_validation_comment TEXT,
    kpi_ratings_data JSON,
    core_value_ratings_data JSON,
    signatures_data JSON,
    audit_trail_data JSON,
    development_plan_data JSON,
    personnel_action_data JSON,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_evaluations_employee_id (employee_id),
    INDEX idx_evaluations_user_id (user_id),
    INDEX idx_evaluations_status (status),
    INDEX idx_evaluations_department_name (department_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7B. CALIBRATION REQUESTS TABLE
CREATE TABLE IF NOT EXISTS calibration_requests (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    employee_id VARCHAR(100),
    employee_name VARCHAR(150) NOT NULL DEFAULT '',
    department_id VARCHAR(100),
    department_name VARCHAR(150) NOT NULL DEFAULT '',
    evaluation_title VARCHAR(200),
    requested_component VARCHAR(200) NOT NULL DEFAULT '',
    current_value TEXT,
    requested_value TEXT NOT NULL,
    employee_remark TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'pending_dept_head',
    dept_head_decision VARCHAR(50),
    dept_head_remark TEXT,
    dept_head_reviewed_at DATETIME(3),
    pod_decision VARCHAR(50),
    pod_remark TEXT,
    pod_reviewed_at DATETIME(3),
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_calibration_employee_id (employee_id),
    INDEX idx_calibration_evaluation_id (evaluation_id),
    INDEX idx_calibration_department_id (department_id),
    INDEX idx_calibration_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. KPI RATINGS TABLE
CREATE TABLE IF NOT EXISTS kpi_ratings (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    kpi_id VARCHAR(100),
    kra_name VARCHAR(150) NOT NULL DEFAULT '',
    kpi_name VARCHAR(255) NOT NULL DEFAULT '',
    weight_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    self_rating INT,
    supervisor_rating INT,
    president_rating INT,
    weighted_score DECIMAL(5,2) DEFAULT 0.00,
    comments TEXT,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_kpi_ratings_evaluation_id (evaluation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. CORE VALUE RATINGS TABLE
CREATE TABLE IF NOT EXISTS core_value_ratings (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    core_value_name VARCHAR(150) NOT NULL DEFAULT '',
    description TEXT,
    pod_rating INT,
    peer_rating INT,
    is_rating INT,
    avg_rating DECIMAL(5,2) DEFAULT 0.00,
    weighted_score DECIMAL(5,2) DEFAULT 0.00,
    comments TEXT,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_core_value_ratings_evaluation_id (evaluation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. DIGITAL SIGNATURES TABLE
CREATE TABLE IF NOT EXISTS digital_signatures (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    signer_role VARCHAR(50) NOT NULL DEFAULT '',
    signer_name VARCHAR(150) NOT NULL DEFAULT '',
    position VARCHAR(150),
    department VARCHAR(150),
    employee_id VARCHAR(100),
    signature_data_url LONGTEXT NOT NULL,
    signed_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    ip_address VARCHAR(50),
    INDEX idx_digital_signatures_evaluation_id (evaluation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. EVIDENCE FILES TABLE
CREATE TABLE IF NOT EXISTS evidence_files (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(100) NOT NULL DEFAULT '',
    file_size INT NOT NULL DEFAULT 0,
    upload_date DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    url LONGTEXT NOT NULL,
    INDEX idx_evidence_files_evaluation_id (evaluation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(100) PRIMARY KEY,
    user_id VARCHAR(100),
    recipient_role VARCHAR(50),
    recipient_department VARCHAR(150),
    title VARCHAR(255) NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    category VARCHAR(50) DEFAULT 'evaluation',
    type VARCHAR(50) DEFAULT 'action_required',
    `read` TINYINT(1) DEFAULT 0,
    is_announcement TINYINT(1) DEFAULT 0,
    sender_name VARCHAR(150),
    action_link TEXT,
    expiration_date DATETIME(3),
    evaluation_id VARCHAR(100),
    read_by_users JSON,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_notifications_user_id (user_id),
    INDEX idx_notifications_recipient_role (recipient_role),
    INDEX idx_notifications_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12B. DIRECT MESSAGES TABLE
CREATE TABLE IF NOT EXISTS direct_messages (
    id VARCHAR(100) PRIMARY KEY,
    sender_id VARCHAR(100) NOT NULL,
    sender_name VARCHAR(150) NOT NULL DEFAULT '',
    sender_role VARCHAR(50),
    sender_avatar_url LONGTEXT,
    sender_department VARCHAR(150),
    recipient_id VARCHAR(100) NOT NULL,
    recipient_name VARCHAR(150) NOT NULL DEFAULT '',
    recipient_role VARCHAR(50),
    recipient_avatar_url LONGTEXT,
    recipient_department VARCHAR(150),
    subject VARCHAR(255),
    message TEXT NOT NULL,
    is_concern TINYINT(1) DEFAULT 0,
    category VARCHAR(100),
    is_read TINYINT(1) DEFAULT 0,
    reply_to_id VARCHAR(100),
    reply_to_sender_name VARCHAR(150),
    reply_to_message TEXT,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_direct_messages_sender_id (sender_id),
    INDEX idx_direct_messages_recipient_id (recipient_id),
    INDEX idx_direct_messages_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    performed_by_name VARCHAR(150) NOT NULL DEFAULT '',
    performed_by_role VARCHAR(50) NOT NULL DEFAULT '',
    assigned_to_name VARCHAR(150) NOT NULL DEFAULT '',
    action_performed VARCHAR(255) NOT NULL DEFAULT '',
    previous_status VARCHAR(50) NOT NULL DEFAULT '',
    new_status VARCHAR(50) NOT NULL DEFAULT '',
    remarks TEXT,
    ip_address VARCHAR(50),
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_audit_logs_evaluation_id (evaluation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. EVALUATION HISTORY TABLE
CREATE TABLE IF NOT EXISTS evaluation_history (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100),
    employee_id VARCHAR(100),
    employee_name VARCHAR(150) NOT NULL DEFAULT '',
    department_name VARCHAR(150) NOT NULL DEFAULT '',
    position VARCHAR(150) NOT NULL DEFAULT '',
    appraisal_period VARCHAR(100) NOT NULL DEFAULT '',
    cycle_id VARCHAR(100),
    template_id VARCHAR(100),
    workflow_type VARCHAR(50) NOT NULL DEFAULT '',
    workflow_stage VARCHAR(50) NOT NULL DEFAULT '',
    status VARCHAR(50) NOT NULL DEFAULT '',
    kpi_ratings_data JSON,
    core_value_ratings_data JSON,
    signatures_data JSON,
    development_plan_data JSON,
    personnel_action_data JSON,
    eligibility_score DECIMAL(5,2) DEFAULT 0.00,
    core_values_score DECIMAL(5,2) DEFAULT 0.00,
    final_rating DECIMAL(5,2) DEFAULT 0.00,
    rating_classification VARCHAR(100) DEFAULT 'Unsatisfactory',
    submitted_by_name VARCHAR(150) NOT NULL DEFAULT '',
    submitted_by_role VARCHAR(50) NOT NULL DEFAULT '',
    submitted_by_id VARCHAR(100),
    appraisee_summary_comment TEXT,
    supervisor_summary_comment TEXT,
    president_summary_comment TEXT,
    pod_validation_comment TEXT,
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_eval_history_evaluation_id (evaluation_id),
    INDEX idx_eval_history_employee_id (employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. EVALUATION SCORECARD ARCHIVES TABLE
CREATE TABLE IF NOT EXISTS evaluation_scorecard_archives (
    id VARCHAR(100) PRIMARY KEY,
    evaluation_id VARCHAR(100) NOT NULL,
    employee_id VARCHAR(100) NOT NULL,
    employee_name VARCHAR(150) NOT NULL DEFAULT '',
    employee_email VARCHAR(150),
    department_name VARCHAR(150) NOT NULL DEFAULT '',
    department_id VARCHAR(100),
    position VARCHAR(150) NOT NULL DEFAULT '',
    appraisal_period VARCHAR(100) NOT NULL DEFAULT '',
    cycle_id VARCHAR(100),
    template_id VARCHAR(100),
    workflow_type VARCHAR(50) NOT NULL DEFAULT '',
    workflow_stage VARCHAR(50) NOT NULL DEFAULT '',
    status VARCHAR(50) NOT NULL DEFAULT '',
    kpi_ratings_data JSON,
    core_value_ratings_data JSON,
    signatures_data JSON,
    development_plan_data JSON,
    personnel_action_data JSON,
    evidence_files_data JSON,
    step_history_data JSON,
    audit_trail_data JSON,
    eligibility_score DECIMAL(5,2) DEFAULT 0.00,
    core_values_score DECIMAL(5,2) DEFAULT 0.00,
    final_rating DECIMAL(5,2) DEFAULT 0.00,
    rating_classification VARCHAR(100) DEFAULT 'Unsatisfactory',
    appraisee_summary_comment TEXT,
    supervisor_summary_comment TEXT,
    president_summary_comment TEXT,
    pod_validation_comment TEXT,
    submitted_by_name VARCHAR(150) NOT NULL DEFAULT '',
    submitted_by_role VARCHAR(50) NOT NULL DEFAULT '',
    submitted_by_id VARCHAR(100),
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    archived_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    pdf_url LONGTEXT,
    storage_path VARCHAR(255),
    file_name VARCHAR(255),
    file_size BIGINT,
    uploaded_at DATETIME(3),
    INDEX idx_archives_evaluation_id (evaluation_id),
    INDEX idx_archives_employee_id (employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Grant application user privileges on apes_v1 (replace password in production)
CREATE USER IF NOT EXISTS 'apes_user'@'localhost' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON apes_v1.* TO 'apes_user'@'localhost';
FLUSH PRIVILEGES;

-- 16. PASSWORD RESET TOKENS TABLE (For SMTP Forgot Password flow)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id VARCHAR(100) PRIMARY KEY,
    employee_id VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    used_at DATETIME(3),
    created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_reset_tokens_hash (token_hash),
    INDEX idx_reset_tokens_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
