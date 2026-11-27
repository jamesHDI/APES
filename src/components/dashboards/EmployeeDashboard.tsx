import React from 'react';
import { User, Evaluation, EvaluationTemplate } from '../../types';
import {
  CheckCircle2,
  Clock,
  ArrowRight,
  Paperclip,
  CalendarDays,
  Lock,
} from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { getUserActiveEvaluation, getUserLatestEvaluation } from '../../utils/workflowUtils';
import { checkEvaluationAccess } from '../../utils/deploymentRules';

interface EmployeeDashboardProps {
  currentUser: User;
  evaluations: Evaluation[];
  templates?: EvaluationTemplate[];
  onOpenEvaluation: (evalId: string) => void;
}

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const getStepIndex = (status?: string) => {
  switch (status) {
    case 'draft':
    case 'reopened':
      return 0;
    case 'pending_dept_head':
    case 'employee_submitted':
    case 'pending_supervisor':
    case 'pending_president':
    case 'department_head_submitted':
      return 1;
    case 'pending_pod':
    case 'supervisor_completed':
    case 'president_completed':
      return 2;
    case 'pod_validated':
    case 'archived':
      return 3;
    default:
      return -1;
  }
};

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  currentUser,
  evaluations,
  templates,
  onOpenEvaluation,
}) => {
  const activeEvaluation = getUserActiveEvaluation(currentUser, evaluations);
  const latestEvaluation = getUserLatestEvaluation(currentUser, evaluations);
  const displayEvaluation = activeEvaluation || latestEvaluation;

  const currentTemplate = templates?.find((t) => t.id === displayEvaluation?.templateId);
  const eligibilityWeight = currentTemplate?.formulaConfig?.eligibilityWeight ?? 85;
  const coreValuesWeight = currentTemplate?.formulaConfig?.coreValuesWeight ?? 15;

  const activeAccess = checkEvaluationAccess(activeEvaluation, currentUser);
  const isCampaignBlocked = activeAccess.isBlocked;
  const needsAction =
    !isCampaignBlocked && (activeEvaluation?.status === 'draft' || activeEvaluation?.status === 'reopened');

  const shortStatusText: Record<string, string> = {
    draft: 'Ready to fill out and submit.',
    reopened: 'Returned for revision — please update.',
    pending_supervisor: 'Waiting for Immediate Supervisor review.',
    pending_dept_head: 'Waiting for Immediate Supervisor review.',
    pending_pod: 'Waiting for final POD review.',
    pod_validated: 'Completed and validated.',
    archived: 'Completed and archived.',
  };

  let statusNote = activeEvaluation
    ? shortStatusText[activeEvaluation.status] ?? 'In progress.'
    : 'No active evaluation assigned.';

  if (activeEvaluation && isCampaignBlocked) {
    statusNote =
      activeAccess.reason === 'overdue'
        ? `Deadline passed (${activeAccess.deadline || 'Overdue'}) — locked.`
        : 'Campaign closed — locked.';
  }

  const currentStep = getStepIndex(displayEvaluation?.status);
  const steps = ['Self', 'Supervisor', 'POD', 'Done'];
  const ratingColors = ['', 'text-rose-600', 'text-amber-600', 'text-brand-600', 'text-emerald-600'];

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{getGreeting()}</p>
          <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentUser.name}</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {currentUser.position} · {currentUser.departmentName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {displayEvaluation && <StatusBadge status={displayEvaluation.status} size="sm" />}
          {displayEvaluation && (
            <button
              onClick={() => onOpenEvaluation(displayEvaluation.id)}
              className={`btn btn-sm ${isCampaignBlocked ? 'btn-secondary' : 'btn-primary'}`}
            >
              {isCampaignBlocked ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Locked</span>
                </>
              ) : (
                <>
                  <span>{activeEvaluation ? 'Open Evaluation' : 'View Scorecard'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Two-Column Main Layout (Left: Summary & Status | Right: KPIs) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL */}
        <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
          {/* Score Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Overall Rating</p>
                <p className="text-3xl font-black text-[#E96B1A] mt-0.5 leading-none">
                  {displayEvaluation?.finalRating ? displayEvaluation.finalRating.toFixed(2) : '—'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {displayEvaluation?.ratingClassification ?? 'Not yet rated'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Period</p>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">
                  {displayEvaluation?.appraisalPeriod ?? '—'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">KPI ({eligibilityWeight}%)</p>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {displayEvaluation?.eligibilityScore ? displayEvaluation.eligibilityScore.toFixed(2) : '0.00'}
                  <span className="text-[11px] font-normal text-slate-400"> / 3.40</span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Core Values ({coreValuesWeight}%)</p>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {displayEvaluation?.totalCoreValuesWeightedRating
                    ? displayEvaluation.totalCoreValuesWeightedRating.toFixed(2)
                    : '0.00'}
                  <span className="text-[11px] font-normal text-slate-400"> / 0.60</span>
                </p>
              </div>
            </div>
          </div>

          {/* Status & Progress Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  needsAction
                    ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {needsAction ? <Clock className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {needsAction ? 'Action Needed' : 'Status'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{statusNote}</p>
              </div>
            </div>

            {displayEvaluation && (
              <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                {steps.map((label, idx) => {
                  const done = currentStep > idx || currentStep === 3;
                  const active = currentStep === idx && currentStep !== 3;
                  return (
                    <div
                      key={label}
                      className={`text-center py-1.5 px-1 rounded-lg text-[11px] font-semibold ${
                        done
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : active
                          ? 'bg-orange-50 dark:bg-orange-950/50 text-[#E96B1A] dark:text-orange-300 ring-1 ring-orange-300/60'
                          : 'bg-slate-50 dark:bg-slate-800/50 text-slate-400'
                      }`}
                    >
                      {label}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col min-h-0 lg:h-full">
          <div className="shrink-0 flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">KPI Overview</h3>
            {displayEvaluation && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onOpenEvaluation(displayEvaluation.id)}
                  className="btn btn-secondary btn-sm text-xs"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Evidence
                </button>
                <button
                  onClick={() => onOpenEvaluation(displayEvaluation.id)}
                  className="btn btn-secondary btn-sm text-xs"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  Details
                </button>
              </div>
            )}
          </div>

          {displayEvaluation && displayEvaluation.kpiRatings.length > 0 ? (
            <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
              {displayEvaluation.kpiRatings.map((kpi) => {
                const rating = kpi.supervisorRating || kpi.selfRating || 0;
                return (
                  <div
                    key={kpi.kpiId}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{kpi.name}</p>
                      <p className="text-[11px] text-slate-400">Weight {kpi.weightPercent}%</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`text-base font-black ${ratingColors[rating] || 'text-slate-500'}`}>
                        {rating || '—'}
                      </span>
                      <span className="text-[11px] text-slate-400">/4</span>
                      <p className="text-[10px] text-slate-400">{kpi.weightedScore.toFixed(2)} pts</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No KPI items yet</p>
              <p className="text-xs text-slate-400">
                Your KPIs will appear here once an evaluation is assigned.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
