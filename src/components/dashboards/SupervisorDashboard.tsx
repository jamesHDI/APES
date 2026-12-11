import React, { useState } from 'react';
import { User, Evaluation, EvaluationTemplate } from '../../types';
import { ArrowRight, Search, Layers } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { matchIds, matchNames, checkIsISForTemplate } from '../../utils/supervisorMatching';

interface SupervisorDashboardProps {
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

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  currentUser,
  evaluations,
  allUsers = [],
  templates = [],
  onOpenEvaluation,
  onOpenTemplateBuilder,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const myDirectReports = allUsers.filter(
    (u) =>
      u.id !== currentUser.id &&
      (matchIds(u.immediateSuperiorId, currentUser.id) ||
        matchIds(u.immediateSuperiorId, currentUser.employeeNumber) ||
        matchNames(u.immediateSuperiorName, currentUser.name))
  );

  const teamEvaluations = evaluations.filter((e) => {
    if (e.status === 'superseded' || e.employeeId === currentUser.id) return false;
    const isReport = myDirectReports.some(
      (r) => matchIds(r.id, e.employeeId) || matchIds(r.employeeNumber, e.employeeId)
    );
    const isSameDept =
      (e.departmentName || '').toLowerCase() === (currentUser.departmentName || '').toLowerCase();
    return isReport || isSameDept;
  });

  const pendingReviews = teamEvaluations.filter(
    (e) => e.status === 'pending_supervisor' || e.status === 'employee_submitted'
  );

  const pendingTemplateReviews = templates.filter(
    (t) =>
      checkIsISForTemplate(currentUser, t, allUsers) &&
      (t.status === 'submitted_to_is' || t.status === 'is_review')
  );

  const completedReviews = teamEvaluations.filter(
    (e) =>
      e.status === 'supervisor_completed' ||
      e.status === 'archived' ||
      e.status === 'pending_pod' ||
      e.status === 'pod_validated'
  );

  const avgTeamScore =
    teamEvaluations.length > 0
      ? (teamEvaluations.reduce((acc, e) => acc + e.finalRating, 0) / teamEvaluations.length).toFixed(2)
      : '—';

  const filtered = teamEvaluations.filter((e) => {
    const q = search.toLowerCase().trim();
    const matchSearch =
      q === '' ||
      e.employeeName.toLowerCase().includes(q) ||
      e.position.toLowerCase().includes(q) ||
      (e.departmentName && e.departmentName.toLowerCase().includes(q));
    const matchStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchSearch && matchStatus;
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
              Immediate Supervisor · {currentUser.departmentName}
            </span>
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
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Needs Review</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingReviews.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Completed</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{completedReviews.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Team</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{teamEvaluations.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Avg Score</p>
              <p className="text-2xl font-black text-[#E96B1A] mt-1">{avgTeamScore}</p>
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
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team member..."
                className="form-input pl-8 py-1.5 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input w-auto py-1.5 text-xs"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="pending_supervisor">Pending Review</option>
              <option value="pending_pod">Pending POD</option>
              <option value="archived">Archived</option>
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
                      No team evaluations found.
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
