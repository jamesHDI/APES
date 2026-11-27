import React from 'react';
import { User, Department, AuditLog } from '../../types';
import {
  Users,
  Building2,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  GitBranch,
  UserCheck,
} from 'lucide-react';

interface AdminDashboardProps {
  currentUser: User;
  users: User[];
  departments: Department[];
  auditLogs: AuditLog[];
  onOpenAdminPanel: () => void;
  onOpenWorkflowMonitoring?: () => void;
  onSelectTab?: (tab: string) => void;
}

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  users,
  departments,
  auditLogs,
  onOpenAdminPanel,
  onOpenWorkflowMonitoring,
  onSelectTab,
}) => {
  const quickLinks: Array<{ label: string; icon: React.ElementType; action: () => void; badge?: number }> = [
    { label: 'Directory', icon: UserCheck, action: () => onSelectTab && onSelectTab('employee_mgmt') },
    { label: 'Monitoring', icon: GitBranch, action: onOpenWorkflowMonitoring || onOpenAdminPanel },
    { label: 'Users & Roles', icon: Users, action: onOpenAdminPanel },
    { label: 'Departments', icon: Building2, action: () => onSelectTab && onSelectTab('dept_mgmt') },
  ];

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Compact Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{getGreeting()}</p>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentUser.name}</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">System Admin</span>
          </div>
        </div>
        <button onClick={onOpenAdminPanel} className="btn btn-primary btn-sm shrink-0">
          <ShieldCheck className="w-4 h-4" />
          Admin Panel
        </button>
      </div>

      {/* Two-Column Layout (Left: Stats + Quick Access | Right: Recent Activity) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT PANEL */}
        <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Users</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{users.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Departments</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{departments.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Audit Events</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{auditLogs.length}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">System</p>
              <span className="badge badge-done mt-1.5">Online</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Quick Access</p>
            <div className="grid grid-cols-2 gap-2.5">
              {quickLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.label}
                    onClick={link.action}
                    className="relative flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700 transition-colors text-left"
                  >
                    <Icon className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{link.label}</span>
                    {link.badge !== undefined && link.badge > 0 && (
                      <span className="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950">
                        {link.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className="lg:col-span-7 flex flex-col min-h-0 lg:h-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="shrink-0 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Activity</h3>
            <button onClick={onOpenAdminPanel} className="btn btn-ghost btn-sm text-brand-600 dark:text-brand-400 text-xs">
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 min-h-0 overflow-y-auto">
            {auditLogs.slice(0, 8).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">No recent activity.</div>
            ) : (
              auditLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <div className="flex items-center gap-3 min-w-0">
                    <RotateCcw className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{log.action}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {log.userName} · {log.details}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{log.timestamp}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
