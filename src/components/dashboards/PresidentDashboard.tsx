import React from 'react';
import { User, Evaluation, EvaluationTemplate } from '../../types';
import { ArrowRight, Layers } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { checkIsISForTemplate } from '../../utils/supervisorMatching';

interface PresidentDashboardProps {
  currentUser: User;
  evaluations: Evaluation[];
  allUsers?: User[];
  templates?: EvaluationTemplate[];
  onOpenEvaluation: (evalId: string) => void;
  onOpenTemplateBuilder?: () => void;
}

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

export const PresidentDashboard: React.FC<PresidentDashboardProps> = ({
  currentUser,
  evaluations,
  allUsers = [],
  templates = [],
  onOpenEvaluation,
  onOpenTemplateBuilder,
}) => {
  const activeEvaluations = evaluations.filter((e) => e.status !== 'superseded');
  const deptHeadEvals = activeEvaluations.filter(
    (e) => e.workflowType === 'WORKFLOW_DEPT_HEAD' || e.workflowType === 'WORKFLOW_B' || e.isDepartmentHead
  );
  const pendingPresidentReviews = deptHeadEvals.filter(
    (e) => e.status === 'pending_president' || e.status === 'department_head_submitted'
  );
  const completedPresidentReviews = deptHeadEvals.filter(
    (e) => e.status === 'pending_pod' || e.status === 'archived' || e.status === 'pod_validated'
  );
  const pendingTemplateReviews = (templates || []).filter(
    (t) =>
      checkIsISForTemplate(currentUser, t, allUsers) &&
      (t.status === 'submitted_to_is' || t.status === 'is_review')
  );
  const rated = evaluations.filter((e) => e.finalRating > 0);
  const companyAvg =
    rated.length > 0 ? (rated.reduce((s, e) => s + e.finalRating, 0) / rated.length).toFixed(2) : '—';

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{getGreeting()}</p>
          <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentUser.name}</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">President & CEO</span>
          </div>
        </div>

        {pendingTemplateReviews.length > 0 && onOpenTemplateBuilder && (
          <button onClick={onOpenTemplateBuilder} className="btn btn-primary btn-sm shrink-0">
            <Layers className="w-3.5 h-3.5" />
            {pendingTemplateReviews.length} Template{pendingTemplateReviews.length > 1 ? 's' : ''} Pending
          </button>
        )}
      </div>

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-0">
          <div className="shrink-0 grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Pending Review</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingPresidentReviews.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Completed</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{completedPresidentReviews.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Dept Heads</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{deptHeadEvals.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Company Avg</p>
              <p className="text-2xl font-black text-[#E96B1A] mt-1">{companyAvg}</p>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="shrink-0 flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Needs Executive Review</h3>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{pendingPresidentReviews.length}</span>
            </div>
            {pendingPresidentReviews.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">All caught up.</p>
            ) : (
              <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                {pendingPresidentReviews.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{ev.employeeName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{ev.departmentName}</p>
                    </div>
                    <button
                      onClick={() => onOpenEvaluation(ev.id)}
                      className="btn btn-primary btn-sm text-xs shrink-0"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className="lg:col-span-8 flex flex-col min-h-0 lg:h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm gap-3">
          <div className="shrink-0 flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Department Head Evaluations</h3>
            <span className="text-xs text-slate-400">{deptHeadEvals.length} total</span>
          </div>

          <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-100 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5 text-left">Department Head</th>
                  <th className="px-3.5 py-2.5 text-left">Department</th>
                  <th className="px-3.5 py-2.5 text-center">Rating</th>
                  <th className="px-3.5 py-2.5 text-center">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {deptHeadEvals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No department head evaluations yet.
                    </td>
                  </tr>
                ) : (
                  deptHeadEvals.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">{ev.employeeName}</td>
                      <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">{ev.departmentName}</td>
                      <td className="px-3.5 py-2.5 text-center font-bold text-slate-800 dark:text-slate-200">
                        {ev.finalRating ? ev.finalRating.toFixed(2) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        <StatusBadge status={ev.status} size="sm" />
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          onClick={() => onOpenEvaluation(ev.id)}
                          className="btn btn-ghost btn-sm text-brand-600 dark:text-brand-400"
                        >
                          Open
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
