import React, { useState } from 'react';
import { User, Evaluation, Department, EvaluationTemplate } from '../../types';
import { ArrowRight, Search, Rocket } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { matchIds, matchNames } from '../../utils/supervisorMatching';

interface PODDashboardProps {
  currentUser: User;
  evaluations: Evaluation[];
  departments: Department[];
  templates?: EvaluationTemplate[];
  allUsers?: User[];
  onOpenEvaluation: (evalId: string) => void;
  onOpenReports: () => void;
  onOpenWorkflowMonitoring?: () => void;
  onOpenDeployment?: () => void;
  onOpenTemplateBuilder?: () => void;
}

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

export const PODDashboard: React.FC<PODDashboardProps> = ({
  currentUser,
  evaluations,
  templates = [],
  allUsers = [],
  onOpenEvaluation,
  onOpenDeployment,
  onOpenTemplateBuilder,
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');

  // Exclude superseded/replaced evaluations so all counts stay accurate
  const activeEvaluations = evaluations.filter((e) => e.status !== 'superseded');

  // Evaluations awaiting POD final review OR assigned to currentUser as Immediate Supervisor
  const pendingReviews = activeEvaluations.filter((e) => {
    if (
      e.status === 'pending_pod' ||
      e.status === 'supervisor_completed' ||
      e.status === 'president_completed'
    ) {
      return true;
    }
    if (
      (e.status === 'pending_supervisor' || e.status === 'pending_dept_head' || e.status === 'employee_submitted') &&
      e.employeeId !== currentUser.id
    ) {
      const emp = allUsers.find(
        (u) =>
          matchIds(u.id, e.employeeId) ||
          matchIds(u.employeeNumber, e.employeeId) ||
          (e.employeeEmail && u.email?.toLowerCase() === e.employeeEmail.toLowerCase())
      );
      if (
        emp &&
        (matchIds(emp.immediateSuperiorId, currentUser.id) ||
          matchIds(emp.immediateSuperiorId, currentUser.employeeNumber) ||
          matchNames(emp.immediateSuperiorName, currentUser.name))
      ) {
        return true;
      }
    }
    return false;
  });

  // Exact same formula as Sidebar pendingTemplateCount so numbers always match 100%
  const pendingTemplates = templates.filter(
    (t) =>
      t.status === 'submitted_to_pod' ||
      t.status === 'resubmitted_to_pod' ||
      t.status === 'is_approved' ||
      t.status === 'pod_review'
  );

  const archivedEvaluations = activeEvaluations.filter(
    (e) => e.status === 'archived' || e.status === 'pod_validated'
  );

  const filtered = activeEvaluations.filter((e) => {
    const query = search.toLowerCase().trim();
    const matchSearch =
      query === '' ||
      e.employeeName.toLowerCase().includes(query) ||
      e.position.toLowerCase().includes(query) ||
      e.departmentName.toLowerCase().includes(query);

    const matchDept = deptFilter === 'all' || e.departmentName === deptFilter;

    let matchStage = true;
    if (stageFilter === 'self') {
      matchStage = e.status === 'draft' || e.status === 'reopened';
    } else if (stageFilter === 'dept_head') {
      matchStage =
        e.status === 'pending_supervisor' ||
        e.status === 'pending_dept_head' ||
        e.status === 'employee_submitted';
    } else if (stageFilter === 'president') {
      matchStage = e.status === 'pending_president' || e.status === 'department_head_submitted';
    } else if (stageFilter === 'pod') {
      matchStage =
        e.status === 'pending_pod' ||
        e.status === 'supervisor_completed' ||
        e.status === 'president_completed';
    } else if (stageFilter === 'completed') {
      matchStage = e.status === 'pod_validated' || e.status === 'archived';
    }

    return matchSearch && matchDept && matchStage;
  });

  const deptNames = [...new Set(activeEvaluations.map((e) => e.departmentName))];

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{getGreeting()}</p>
          <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentUser.name}</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">POD Dashboard</span>
          </div>
        </div>

        {onOpenDeployment && (
          <button onClick={onOpenDeployment} className="btn btn-primary btn-sm shrink-0">
            <Rocket className="w-3.5 h-3.5" />
            Deploy Campaign
          </button>
        )}
      </div>

      {/* Two-Column Layout (Left: Stats + Pending Queue | Right: All Evaluations) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-0">
          {/* Compact 2x2 Stats — matches sidebar & Templates 100% */}
          <div className="shrink-0 grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Pending Evals</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingReviews.length}</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenTemplateBuilder?.()}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-[#F28C28]/50 rounded-2xl p-4 shadow-sm transition-colors"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Pending Templates</p>
              <p className="text-2xl font-black text-[#E96B1A] mt-1">{pendingTemplates.length}</p>
            </button>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Completed</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{archivedEvaluations.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Active Evals</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{activeEvaluations.length}</p>
            </div>
          </div>

          {/* Pending Review Queue (POD + Direct Reports) */}
          <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="shrink-0 flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Needs Your Review</h3>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{pendingReviews.length}</span>
            </div>

            {pendingReviews.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">All evaluations caught up.</p>
            ) : (
              <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                {pendingReviews.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{ev.employeeName}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {ev.departmentName} · {ev.status === 'pending_supervisor' ? 'IS Review' : 'POD Review'}
                      </p>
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

        {/* RIGHT PANEL: All Active Evaluations */}
        <div className="lg:col-span-8 flex flex-col min-h-0 lg:h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm gap-3">
          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or department..."
                className="form-input pl-8 py-1.5 text-xs"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="form-input w-auto py-1.5 text-xs"
            >
              <option value="all">All Departments</option>
              {deptNames.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="form-input w-auto py-1.5 text-xs"
            >
              <option value="all">All Stages</option>
              <option value="self">Self</option>
              <option value="dept_head">Immediate Supervisor</option>
              <option value="president">Executive</option>
              <option value="pod">POD Review</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-100 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5 text-left">Employee</th>
                  <th className="px-3.5 py-2.5 text-left">Department</th>
                  <th className="px-3.5 py-2.5 text-center">Rating</th>
                  <th className="px-3.5 py-2.5 text-center">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No evaluations found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                        {ev.employeeName}
                      </td>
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
