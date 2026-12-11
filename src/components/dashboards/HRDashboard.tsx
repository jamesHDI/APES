import React, { useState } from 'react';
import { User, Evaluation, EvaluationCycle, Department } from '../../types';
import { ArrowRight } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { isSameDepartment } from '../dashboards/DeptHeadDashboard';

interface HRDashboardProps {
  currentUser: User;
  evaluations: Evaluation[];
  cycles: EvaluationCycle[];
  departments: Department[];
  users: User[];
  onOpenEvaluation: (evalId: string) => void;
  onOpenTemplateBuilder: () => void;
  onOpenReports: () => void;
  onSelectTab?: (tab: string) => void;
}

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

export const HRDashboard: React.FC<HRDashboardProps> = ({
  currentUser,
  evaluations,
  departments,
  users,
  onOpenEvaluation,
}) => {
  const [deptFilter, setDeptFilter] = useState('all');

  const activeEvaluations = evaluations.filter((e) => e.status !== 'superseded');
  const completedCount = activeEvaluations.filter(
    (e) => e.status === 'pod_validated' || e.status === 'archived'
  ).length;
  const pendingCount = activeEvaluations.length - completedCount;

  const getEmployeeCount = (dept: Department): number =>
    users.filter(
      (u) =>
        u.isActive !== false &&
        u.isApproved !== false &&
        u.approvalStatus !== 'pending' &&
        isSameDepartment(u.departmentName || u.departmentId, dept.name || dept.id)
    ).length;

  const filteredEvals =
    deptFilter === 'all'
      ? activeEvaluations
      : activeEvaluations.filter((e) => isSameDepartment(e.departmentName || e.departmentId, deptFilter));

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{getGreeting()}</p>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentUser.name}</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">HR Admin</span>
          </div>
        </div>
      </div>

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL: Stats + Departments */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-0">
          <div className="shrink-0 grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">In Progress</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingCount}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Completed</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{completedCount}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Employees</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{users.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Departments</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{departments.length}</p>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="shrink-0 flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Departments</h3>
              {deptFilter !== 'all' && (
                <button
                  onClick={() => setDeptFilter('all')}
                  className="text-[11px] font-semibold text-brand-600 dark:text-brand-400"
                >
                  Show all
                </button>
              )}
            </div>
            <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1">
              {departments.map((d) => {
                const selected = deptFilter === d.name;
                return (
                  <button
                    key={d.id}
                    onClick={() => setDeptFilter(selected ? 'all' : d.name)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors ${selected
                        ? 'bg-orange-50 dark:bg-orange-950/40 text-[#E96B1A] font-bold'
                        : 'bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                  >
                    <span className="truncate">{d.name}</span>
                    <span className="text-[11px] text-slate-400 shrink-0 ml-2">{getEmployeeCount(d)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Evaluations */}
        <div className="lg:col-span-8 flex flex-col min-h-0 lg:h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm gap-3">
          <div className="shrink-0 flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {deptFilter === 'all' ? 'All Evaluations' : `${deptFilter} Evaluations`}
            </h3>
            <span className="text-xs text-slate-400">{filteredEvals.length}</span>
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
                {filteredEvals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No evaluations found.
                    </td>
                  </tr>
                ) : (
                  filteredEvals.map((ev) => (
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
