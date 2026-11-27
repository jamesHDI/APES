export type Role = 
  | 'employee' 
  | 'supervisor' 
  | 'dept_head' 
  | 'president' 
  | 'pod' 
  | 'hr_admin' 
  | 'system_admin';

export type EmploymentStatus = 'Regular' | 'Probationary' | 'Contractual' | 'Project-based';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Company {
  id: string;
  name: string;
  code: string;
  description?: string;
  isActive?: boolean;
}

export interface User {
  id: string;
  employeeNumber?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  name: string; // Full name
  email: string;
  contactNumber?: string;
  role: Role;
  companyId?: string;
  companyName?: string;
  departmentId: string;
  departmentName: string;
  position?: string;
  employmentStatus?: EmploymentStatus;
  dateHired?: string;
  avatarUrl?: string;
  immediateSuperiorId?: string;
  immediateSuperiorName?: string;
  immediateSupervisorId?: string;
  immediateSupervisorName?: string;
  departmentHeadId?: string;
  departmentHeadName?: string;
  defaultTemplateId?: string;
  username?: string;
  isActive?: boolean;
  isApproved?: boolean;
  approvalStatus?: ApprovalStatus;
  hrRejectionRemarks?: string;
  isDepartmentHead?: boolean;
  // Profile & Auth extras
  personalEmail?: string;
  password?: string;                  // local demo auth only
  requiresPasswordChange?: boolean;   // force change on first login
}

export const isPendingUser = (u: User): boolean => {
  if (!u) return false;
  if (u.role === 'system_admin') return false;
  if (u.approvalStatus === 'approved' || u.approvalStatus === 'rejected') return false;
  if (u.isApproved === true) return false;

  const statusStr = (u.approvalStatus || '').toString().toLowerCase();
  if (statusStr === 'pending' || statusStr === 'pending_approval' || statusStr.includes('pending')) {
    return true;
  }

  if (u.isApproved === false || u.isApproved === undefined || u.isApproved === null) {
    return true;
  }

  return false;
};

export interface Department {
  id: string;
  name: string;
  code: string;
  companyId?: string;
  companyName?: string;
  headId?: string;
  headName: string;
  defaultTemplateId?: string;
  employeeCount?: number;
  memberCount?: number;
  isActive?: boolean;
}

export interface Position {
  id: string;
  title: string;
  departmentId: string;
  level: 'Staff' | 'Associate' | 'Officer' | 'Supervisor' | 'Department Head' | 'Executive';
}

export interface RatingStandard {
  rating: 1 | 2 | 3 | 4 | 5;
  label?: string;
  description: string;
}

export interface KPIStandard {
  rating: 1 | 2 | 3 | 4 | 5;
  description: string;
}

export interface KPITemplateItem {
  id: string;
  kraId: string;
  kraName: string;
  name: string;
  description: string;
  weightPercent: number;
  standards?: RatingStandard[];
  evidenceRequired?: boolean;
}

export interface KPI {
  id: string;
  name: string;
  description: string;
  weight: number; // percentage (e.g., 25 for 25%)
  target?: string;
  standards?: KPIStandard[];
}

export interface KRACategory {
  id: string;
  name: string;
  weight?: number; // percentage (e.g., 60 for 60%)
  categoryWeightPercent?: number;
  kpis: KPITemplateItem[] | KPI[] | any[];
}

export type TemplateStatus = 
  | 'draft' 
  | 'submitted_to_is'
  | 'is_review'
  | 'returned_by_is'
  | 'is_approved'
  | 'submitted_to_pod' 
  | 'returned_for_revision' 
  | 'resubmitted_to_pod' 
  | 'pod_review' 
  | 'returned_by_pod'
  | 'pod_approved'
  | 'approved' 
  | 'deployed';

export interface EvaluationTemplate {
  id: string;
  title: string;
  companyId?: string;
  companyName?: string;
  departmentId: string;
  departmentName: string;
  evaluationPeriod: string;
  startDate?: string;   // ISO date string, e.g. "2026-01-01"
  endDate?: string;     // ISO date string, e.g. "2026-12-31"
  isCustomPeriod?: boolean;
  customPeriodStart?: string;
  customPeriodEnd?: string;
  kraWeight?: number; // typically 85
  coreValuesWeight?: number; // typically 15
  kraCategories: KRACategory[];
  formulaConfig: {
    eligibilityWeight: number;
    coreValuesWeight: number;
  };
  coreValues: CoreValue[];
  classificationRanges?: {
    min: number;
    max: number;
    label: string;
    code: string;
    color: string;
  }[];
  isActive: boolean;
  createdAt: string;
  // Template workflow & ownership fields
  status?: TemplateStatus;
  createdByRole?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdForEmployeeId?: string;
  createdForEmployeeName?: string;
  createdForUserId?: string;
  createdForName?: string;
  createdForEmployeeNumber?: string;
  createdForPosition?: string;
  templateSource?: 'EMPLOYEE' | 'IS' | 'POD' | 'DEPT_HEAD';
  immediateSuperiorId?: string;
  immediateSuperiorName?: string;
  immediateSupervisorId?: string;
  immediateSupervisorName?: string;
  currentReviewerId?: string;
  currentReviewerName?: string;
  isRemarks?: string;
  isReviewRemarks?: string;
  podRemarks?: string;
  submittedAt?: string;
  reviewedAt?: string;
  isApprovedAt?: string;
  podApprovedAt?: string;
  deployedAt?: string;
  updatedAt?: string;
  submittedToIsAt?: string;
  submittedToPodAt?: string;
  isReviewedAt?: string;
  isReviewerId?: string;
  isReviewerName?: string;
  podReviewedAt?: string;
  podReviewerId?: string;
  podReviewerName?: string;
  version?: number;
  isLocked?: boolean;
  revisionHistory?: any[];
  // Reusable template & deployment cycle links
  isReusable?: boolean;
  savedAsReusableAt?: string;
  savedByUserId?: string;
  savedByName?: string;
  sourceTemplateId?: string;
  sourceTemplateTitle?: string;
  deploymentCycleId?: string;
  deploymentCycleName?: string;
  deployedByUserId?: string;
  deployedByName?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedByUserId?: string;
}

export type DeploymentStatus = 'draft' | 'scheduled' | 'active' | 'closed' | 'archived';
export type AssignmentType = 'all' | 'departments' | 'employees';

export interface EvaluationDeployment {
  id: string;
  title: string;
  period: string;
  year: number | string;
  templateId: string;
  templateTitle?: string;
  description?: string;
  startDate: string;
  endDate: string; // Deadline
  assignmentType: AssignmentType;
  targetDepartmentIds?: string[];
  targetEmployeeIds?: string[];
  status: DeploymentStatus;
  totalAssigned: number;
  completedCount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EvaluationCycle {
  id: string;
  name: string;
  period: string;
  startDate: string;
  endDate: string;
  status: 'upcoming' | 'active' | 'closed' | 'archived';
  totalAssigned: number;
  completedCount: number;
}

// Change 4 — Rating Adjustment History
export interface RatingAdjustment {
  role: 'employee' | 'supervisor' | 'dept_head' | 'president' | 'pod';
  adjustedBy: string;
  previousRating: number;
  newRating: number;
  timestamp: string;
  remark?: string;
}

export interface KPIRating {
  kpiId: string;
  kraId: string;
  kraName: string;
  name: string;
  weightPercent: number;
  selfRating: number;
  supervisorRating: number;
  presidentRating: number;
  podRating?: number;
  weightedScore: number;
  comments: string;
  standards: RatingStandard[];
  evidenceRequired: boolean;
  ratingHistory?: RatingAdjustment[]; // Change 4 — sequential adjustment trail
}

export interface CoreValue {
  id: string;
  name: string;
  description: string;
  weightPercent?: number;
  sortOrder?: number;
}

export interface CoreValueRating {
  coreValueId: string;
  name: string;
  description: string;
  podRating: number;   
  peerRating: number;  
  isRating: number;    
  avgRating: number;   
  weightedScore: number; 
  comments: string;
}

export interface LearningNeed {
  id: string;
  program: string;
  targetDate: string;
  responsiblePerson: string;
  progressPercent: number;
}

export interface DevelopmentPlan {
  strengths: string;
  areasForImprovement: string;
  learningNeeds: LearningNeed[];
}

export type ActionType = 
  | 'promotion'
  | 'salary_adjustment'
  | 'regularization'
  | 'transfer'
  | 'pip'
  | 'termination'
  | 'no_action';

export interface PersonnelAction {
  actionType: ActionType;
  newPosition?: string;
  effectiveDate?: string;
  remarks?: string;
  recommendedBy?: string;
  recommendedDate?: string;
  isApproved?: boolean;
}

export interface DigitalSignature {
  role: 'employee' | 'supervisor' | 'dept_head' | 'president' | 'pod' | 'hr';
  signerName: string;
  signatureDataUrl: string;
  signedAt: string;
  ipAddress?: string;
  employeeId?: string;
  position?: string;
  department?: string;
  dateSigned?: string;
  timeSigned?: string;
}

export interface EvidenceFile {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadDate: string;
  url: string;
}

export type EvaluationWorkflowType = 
  | 'WORKFLOW_REGULAR' 
  | 'WORKFLOW_NO_IS' 
  | 'WORKFLOW_DEPT_HEAD' 
  | 'WORKFLOW_A' 
  | 'WORKFLOW_B';

export type EvaluationStatus = 
  | 'draft'
  | 'employee_submitted'
  | 'department_head_submitted'
  | 'pending_supervisor'
  | 'pending_dept_head'
  | 'pending_president'
  | 'pending_pod'
  | 'supervisor_completed'
  | 'president_completed'
  | 'pod_validated'
  | 'archived'
  | 'reopened'
  | 'superseded';

export interface EvaluationStepHistory {
  stepId: string;
  stepLabel: string;
  approverName: string;
  approverRole: string;
  completedAt: string;
}

export interface EvaluationAuditTrailEntry {
  id: string;
  timestamp: string;
  performedBy: string;
  performedByRole: string;
  assignedTo: string;
  actionPerformed: string;
  previousStatus: string;
  newStatus: string;
  remarks?: string;
  ipAddress?: string;
}

export interface EvaluationHistory {
  id: string;
  evaluationId: string;
  employeeId: string;
  employeeName: string;
  departmentName: string;
  position: string;
  appraisalPeriod: string;
  cycleId?: string;
  templateId?: string;
  workflowType: string;
  workflowStage: string;
  status: string;
  kpiRatings: any[];
  coreValueRatings: any[];
  signatures: Record<string, any>;
  developmentPlan: Record<string, any>;
  personnelAction: Record<string, any>;
  eligibilityScore: number;
  coreValuesScore: number;
  finalRating: number;
  ratingClassification: string;
  submittedByName: string;
  submittedByRole: string;
  submittedById?: string;
  appraiseeSummaryComment?: string;
  supervisorSummaryComment?: string;
  presidentSummaryComment?: string;
  podValidationComment?: string;
  createdAt: string;
}

export interface EvaluationScorecardArchive {
  id: string;
  evaluationId: string;
  employeeId: string;
  employeeName: string;
  employeeEmail?: string;
  companyId?: string;
  companyName?: string;
  departmentName: string;
  departmentId?: string;
  position: string;
  immediateSuperiorId?: string;
  immediateSuperiorName?: string;
  immediateSupervisorId?: string;
  immediateSupervisorName?: string;
  appraisalPeriod: string;
  cycleId?: string;
  templateId?: string;
  workflowType: string;
  workflowStage: string;
  status: string;
  kpiRatingsData: any[];
  coreValueRatingsData: any[];
  signaturesData: Record<string, any>;
  developmentPlanData: Record<string, any>;
  personnelActionData: Record<string, any>;
  evidenceFilesData: any[];
  stepHistoryData?: any[];
  auditTrailData?: any[];
  eligibilityScore: number;
  coreValuesScore: number;
  finalRating: number;
  ratingClassification: string;
  appraiseeSummaryComment?: string;
  supervisorSummaryComment?: string;
  presidentSummaryComment?: string;
  podValidationComment?: string;
  submittedByName: string;
  submittedByRole: string;
  submittedById?: string;
  createdAt: string;
  archivedAt: string;
  pdfUrl?: string;
  storagePath?: string;
  fileName?: string;
  fileSize?: number;
  uploadedAt?: string;
}

export interface Evaluation {
  id: string;
  cycleId: string;
  title?: string;
  templateId: string;
  templateTitle?: string;
  workflowType: EvaluationWorkflowType;
  employeeId: string;
  userId: string;
  employeeName: string;
  employeeEmail?: string;
  companyId?: string;
  companyName?: string;
  departmentName: string;
  departmentId?: string;
  position: string;
  immediateSuperiorId?: string;
  immediateSuperiorName?: string;
  immediateSupervisorId?: string;
  immediateSupervisorName?: string;
  isDepartmentHead?: boolean;
  appraisalPeriod: string;
  appraisalDate: string;
  deploymentId?: string;
  deadline?: string;
  returnReason?: string;
  returnedBy?: string;
  returnedByRole?: string;
  status: EvaluationStatus;
  
  // Real-time Calculated Metrics
  eligibilityScore: number;
  coreValuesScore: number; 
  totalEligibilityWeightedRating: number;
  totalCoreValuesWeightedRating: number; 
  finalRating: number;
  ratingClassification: string;

  kpiRatings: KPIRating[];
  coreValueRatings: CoreValueRating[];
  formulaConfig?: {
    eligibilityWeight: number;
    coreValuesWeight: number;
  };
  developmentPlan: DevelopmentPlan;
  personnelAction: PersonnelAction;
  signatures: {
    employee?: DigitalSignature;
    supervisor?: DigitalSignature;
    deptHead?: DigitalSignature;
    president?: DigitalSignature;
    pod?: DigitalSignature;
    hr?: DigitalSignature;
  };
  evidenceFiles: EvidenceFile[];
  stepHistory?: EvaluationStepHistory[];
  auditTrail?: EvaluationAuditTrailEntry[];
  appraiseeSummaryComment?: string;
  supervisorSummaryComment?: string;
  presidentSummaryComment?: string;
  podValidationComment?: string;
  createdAt: string;
  updatedAt: string;
}

export type NotificationCategory = 'evaluation' | 'account' | 'approval' | 'system' | 'announcement';

export interface Notification {
  id: string;
  userId?: string;
  recipientRole?: Role | 'ALL' | 'ALL_ADMINS';
  recipientDepartment?: string;
  title: string;
  message: string;
  category?: NotificationCategory;
  date: string;
  read: boolean;
  readByUsers?: string[];
  link?: string;
  actionLink?: string;
  type: 'info' | 'action_required' | 'success' | 'alert';
  isAnnouncement?: boolean;
  expirationDate?: string;
  employeeName?: string;
  departmentName?: string;
  appraisalPeriod?: string;
  status?: string;
  senderName?: string;
  dateTime?: string;
  evaluationId?: string;
  templateId?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  ipAddress?: string;
}

// Change 2 — Calibration Request
export type CalibrationStatus =
  | 'pending_dept_head'
  | 'accepted'
  | 'rejected'
  | 'resubmitted_to_pod'
  | 'pod_approved'
  | 'pod_rejected'
  | 'deployed';

export interface CalibrationRequest {
  id: string;
  evaluationId: string;
  employeeId: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  evaluationTitle?: string;
  requestedComponent: string; // e.g. "KPI: Sales Target Weight"
  currentValue: string;       // e.g. "Weight: 20%"
  requestedValue: string;     // e.g. "Weight: 15%"
  employeeRemark: string;
  status: CalibrationStatus;
  deptHeadDecision?: 'accepted' | 'rejected';
  deptHeadRemark?: string;
  deptHeadReviewedAt?: string;
  podDecision?: 'approved' | 'rejected';
  podRemark?: string;
  podReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// Messenger & Direct Concerns
export interface DirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  senderAvatarUrl?: string;
  senderDepartment?: string;
  recipientId: string;
  recipientName: string;
  recipientRole?: string;
  recipientAvatarUrl?: string;
  recipientDepartment?: string;
  subject?: string;
  message: string;
  isConcern?: boolean;
  category?: string; // e.g. 'General', 'Evaluation Concern', 'KPI Question', 'Calibration', 'System Support'
  read: boolean;
  replyToId?: string;
  replyToSenderName?: string;
  replyToMessage?: string;
  createdAt: string;
}

