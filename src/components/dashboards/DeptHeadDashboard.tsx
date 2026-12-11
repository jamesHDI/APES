import React, { useState } from 'react';
import { User, Evaluation, EvaluationTemplate } from '../../types';
import { ArrowRight, Search, Layers } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { getUserActiveEvaluation } from '../../utils/workflowUtils';
import { matchIds, matchNames, checkIsISForTemplate } from '../../utils/supervisorMatching';

interface DeptHeadDashboardProps {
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

export const isSameDepartment = (deptA?: string, deptB?: string): boolean => {
  if (!deptA || !deptB) return false;
  const cleanA = deptA.trim().toLowerCase();
  const cleanB = deptB.trim().toLowerCase();
  if (cleanA === cleanB) return true;

  const norm = (str: string) => {
    const s = str.trim().toLowerCase();
    if (s === 'dept_adm' || s === 'adm' || s === 'admin' || s === 'administration' || s.startsWith('admin')) return 'admin';
    if (s === 'dept_acc' || s === 'acc' || s === 'accounting' || s.startsWith('acc')) return 'accounting';
    if (s === 'dept_sls' || s === 'sls' || s === 'sales' || s.startsWith('sale')) return 'sales';
    if (s === 'dept_ops' || s === 'ops' || s === 'operations' || s.startsWith('oper')) return 'operations';
    if (s === 'dept_hr' || s === 'pohr' || s === 'hr' || s === 'human resources' || s === 'people & organization development' || s === 'people operations' || s.includes('people')) return 'hr';
    if (s === 'dept_bmc' || s === 'bmc') return 'bmc';
    if (s === 'dept_fop' || s === 'fop') return 'fop';
    if (s === 'dept_gaw' || s === 'gaw') return 'gaw';
    if (s === 'dept_lgl' || s === 'lgl' || s === 'legal' || s.startsWith('leg')) return 'legal';
    if (s === 'dept_mkt' || s === 'mkt' || s === 'marketing' || s.startsWith('mkt') || s.startsWith('market')) return 'marketing';
    return s;
  };

  const nA = norm(deptA);
  const nB = norm(deptB);
  return nA === nB || cleanA.includes(cleanB) || cleanB.includes(cleanA);
};

export const DeptHeadDashboard: React.FC<DeptHeadDashboardProps> = ({
  currentUser,
  evaluations,
  allUsers = [],
  templates = [],
  onOpenEvaluation,
  onOpenTemplateBuilder,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');

  const mySelfEvaluation = getUserActiveEvaluation(currentUser, evaluations);

  const deptEvaluations = evaluations.filter((e) => {
    if (e.status === 'superseded' || e.employeeId === currentUser.id) return false;
    const sameDept = isSameDepartment(
      e.departmentName || e.departmentId,
      currentUser.departmentName || currentUser.departmentId
    );
    const empUser = allUsers.find(
      (u) =>
        matchIds(u.id, e.employeeId) ||
        matchIds(u.employeeNumber, e.employeeId) ||
        (e.employeeEmail && u.email.toLowerCase() === e.employeeEmail.toLowerCase())
    );
    const assignedToMe = Boolean(
      (empUser?.departmentHeadId &&
        (matchIds(empUser.departmentHeadId, currentUser.id) ||
          matchIds(empUser.departmentHeadId, currentUser.employeeNumber))) ||
        (empUser?.immediateSuperiorId &&
          (matchIds(empUser.immediateSuperiorId, currentUser.id) ||
            matchIds(empUser.immediateSuperiorId, currentUser.employeeNumber) ||
            matchNames(empUser.immediateSuperiorName, currentUser.name)))
    );
    return sameDept || assignedToMe;
  });

  const pendingReviews = deptEvaluations.filter(
    (e) => e.status === 'pending_dept_head' || e.status === 'employee_submitted' || e.status === 'pending_supervisor'
  );
  const completedOrPod = deptEvaluations.filter(
    (e) => e.status === 'pending_pod' || e.status === 'pod_validated' || e.status === 'archived'
  );
  const pendingTemplateReviews = templates.filter(
    (t) =>
      checkIsISForTemplate(currentUser, t, allUsers) &&
      (t.status === 'submitted_to_is' || t.status === 'is_review')
  );
  const avgDeptScore =
    deptEvaluations.length > 0
      ? (deptEvaluations.reduce((acc, e) => acc + e.finalRating, 0) / deptEvaluations.length).toFixed(2)
      : '—';

  const filtered = deptEvaluations.filter((ev) => {
    const q = searchTerm.toLowerCase().trim();
    const matchSearch =
      q === '' ||
      ev.employeeName.toLowerCase().includes(q) ||
      ev.position.toLowerCase().includes(q);
    if (!matchSearch) return false;
    if (statusFilter === 'PENDING') {
      return ev.status === 'pending_dept_head' || ev.status === 'employee_submitted' || ev.status === 'pending_supervisor';
    }
    if (statusFilter === 'COMPLETED') {
      return ev.status === 'pending_pod' || ev.status === 'pod_validated' || ev.status === 'archived';
    }
    return true;
  });

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{getGreeting()}</p>
          <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentUser.name}</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Department Head · {currentUser.departmentName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mySelfEvaluation && (
            <button onClick={() => onOpenEvaluation(mySelfEvaluation.id)} className="btn btn-primary btn-sm">
              My Self-Eval
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {pendingTemplateReviews.length > 0 && onOpenTemplateBuilder && (
            <button onClick={onOpenTemplateBuilder} className="btn btn-secondary btn-sm">
              <Layers className="w-3.5 h-3.5" />
              {pendingTemplateReviews.length} Templates
            </button>
          )}
        </div>
      </div>

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-0">
          <div className="shrink-0 grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Needs Review</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingReviews.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Completed</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{completedOrPod.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Dept Total</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{deptEvaluations.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Avg Score</p>
              <p className="text-2xl font-black text-[#E96B1A] mt-1">{avgDeptScore}</p>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="shrink-0 flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pending Reviews</h3>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{pendingReviews.length}</span>
            </div>
            {pendingReviews.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">All caught up.</p>
            ) : (
              <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                {pendingReviews.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{ev.employeeName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{ev.position}</p>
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
          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search department member..."
                className="form-input pl-8 py-1.5 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'COMPLETED')}
              className="form-input w-auto py-1.5 text-xs"
            >
              <option value="ALL">All Status</option>
              <option value="PENDING">Pending Review</option>
              <option value="COMPLETED">Completed / POD</option>
            </select>
          </div>

          <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-100 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5 text-left">Employee</th>
                  <th className="px-3.5 py-2.5 text-left">Position</th>
                  <th className="px-3.5 py-2.5 text-center">Rating</th>
                  <th className="px-3.5 py-2.5 text-center">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No department evaluations found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">{ev.employeeName}</td>
                      <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">{ev.position}</td>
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
