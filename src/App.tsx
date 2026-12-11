import React, { useState, useEffect, useRef, useMemo } from 'react';
import { User, Role, Evaluation, EvaluationTemplate, Department, EvaluationCycle, Notification, isPendingUser, EvaluationScorecardArchive, DevelopmentPlan, PersonnelAction, DirectMessage } from './types';
import { MASTER_SALES_EVALUATION_TEMPLATE } from './constants/masterSalesTemplate';
import { MASTER_EMPLOYEES } from './constants/masterOrganization';
import { isExcludedUser } from './services/storage';

const mergeMasterWithSupabaseUsers = (sbUsers: User[]): User[] => {
  const resultsMap = new Map<string, User>();

  // 1. Seed all master employees by canonical ID
  for (const emp of MASTER_EMPLOYEES) {
    if (emp && emp.id && !isExcludedUser(emp)) {
      resultsMap.set(emp.id, { ...emp });
    }
  }

  // 2. Overlay Supabase users
  if (Array.isArray(sbUsers)) {
    for (const u of sbUsers) {
      if (!u || isExcludedUser(u)) continue;

      let matchKey: string | null = null;
      for (const [key, existing] of resultsMap.entries()) {
          const normalizeNum = (n?: string) => (n || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().trim();
          const matchNum = u.employeeNumber && existing.employeeNumber && 
            (u.employeeNumber.toLowerCase().trim() === existing.employeeNumber.toLowerCase().trim() ||
             (normalizeNum(u.employeeNumber) && normalizeNum(u.employeeNumber) === normalizeNum(existing.employeeNumber)));
          const matchId = u.id && (u.id === existing.id || u.id.toLowerCase() === existing.id.toLowerCase());
          const matchEmail = u.email && existing.email && 
            u.email.toLowerCase().trim() === existing.email.toLowerCase().trim();
          const matchUsername = u.username && existing.username && 
            u.username.toLowerCase().trim() === existing.username.toLowerCase().trim();
          const matchName = u.name && existing.name &&
            u.name.toLowerCase().trim() === existing.name.toLowerCase().trim();

          if (matchNum || matchId || matchEmail || matchUsername || matchName) {
            matchKey = key;
            break;
          }
      }

      if (matchKey) {
        const existing = resultsMap.get(matchKey)!;
        resultsMap.set(matchKey, {
          ...existing,
          ...u,
          requiresPasswordChange: u.requiresPasswordChange !== undefined ? u.requiresPasswordChange : (existing.requiresPasswordChange ?? false),
          password: u.password || existing.password || '',
          id: existing.id,
          companyId: existing.companyId || u.companyId,
          companyName: existing.companyName || u.companyName,
          departmentId: existing.departmentId || u.departmentId,
          departmentName: existing.departmentName || u.departmentName
        });
      } else if (u.id) {
        resultsMap.set(u.id, u);
      }
    }
  }

  // 3. Deduplicate strictly by employeeNumber, email, and ID
  const finalUsers: User[] = [];
  const seenNumbers = new Set<string>();
  const seenEmails = new Set<string>();
  const seenIds = new Set<string>();

  for (const u of resultsMap.values()) {
    if (!u) continue;
    const numKey = u.employeeNumber ? u.employeeNumber.toLowerCase().trim() : '';
    const emailKey = u.email ? u.email.toLowerCase().trim() : '';
    const idKey = (u.id || '').toLowerCase().trim();

    if (numKey && seenNumbers.has(numKey)) continue;
    if (emailKey && seenEmails.has(emailKey)) continue;
    if (idKey && seenIds.has(idKey)) continue;

    if (numKey) seenNumbers.add(numKey);
    if (emailKey) seenEmails.add(emailKey);
    if (idKey) seenIds.add(idKey);

    finalUsers.push(u);
  }

  return finalUsers;
};
import { 
  getStoredUsers, 
  saveUsers,
  getStoredCurrentUser, 
  setCurrentUserStore, 
  clearCurrentUserStore,
  getStoredDepartments, 
  saveDepartments,
  getStoredTemplates, 
  saveTemplates, 
  getStoredCycles, 
  getStoredEvaluations, 
  saveEvaluations, 
  saveSingleEvaluation, 
  assignNewEvaluationToEmployee,
  createDraftEvaluationInMemory,
  deduplicateEvaluations,
  getStoredEvaluationHistory,
  getStoredScorecardArchives,
  getStoredAuditLogs,
  getStoredDirectMessages,
  resetToDefaultSeedData,
  SEED_USERS,
  getStoredDeployments,
  saveDeployments
} from './services/storage';
import { checkIsISForTemplate, checkIsTemplateOwner } from './utils/supervisorMatching';
import { 
  fetchEmployeesFromSupabase, 
  fetchDepartmentsFromSupabase, 
  fetchEvaluationsFromSupabase,
  fetchNotificationsFromSupabase,
  fetchEvaluationHistoryFromSupabase,
  fetchScorecardArchivesFromSupabase,
  saveEmployeeToSupabase,
  saveEmployeeToSupabaseDetailed,
  saveDepartmentToSupabase,
  findEmployeeInSupabase,
  isValidUuid,
  ensureUuid,
  saveEvaluationTemplateToSupabase,
  fetchEvaluationTemplatesFromSupabase,
  deleteEvaluationTemplateFromSupabase,
  deleteEmployeeFromSupabase,
  syncAllMasterEmployeesToSupabase
} from './services/supabaseService';
import { supabase, isSupabaseConfigured, triggerRealtimeBroadcast } from './services/supabaseClient';
import { 
  getStoredNotifications, 
  getRoleBasedNotifications, 
  markNotificationAsRead,
  mergeRemoteNotifications 
} from './services/notificationService';

import { AnnouncementModal } from './components/common/AnnouncementModal';
import { logoutUser } from './services/authService';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { EvaluationForm } from './components/evaluation/EvaluationForm';
import { PrintableScorecard } from './components/evaluation/PrintableScorecard';
import { TemplateBuilder } from './components/templates/TemplateBuilder';
import { EmployeeDashboard } from './components/dashboards/EmployeeDashboard';
import { SupervisorDashboard } from './components/dashboards/SupervisorDashboard';
import { HRDashboard } from './components/dashboards/HRDashboard';
import { DeptHeadDashboard } from './components/dashboards/DeptHeadDashboard';
import { PresidentDashboard } from './components/dashboards/PresidentDashboard';
import { PODDashboard } from './components/dashboards/PODDashboard';
import { AdminDashboard } from './components/dashboards/AdminDashboard';
import { ReportsCenter } from './components/reports/ReportsCenter';
import { SystemAdminPanel } from './components/admin/SystemAdminPanel';
import { WorkflowMonitoring } from './components/admin/WorkflowMonitoring';
import { EvaluationDeploymentManager } from './components/admin/EvaluationDeploymentManager';
import { EvaluationHistoryView } from './components/evaluation/EvaluationHistoryView';
import { EmployeeManagement } from './components/admin/EmployeeManagement';
import { DepartmentManagement } from './components/admin/DepartmentManagement';
import { OrgHierarchyViewer } from './components/admin/OrgHierarchyViewer';
import { PendingApprovalsDashboard } from './components/admin/PendingApprovalsDashboard';
import { LoginModal } from './components/auth/LoginModal';
import { MyProfile } from './components/profile/MyProfile';
import { ChangePasswordModal } from './components/auth/ChangePasswordModal';
import { CalibrationRequestForm } from './components/calibration/CalibrationRequestForm';
import { CalibrationRequestsManager } from './components/calibration/CalibrationRequestsManager';
import { MessengerModal } from './components/messenger/MessengerModal';
import {
  isDevTestingModeActive,
  endDevTestingSession,
  isDevSessionExpired,
} from './services/devTestingService';
import { ShieldAlert, Lock, AlertCircle, Calendar, Send, MessageSquare, CheckCircle2 } from 'lucide-react';
import { checkEvaluationAccess } from './utils/deploymentRules';
import { EvaluationDeployment } from './types';
import { triggerCampaignAccessRequestNotification } from './services/notificationService';

import { determineWorkflowType, isUserDepartmentHead, getUserActiveEvaluation, getUserLatestEvaluation, isEvaluationCompleted } from './utils/workflowUtils';

export const isTabAllowedForRole = (tab: string, role?: Role): boolean => {
  if (!role) return false;
  if (tab === 'dashboard' || tab === 'my_profile') return true;

  switch (role) {
    case 'employee':
      return ['dashboard', 'evaluations', 'org_hierarchy', 'my_template', 'calibration_request', 'my_history', 'my_profile'].includes(tab);
    case 'supervisor':
      return ['dashboard', 'evaluations', 'org_hierarchy', 'my_template', 'template_builder', 'reports', 'my_history', 'my_profile'].includes(tab);
    case 'dept_head':
      return ['dashboard', 'evaluations', 'org_hierarchy', 'my_template', 'template_builder', 'calibration_requests', 'reports', 'my_history', 'my_profile'].includes(tab);
    case 'president':
      return ['dashboard', 'evaluations', 'org_hierarchy', 'my_template', 'template_builder', 'reports', 'my_history', 'my_profile'].includes(tab);
    case 'pod':
      return [
        'dashboard', 'evaluations', 'my_template', 'employee_mgmt',
        'dept_mgmt', 'org_hierarchy', 'workflow_monitoring', 'evaluation_deployment',
        'template_builder', 'calibration_pod_review', 'admin_panel', 'my_history', 'reports', 'my_profile'
      ].includes(tab);
    case 'hr_admin':
      return [
        'dashboard', 'evaluations', 'my_template', 'employee_mgmt',
        'dept_mgmt', 'org_hierarchy', 'workflow_monitoring', 'evaluation_deployment',
        'template_builder', 'admin_panel', 'my_history', 'reports', 'my_profile'
      ].includes(tab);
    case 'system_admin':
      return [
        'dashboard', 'my_template', 'employee_mgmt', 'dept_mgmt',
        'org_hierarchy', 'workflow_monitoring', 'evaluation_deployment',
        'template_builder', 'admin_panel', 'my_history', 'reports', 'my_profile'
      ].includes(tab);
    default:
      return ['dashboard', 'evaluations', 'org_hierarchy', 'my_profile'].includes(tab);
  }
};

const mergeEvaluationTemplates = (remote: EvaluationTemplate[] | null, local: EvaluationTemplate[]): EvaluationTemplate[] => {
  const result: EvaluationTemplate[] = [];
  const seenIds = new Set<string>();

  // 1. Remote Supabase templates take highest priority
  if (remote && remote.length > 0) {
    for (const r of remote) {
      if (r && r.id && !seenIds.has(r.id)) {
        seenIds.add(r.id);
        result.push(r);
      }
    }
  }

  // 2. Merge local templates that are not yet in remote
  for (const l of local) {
    if (l && l.id && !seenIds.has(l.id)) {
      seenIds.add(l.id);
      result.push(l);
    }
  }

  if (result.length === 0) {
    result.push(MASTER_SALES_EVALUATION_TEMPLATE);
  }

  return result;
};

export const App: React.FC = () => {
  const [users, setUsers] = useState<User[]>(getStoredUsers());
  const [currentUser, setCurrentUser] = useState<User>(() => getStoredCurrentUser() || SEED_USERS[0]);
  
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isSessionLoading, setIsSessionLoading] = useState<boolean>(true);
  const [isDevMode, setIsDevMode] = useState<boolean>(() => isDevTestingModeActive());

  const [departments, setDepartments] = useState<Department[]>(getStoredDepartments());
  const [templates, setTemplates] = useState<EvaluationTemplate[]>(getStoredTemplates());
  const [cycles, setCycles] = useState<EvaluationCycle[]>(getStoredCycles());
  const [evaluations, setEvaluations] = useState<Evaluation[]>(getStoredEvaluations());
  const [auditLogs, setAuditLogs] = useState(getStoredAuditLogs());
  const [notifications, setNotifications] = useState<Notification[]>(() => getRoleBasedNotifications(currentUser));
  const [showAnnouncementModal, setShowAnnouncementModal] = useState<boolean>(false);
  const [showMessengerModal, setShowMessengerModal] = useState<boolean>(false);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>(() => getStoredDirectMessages());

  const pendingAccountCount = useMemo(() => {
    return (users || []).filter(isPendingUser).length;
  }, [users]);

  const unreadDirectMessagesCount = useMemo(() => {
    if (!directMessages || !Array.isArray(directMessages) || !currentUser?.id) return 0;
    return directMessages.filter(
      (m) =>
        m &&
        !m.read &&
        (m.recipientId === currentUser.id || m.recipientId === 'all') &&
        m.senderId !== currentUser.id
    ).length;
  }, [directMessages, currentUser?.id]);

  const pendingTemplateCount = useMemo(() => {
    if (!currentUser) return 0;
    if (currentUser.role === 'pod' || currentUser.role === 'hr_admin' || currentUser.role === 'system_admin') {
      return templates.filter(t => t.status === 'submitted_to_pod' || t.status === 'resubmitted_to_pod' || t.status === 'is_approved' || t.status === 'pod_review').length;
    }
    return templates.filter(t => {
      const isIS = checkIsISForTemplate(currentUser, t, users);
      return isIS && (t.status === 'submitted_to_is' || t.status === 'is_review');
    }).length;
  }, [currentUser, templates, users]);

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedEvalId, setSelectedEvalId] = useState<string>('');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('apes_dark_mode_v3');
      return stored === 'true';
    } catch {
      return false;
    }
  });
  const [viewMode, setViewMode] = useState<'normal' | 'printable'>('normal');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [evaluationHistory, setEvaluationHistory] = useState<any[]>([]);
  const [scorecardArchives, setScorecardArchives] = useState<EvaluationScorecardArchive[]>([]);
  const [deployments, setDeployments] = useState<EvaluationDeployment[]>(() => getStoredDeployments());
  const [inactiveAccountModal, setInactiveAccountModal] = useState<{ open: boolean; message: string }>({ open: false, message: '' });
  const [campaignBlockedModal, setCampaignBlockedModal] = useState<{
    isOpen: boolean;
    title: string;
    reason: string;
    deadline?: string;
    message: string;
    evaluationId?: string;
    requestSent?: boolean;
    isSending?: boolean;
  }>({
    isOpen: false,
    title: '',
    reason: '',
    deadline: '',
    message: '',
    evaluationId: '',
    requestSent: false,
    isSending: false,
  });

  const handleOpenEvaluation = (id: string) => {
    const targetEval = evaluations.find(e => e.id === id);
    if (targetEval) {
      const access = checkEvaluationAccess(targetEval, currentUser, deployments);
      if (access.isBlocked) {
        setCampaignBlockedModal({
          isOpen: true,
          title: access.title || 'Evaluation Campaign Closed',
          reason: access.reason || 'closed',
          deadline: access.deadline,
          message: access.message || 'Access to open, fill out, or edit this evaluation is closed by POD.',
          evaluationId: id,
          requestSent: false,
          isSending: false,
        });
        return;
      }
    }
    setSelectedEvalId(id);
    setActiveTab('evaluations');
    setViewMode('normal');
  };

  const handleRequestCampaignAccessFromModal = async () => {
    setCampaignBlockedModal(prev => ({ ...prev, isSending: true }));
    try {
      await triggerCampaignAccessRequestNotification(
        currentUser,
        campaignBlockedModal.title || 'Evaluation Campaign',
        campaignBlockedModal.reason || 'closed',
        'Requesting access / reactivation from campaign notification alert.',
        campaignBlockedModal.deadline,
        campaignBlockedModal.evaluationId
      );
      setCampaignBlockedModal(prev => ({ ...prev, requestSent: true, isSending: false }));
      if (isSupabaseConfigured && currentUser) {
        const fresh = await fetchNotificationsFromSupabase(currentUser.id, currentUser.role);
        if (fresh) setNotifications(getRoleBasedNotifications(fresh, currentUser));
      }
    } catch (err) {
      console.error('Failed to submit campaign access request:', err);
      setCampaignBlockedModal(prev => ({ ...prev, isSending: false }));
    }
  };

  const lastAvatarUpdateRef = useRef<{ url: string; timestamp: number } | null>(null);
  const currentUserRef = useRef<User>(currentUser);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('apes_dark_mode_v3', String(darkMode));
    } catch {}
  }, [darkMode]);

  useEffect(() => {
    console.log(`[Avatar Source] App.tsx currentUser.avatarUrl changed to: ${currentUser.avatarUrl ? currentUser.avatarUrl.substring(0, 40) + '...' : '(empty)'}`);
  }, [currentUser.avatarUrl]);

  useEffect(() => {
    const handleDirectMessagesUpdate = () => {
      setDirectMessages(getStoredDirectMessages());
    };
    window.addEventListener('apes_direct_messages_updated', handleDirectMessagesUpdate);
    window.addEventListener('storage', handleDirectMessagesUpdate);
    return () => {
      window.removeEventListener('apes_direct_messages_updated', handleDirectMessagesUpdate);
      window.removeEventListener('storage', handleDirectMessagesUpdate);
    };
  }, []);

  useEffect(() => {
    if (!currentUser || !isAuthenticated || isDevTestingModeActive()) return;
    if (currentUser.isActive !== true || currentUser.isApproved !== true || currentUser.approvalStatus === 'pending' || currentUser.approvalStatus === 'rejected') {
      setInactiveAccountModal({
        open: true,
        message: 'Your account has been placed on hold by the System Administrator or People Operations. Please contact HR/POD for assistance.'
      });
    }
  }, [currentUser, isAuthenticated]);

  const handleInactiveAccountOk = async () => {
    setInactiveAccountModal({ open: false, message: '' });
    await handleLogout();
  };

  // ── Password Recovery Listeners (for Supabase email reset links) ─────────────
  const [showRecoveryModal, setShowRecoveryModal] = useState<boolean>(false);
  const [recoverySessionUser, setRecoverySessionUser] = useState<User | null>(null);
  const [recoveryErrorMsg, setRecoveryErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      // 1. Check for errors returned by Supabase (e.g., expired or invalid token)
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      if (hash.includes('error=') || search.includes('error=')) {
        const params = new URLSearchParams(hash.replace(/^#/, '') || search.replace(/^\?/, ''));
        const desc = params.get('error_description') || params.get('error');
        if (desc) {
          console.warn('[Auth Recovery] Link error detected:', desc);
          setRecoveryErrorMsg(decodeURIComponent(desc.replace(/\+/g, ' ')));
          try {
            window.history.replaceState(null, '', window.location.pathname);
          } catch {}
        }
      }

      // 2. Listen for Supabase Auth state events
      const authSub = (supabase.auth as any).onAuthStateChange(async (event: string, session: any) => {
        if (event === 'PASSWORD_RECOVERY') {
          console.log('[Auth] Supabase PASSWORD_RECOVERY event received');
          const email = session?.user?.email;
          if (email) {
            const user = (await findEmployeeInSupabase(email)) || {
              id: session.user.id,
              name: session.user.user_metadata?.full_name || email.split('@')[0],
              email: email,
              role: 'employee',
              departmentId: 'dept_gen',
              departmentName: 'General',
            } as User;
            setRecoverySessionUser(user);
            setShowRecoveryModal(true);
          }
        }
      });

      // 3. Fallback check for recovery parameters in URL
      if (hash.includes('type=recovery') || search.includes('type=recovery') || search.includes('reset_password=true')) {
        (supabase.auth as any).getSession().then(async (res: any) => {
          const session = res?.data?.session;
          if (session?.user?.email) {
            const user = (await findEmployeeInSupabase(session.user.email)) || {
              id: session.user.id,
              name: session.user.user_metadata?.full_name || session.user.email.split('@')[0],
              email: session.user.email,
              role: 'employee',
              departmentId: 'dept_gen',
              departmentName: 'General',
            } as User;
            setRecoverySessionUser(user);
            setShowRecoveryModal(true);
          }
        }).catch((e: any) => console.warn('[Auth Recovery] Session check note:', e));
      }

      return () => {
        authSub?.data?.subscription?.unsubscribe?.();
      };
    }
  }, []);

  // 1. Session Restoration Effect (On App Mount)
  useEffect(() => {
    let isMounted = true;
    const timeoutGuard = setTimeout(() => {
      if (isMounted) setIsSessionLoading(false);
    }, 2000);

    const initSession = async () => {
      try {
        const isSessionActive = sessionStorage.getItem('apes_session_active_v3') === 'true';
        const activeDevMode = isDevTestingModeActive();
        if (activeDevMode) {
          setIsDevMode(true);
        }

        if (!isSessionActive) {
          clearCurrentUserStore();
          if (isMounted) {
            setIsAuthenticated(false);
            setIsSessionLoading(false);
          }
          return;
        }

        const rawSavedTab = sessionStorage.getItem('apes_active_tab_v3');
        try {
          localStorage.removeItem('apes_active_tab_v3'); // Ensure no cross-tab state leakage
        } catch {}
        let storedUser = getStoredCurrentUser();

        if (storedUser) {
          // Fetch fresh authoritative user profile from Supabase PostgreSQL cloud database on mount/refresh
          if (isSupabaseConfigured) {
            try {
              const freshUser = (await findEmployeeInSupabase(storedUser.id)) || (await findEmployeeInSupabase(storedUser.email));
              if (freshUser) {
                const shouldRequireChange = activeDevMode ? false : (freshUser.requiresPasswordChange ?? false);
                // Preserve local avatar if DB has blank, but use fresh DB password and flag
                storedUser = {
                  ...freshUser,
                  requiresPasswordChange: shouldRequireChange,
                  avatarUrl: storedUser.avatarUrl || freshUser.avatarUrl || '',
                  password: freshUser.password || storedUser.password || '',
                };
                setCurrentUserStore(storedUser);
              }
            } catch (e) {
              console.warn('[App Init] Could not fetch fresh profile from Supabase, using stored fallback:', e);
            }
          }

          if (storedUser && (activeDevMode || (storedUser.isActive === true && storedUser.isApproved === true && storedUser.approvalStatus === 'approved'))) {
            if (isMounted) {
              setCurrentUser(storedUser);
              setIsAuthenticated(true);
              sessionStorage.setItem('apes_session_active_v3', 'true');
              setNotifications(getRoleBasedNotifications(storedUser));
              const validTab = (rawSavedTab && isTabAllowedForRole(rawSavedTab, storedUser.role)) ? rawSavedTab : 'dashboard';
              setActiveTab(validTab);
            }
          } else {
            clearCurrentUserStore();
            if (isMounted) setIsAuthenticated(false);
          }
        } else {
          clearCurrentUserStore();
          if (isMounted) {
            setIsAuthenticated(false);
          }
        }
      } catch (err) {
        console.warn('Error restoring session:', err);
        clearCurrentUserStore();
        if (isMounted) setIsAuthenticated(false);
      } finally {
        if (isMounted) {
          setIsSessionLoading(false);
          clearTimeout(timeoutGuard);
        }
      }
    };

    initSession();

    return () => {
      isMounted = false;
      clearTimeout(timeoutGuard);
    };
  }, []);

  // 1.5. Initialize stored evaluation history and archives from local storage
  useEffect(() => {
    setEvaluationHistory(getStoredEvaluationHistory());
    setScorecardArchives(getStoredScorecardArchives());
  }, []);

  // Lazy load evaluation history & scorecard archives from Supabase ONLY when visiting 'my_history' tab (saves ~90% egress on initial app load)
  useEffect(() => {
    if (activeTab === 'my_history' && isSupabaseConfigured) {
      if (evaluationHistory.length === 0) {
        fetchEvaluationHistoryFromSupabase().then(sbHistory => {
          if (sbHistory && sbHistory.length > 0) setEvaluationHistory(sbHistory);
        }).catch(() => {});
      }
      if (scorecardArchives.length === 0) {
        fetchScorecardArchivesFromSupabase().then(sbArchives => {
          if (sbArchives && sbArchives.length > 0) setScorecardArchives(sbArchives);
        }).catch(() => {});
      }
    }
  }, [activeTab]);

  // 2. Real-time Database & Notification Polling (Optimized for Zero-Waste Egress)
  useEffect(() => {
    let isMounted = true;
    let lastLightweightSyncTimestamp = 0;
    let lastHiddenTimestamp = 0;

    // Full startup sync (runs ONCE on mount/login, uses in-memory cached departments & templates)
    const runInitialSync = async () => {
      if (!isSupabaseConfigured) {
        setUsers(getStoredUsers());
        setEvaluations(getStoredEvaluations());
        return;
      }

      try {
        const curUser = currentUserRef.current;
        const isAuth = isAuthenticatedRef.current;

        const sbUsers = await fetchEmployeesFromSupabase();
        if (!isMounted) return;
        if (sbUsers && sbUsers.length > 0) {
          const mergedUsers = mergeMasterWithSupabaseUsers(sbUsers);
          setUsers(mergedUsers);
          saveUsers(mergedUsers);

          // Live profile sync across devices for logged-in user
          if (isAuth) {
            setCurrentUser((prevUser: User) => {
              if (!prevUser) return prevUser;
              const updatedSelf = sbUsers.find(
                (u) =>
                  (u.employeeNumber && prevUser.employeeNumber && u.employeeNumber.toLowerCase().trim() === prevUser.employeeNumber.toLowerCase().trim()) ||
                  u.email.toLowerCase().trim() === prevUser.email.toLowerCase().trim() ||
                  u.id === prevUser.id
              );
              if (updatedSelf) {
                const resolvedAvatarUrl = prevUser.avatarUrl || updatedSelf.avatarUrl || '';
                const mergedSelf: User = {
                  ...updatedSelf,
                  avatarUrl: resolvedAvatarUrl,
                  personalEmail: updatedSelf.personalEmail || prevUser.personalEmail || '',
                  requiresPasswordChange: isDevTestingModeActive() ? false : (updatedSelf.requiresPasswordChange ?? false)
                };
                if (
                  prevUser.avatarUrl === mergedSelf.avatarUrl &&
                  prevUser.name === mergedSelf.name &&
                  prevUser.email === mergedSelf.email &&
                  prevUser.position === mergedSelf.position &&
                  prevUser.departmentName === mergedSelf.departmentName
                ) {
                  return prevUser;
                }
                setCurrentUserStore(mergedSelf);
                return mergedSelf;
              }
              return prevUser;
            });
          }
        }

        const sbDepts = await fetchDepartmentsFromSupabase();
        if (!isMounted) return;
        if (sbDepts && sbDepts.length > 0) setDepartments(sbDepts);

        const sbTemplates = await fetchEvaluationTemplatesFromSupabase();
        if (!isMounted) return;
        if (sbTemplates && sbTemplates.length > 0) {
          setTemplates(sbTemplates);
          saveTemplates(sbTemplates);
        }

        const privilegedRoles = ['system_admin', 'hr_admin', 'pod', 'dept_head', 'supervisor', 'president'];
        const isPrivileged = curUser?.role && privilegedRoles.includes(curUser.role);
        const sbEvals = await fetchEvaluationsFromSupabase(isPrivileged ? undefined : curUser);
        if (!isMounted) return;
        if (sbEvals) {
          setEvaluations(sbEvals);
          saveEvaluations(sbEvals);
        }

        const sbNotifs = await fetchNotificationsFromSupabase(curUser?.id, curUser?.role);
        if (!isMounted) return;
        if (sbNotifs) {
          setNotifications(getRoleBasedNotifications(sbNotifs, curUser));
        }
      } catch (syncErr) {
        console.warn('[APES Sync] Initial startup sync note:', syncErr);
      }
    };

    // Lightweight sync: strictly refreshes evaluations and notifications (zero templates/departments egress)
    const runLightweightSync = async () => {
      const now = Date.now();
      if (now - lastLightweightSyncTimestamp < 10000) return; // 10s cooldown
      lastLightweightSyncTimestamp = now;

      if (!isSupabaseConfigured) return;

      try {
        const curUser = currentUserRef.current;
        const privilegedRoles = ['system_admin', 'hr_admin', 'pod', 'dept_head', 'supervisor', 'president'];
        const isPrivileged = curUser?.role && privilegedRoles.includes(curUser.role);

        const [sbEvals, sbNotifs] = await Promise.all([
          fetchEvaluationsFromSupabase(isPrivileged ? undefined : curUser),
          fetchNotificationsFromSupabase(curUser?.id, curUser?.role)
        ]);

        if (!isMounted) return;
        if (sbEvals) {
          setEvaluations(sbEvals);
          saveEvaluations(sbEvals);
        }
        if (sbNotifs) {
          setNotifications(getRoleBasedNotifications(sbNotifs, curUser));
        }
      } catch (err) {
        console.warn('[APES Sync] Lightweight poll note:', err);
      }
    };

    // Initial load
    runInitialSync();

    // Visibility change handler: only sync if tab was in background for > 3 minutes (180,000ms)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenTimestamp = Date.now();
      } else if (document.visibilityState === 'visible') {
        const awayMs = Date.now() - lastHiddenTimestamp;
        if (lastHiddenTimestamp > 0 && awayMs > 180000) {
          runLightweightSync();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Idle heartbeat poll: every 3 minutes (180s instead of 60s), lightweight only
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        runLightweightSync();
      }
    }, 180000);

    // Targeted WebSocket Broadcast Channel (event-driven on mutations only)
    let broadcastChannel: any = null;

    if (isSupabaseConfigured && supabase) {
      try {
        broadcastChannel = supabase
          .channel('apes_broadcast_events')
          .on('broadcast', { event: 'data_changed' }, (msg: any) => {
            const changeType = msg?.payload?.type;
            const cur = currentUserRef.current;

            if (changeType === 'notification_read' || changeType === 'notifications_read_all' || changeType === 'announcement') {
              if (cur) {
                fetchNotificationsFromSupabase(cur.id, cur.role).then(sbNotifs => {
                  if (sbNotifs && isMounted) setNotifications(getRoleBasedNotifications(sbNotifs, cur));
                });
              }
              return;
            }

            if (changeType === 'template_workflow') {
              fetchEvaluationTemplatesFromSupabase(true).then(sbTemplates => {
                if (sbTemplates && isMounted) {
                  setTemplates(prev => {
                    const result = mergeEvaluationTemplates(sbTemplates, prev);
                    saveTemplates(result);
                    return result;
                  });
                }
              });
              if (cur) {
                fetchNotificationsFromSupabase(cur.id, cur.role).then(sbNotifs => {
                  if (sbNotifs && isMounted) setNotifications(getRoleBasedNotifications(sbNotifs, cur));
                });
              }
              return;
            }

            if (changeType === 'workflow' || changeType === 'campaign_access_request') {
              runLightweightSync();
              return;
            }

            if (changeType === 'registration' || changeType === 'employee') {
              fetchEmployeesFromSupabase(true).then(sbUsers => {
                if (sbUsers && isMounted) {
                  const mergedUsers = mergeMasterWithSupabaseUsers(sbUsers);
                  setUsers(mergedUsers);
                  saveUsers(mergedUsers);
                }
              });
              if (cur) {
                fetchNotificationsFromSupabase(cur.id, cur.role).then(sbNotifs => {
                  if (sbNotifs && isMounted) setNotifications(getRoleBasedNotifications(sbNotifs, cur));
                });
              }
              return;
            }

            // General mutation fallback
            runLightweightSync();
          })
          .subscribe();
      } catch (e) {
        console.warn('Broadcast channel subscription error:', e);
      }
    }

    return () => {
      isMounted = false;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      lastAvatarUpdateRef.current = null;
      if (supabase && broadcastChannel) {
        supabase.removeChannel(broadcastChannel);
      }
    };
  }, [currentUser?.id]);

  const handleLoginSuccess = async (authenticatedUser: User) => {
    const devActive = isDevTestingModeActive();
    setIsDevMode(devActive);

    const safeAuthUser: User = {
      ...authenticatedUser,
      requiresPasswordChange: devActive ? false : authenticatedUser.requiresPasswordChange,
    };

    setCurrentUser(safeAuthUser);
    setCurrentUserStore(safeAuthUser);
    currentUserRef.current = safeAuthUser;
    sessionStorage.setItem('apes_session_active_v3', 'true');
    localStorage.removeItem('apes_session_active_v3');
    setIsAuthenticated(true);
    isAuthenticatedRef.current = true;

    // Fetch all fresh data from Supabase on login
    if (isSupabaseConfigured) {
      try {
        const sbUsers = await fetchEmployeesFromSupabase(true);
        if (sbUsers && sbUsers.length > 0) {
          setUsers(sbUsers);
          const dbUser = sbUsers.find(
            (u) => u.email.toLowerCase() === authenticatedUser.email.toLowerCase() || u.id === authenticatedUser.id
          );
          if (dbUser) {
            const mergedUser: User = {
              ...dbUser,
              avatarUrl: authenticatedUser.avatarUrl || dbUser.avatarUrl || '',
              personalEmail: dbUser.personalEmail || authenticatedUser.personalEmail || '',
              requiresPasswordChange: devActive ? false : (dbUser.requiresPasswordChange ?? authenticatedUser.requiresPasswordChange)
            };
            setCurrentUser(mergedUser);
            setCurrentUserStore(mergedUser);
            currentUserRef.current = mergedUser;
          }
        }

        const currentUserId = currentUserRef.current?.id || authenticatedUser.id;
        const currentUserRole = currentUserRef.current?.role || authenticatedUser.role;

        const activeUserObj = currentUserRef.current || authenticatedUser;
        const privilegedRoles = ['system_admin', 'hr_admin', 'pod', 'dept_head', 'supervisor', 'president'];
        const isPrivileged = currentUserRole && privilegedRoles.includes(currentUserRole);
        const [sbDepts, sbEvals, sbNotifs, sbTemplates] = await Promise.all([
          fetchDepartmentsFromSupabase(),
          fetchEvaluationsFromSupabase(isPrivileged ? undefined : activeUserObj),
          fetchNotificationsFromSupabase(currentUserId, currentUserRole),
          fetchEvaluationTemplatesFromSupabase()
        ]);

        if (sbDepts && sbDepts.length > 0) setDepartments(sbDepts);
        if (sbTemplates && sbTemplates.length > 0) {
          setTemplates(sbTemplates);
          saveTemplates(sbTemplates);
        }
        if (sbEvals) {
          const cleanEvals = deduplicateEvaluations(sbEvals);
          setEvaluations(cleanEvals);
          saveEvaluations(cleanEvals);
        }
        if (sbNotifs) {
          setNotifications(getRoleBasedNotifications(sbNotifs, activeUserObj));
        }
      } catch (e) {
        console.warn('Login sync note:', e);
      }
    }

    const targetRole = currentUserRef.current?.role || authenticatedUser.role;
    const rawSavedTab = sessionStorage.getItem('apes_active_tab_v3');
    try {
      localStorage.removeItem('apes_active_tab_v3');
    } catch {}
    const validatedTab = (rawSavedTab && isTabAllowedForRole(rawSavedTab, targetRole)) ? rawSavedTab : 'dashboard';
    setActiveTab(validatedTab);
  };

  const handleSelectTab = (tab: string) => {
    const safeTab = isTabAllowedForRole(tab, currentUser?.role) ? tab : 'dashboard';
    setActiveTab(safeTab);
    setViewMode('normal');
    try {
      sessionStorage.setItem('apes_active_tab_v3', safeTab);
      localStorage.removeItem('apes_active_tab_v3');
    } catch {}
  };

  // Reactive RBAC Security Guard: Ensure current active tab is strictly allowed for current user role
  useEffect(() => {
    if (currentUser?.role && !isTabAllowedForRole(activeTab, currentUser.role)) {
      console.warn(`[Security Guard] Tab '${activeTab}' is unauthorized for role '${currentUser.role}'. Resetting to 'dashboard'.`);
      setActiveTab('dashboard');
      try {
        sessionStorage.setItem('apes_active_tab_v3', 'dashboard');
        localStorage.removeItem('apes_active_tab_v3');
      } catch {}
    }
  }, [currentUser?.role, activeTab]);

  // Developer Testing Mode Event Listener and Expiration Guard
  useEffect(() => {
    const handleDevModeEvent = () => {
      setIsDevMode(isDevTestingModeActive());
    };
    window.addEventListener('apes_dev_mode_changed', handleDevModeEvent);
    return () => window.removeEventListener('apes_dev_mode_changed', handleDevModeEvent);
  }, []);

  useEffect(() => {
    if (!isDevMode) return;
    const interval = setInterval(() => {
      if (isDevSessionExpired()) {
        console.log('[Developer Testing Mode] Session expired. Automatically ending session.');
        handleLogout();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [isDevMode]);

  const handleLogout = async () => {
    endDevTestingSession();
    setIsDevMode(false);
    clearCurrentUserStore();
    sessionStorage.removeItem('apes_session_active_v3');
    sessionStorage.removeItem('apes_active_tab_v3');
    localStorage.removeItem('apes_session_active_v3');
    localStorage.removeItem('apes_active_tab_v3');
    setCurrentUser(SEED_USERS[0]);
    currentUserRef.current = SEED_USERS[0];
    setIsAuthenticated(false);
    isAuthenticatedRef.current = false;

    try {
      await logoutUser();
    } catch (e) {
      console.warn('[App] Logout cleanup note:', e);
    }
  };

  const checkedAccountStatusRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentUser || !isAuthenticated) return;
    const statusKey = `${currentUser.id}-${currentUser.isActive}-${currentUser.isApproved}-${currentUser.approvalStatus}`;
    if (checkedAccountStatusRef.current === statusKey) return;
    checkedAccountStatusRef.current = statusKey;

    if (!isDevTestingModeActive() && (currentUser.isActive !== true || currentUser.isApproved !== true || currentUser.approvalStatus === 'pending' || currentUser.approvalStatus === 'rejected')) {
      handleLogout();
    }
  }, [currentUser, isAuthenticated, handleLogout]);

  const handleRegisterNewUser = async (newUser: User) => {
    const updated = [newUser, ...users.filter(u => u.id !== newUser.id && u.email.toLowerCase() !== newUser.email.toLowerCase())];
    setUsers(updated);
    saveUsers(updated);
  };

  const handleApproveUser = async (approvedUser: User) => {
    const updated = users.map(u => u.id === approvedUser.id ? approvedUser : u);
    setUsers(updated);
    await handleSaveUsers(updated);
  };

  const handleRejectUser = async (userId: string, remarks: string) => {
    const updated = users.map(u => {
      if (u.id === userId) {
        const rejected: User = {
          ...u,
          isApproved: false,
          isActive: false,
          approvalStatus: 'rejected' as const,
          hrRejectionRemarks: remarks
        };
        return rejected;
      }
      return u;
    });
    setUsers(updated);
    await handleSaveUsers(updated);
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    if (!currentUser) return;
    const target = notifications.find(n => n.id === notifId);
    if (target) {
      await markNotificationAsRead(target, currentUser.id);
    }
    if (isSupabaseConfigured) {
      const sbNotifs = await fetchNotificationsFromSupabase(currentUser.id, currentUser.role);
      if (sbNotifs) {
        setNotifications(getRoleBasedNotifications(sbNotifs, currentUser));
      }
    }
  };

  const handleSaveUsers = async (updatedUsers: User[]) => {
    const prevUsers = users;
    setUsers(updatedUsers);
    saveUsers(updatedUsers);

    let supabaseErrors: string[] = [];
    if (isSupabaseConfigured) {
      for (const u of updatedUsers) {
        const prev = prevUsers.find(
          oldU => oldU.id === u.id || (oldU.employeeNumber && oldU.employeeNumber === u.employeeNumber)
        );
        const prevEmail = prev?.email;
        const hasChanged = !prev || 
          prev.email !== u.email || 
          prev.name !== u.name || 
          prev.role !== u.role || 
          prev.position !== u.position || 
          prev.departmentId !== u.departmentId || 
          prev.departmentName !== u.departmentName ||
          prev.isActive !== u.isActive || 
          prev.isApproved !== u.isApproved || 
          prev.approvalStatus !== u.approvalStatus ||
          prev.password !== u.password ||
          prev.requiresPasswordChange !== u.requiresPasswordChange ||
          prev.isDepartmentHead !== u.isDepartmentHead;

        if (hasChanged) {
          const result = await saveEmployeeToSupabaseDetailed(u, prevEmail);
          if (!result.success) {
            const err = (result.error || {}) as Record<string, any>;
            const errorMsg = err.message || err.code || 'Unknown error';
            supabaseErrors.push(`${u.email}: ${errorMsg}`);
            console.warn(`[App] Failed to sync user ${u.email} to Supabase:`, err);
          }
        }
      }
    }

    if (supabaseErrors.length > 0) {
      const errorMessage = `Failed to sync ${supabaseErrors.length} user(s) to cloud database: ${supabaseErrors.join('; ')}`;
      console.error('[App] Cloud sync errors:', errorMessage);
      throw new Error(errorMessage);
    }

    // Sync current logged-in user ONLY IF user is actively authenticated
    if (currentUser && isAuthenticated) {
      const matchMe = updatedUsers.find(u => u.id === currentUser.id || u.email.toLowerCase() === currentUser.email.toLowerCase());
      if (matchMe) {
        setCurrentUser(matchMe);
        setCurrentUserStore(matchMe);
      }
    }

    // Sync active evaluations to match updated employee departments, emails & names
    let evalsChanged = false;
    const syncedEvals = evaluations.map(ev => {
      const matchedUser = updatedUsers.find(u => 
        (ev.employeeId && (u.id === ev.employeeId || u.employeeNumber === ev.employeeId)) ||
        (ev.employeeEmail && u.email.toLowerCase() === ev.employeeEmail.toLowerCase())
      );
      if (matchedUser) {
        let evChanged = false;
        const updatedEv: Evaluation = { ...ev };
        if (matchedUser.email && ev.employeeEmail !== matchedUser.email) {
          updatedEv.employeeEmail = matchedUser.email;
          evChanged = true;
        }
        if (matchedUser.name && ev.employeeName !== matchedUser.name) {
          updatedEv.employeeName = matchedUser.name;
          evChanged = true;
        }
        if (matchedUser.departmentName && (ev.departmentName !== matchedUser.departmentName || ev.departmentId !== matchedUser.departmentId)) {
          updatedEv.departmentName = matchedUser.departmentName;
          updatedEv.departmentId = matchedUser.departmentId || ev.departmentId;
          evChanged = true;
        }
        if (evChanged) {
          evalsChanged = true;
          updatedEv.updatedAt = new Date().toISOString();
          return updatedEv;
        }
      }
      return ev;
    });

    if (evalsChanged) {
      setEvaluations(syncedEvals);
      saveEvaluations(syncedEvals);
    }

    // Also sync departments if any department head changed
    let deptsChanged = false;
    const syncedDepts = departments.map(d => {
      const matchedHead = updatedUsers.find(u => 
        (u.isDepartmentHead || u.role === 'dept_head') && 
        (u.departmentId === d.id || u.departmentName?.toLowerCase() === d.name?.toLowerCase() || d.headId === u.id || (d.headName && d.headName.toLowerCase() === u.name.toLowerCase()))
      );
      if (matchedHead && (d.headName !== matchedHead.name || d.headId !== matchedHead.id)) {
        deptsChanged = true;
        return {
          ...d,
          headId: matchedHead.id,
          headName: matchedHead.name
        };
      }
      return d;
    });

    if (deptsChanged) {
      setDepartments(syncedDepts);
      saveDepartments(syncedDepts);
      if (isSupabaseConfigured) {
        for (const d of syncedDepts) {
          saveDepartmentToSupabase(d);
        }
      }
    }

    triggerRealtimeBroadcast('data_changed', { type: 'employee' });
  };

  const handleUpdateCurrentUser = async (updatedUser: User): Promise<{ success: boolean; error?: any }> => {
    const prevEmail = currentUser?.email;
    setCurrentUser(updatedUser);
    setCurrentUserStore(updatedUser);

    const isTargetUser = (u: User) =>
      u.id === updatedUser.id ||
      (prevEmail && u.email.toLowerCase().trim() === prevEmail.toLowerCase().trim()) ||
      (updatedUser.employeeNumber && u.employeeNumber && u.employeeNumber.toLowerCase().trim() === updatedUser.employeeNumber.toLowerCase().trim()) ||
      u.email.toLowerCase().trim() === updatedUser.email.toLowerCase().trim();

    const updatedUsers = users.map(u => isTargetUser(u) ? updatedUser : u);
    setUsers(updatedUsers);
    saveUsers(updatedUsers);

    // Sync cached supervisor fields on all templates owned by this user so DB & UI stay consistent
    const nextSupId = updatedUser.immediateSuperiorId || updatedUser.immediateSupervisorId || undefined;
    const nextSupName = updatedUser.immediateSuperiorName || updatedUser.immediateSupervisorName || undefined;
    if (nextSupId || nextSupName) {
      const changedTemplates: EvaluationTemplate[] = [];
      const syncedTemplates = templates.map(t => {
        if (!checkIsTemplateOwner(updatedUser, t)) return t;
        if (t.immediateSupervisorId === nextSupId && t.immediateSupervisorName === nextSupName) return t;
        const nextT: EvaluationTemplate = {
          ...t,
          immediateSupervisorId: nextSupId,
          immediateSupervisorName: nextSupName,
        };
        changedTemplates.push(nextT);
        return nextT;
      });
      if (changedTemplates.length > 0) {
        setTemplates(syncedTemplates);
        saveTemplates(syncedTemplates);
        if (isSupabaseConfigured) {
          for (const ct of changedTemplates) {
            saveEvaluationTemplateToSupabase(ct).catch(() => {});
          }
        }
      }
    }

    if (isSupabaseConfigured) {
      const saveRes = await saveEmployeeToSupabaseDetailed(updatedUser, prevEmail);
      if (saveRes.success) {
        const freshUser =
          saveRes.verifiedUser ||
          (await findEmployeeInSupabase(updatedUser.id)) ||
          (updatedUser.employeeNumber ? await findEmployeeInSupabase(updatedUser.employeeNumber) : null) ||
          (await findEmployeeInSupabase(updatedUser.email));

        if (freshUser) {
          const mergedFreshUser: User = {
            ...freshUser,
            password: updatedUser.password || freshUser.password,
            requiresPasswordChange: updatedUser.requiresPasswordChange ?? freshUser.requiresPasswordChange,
            avatarUrl: updatedUser.avatarUrl || freshUser.avatarUrl,
          };
          setCurrentUser(mergedFreshUser);
          setCurrentUserStore(mergedFreshUser);
          setUsers(prev => {
            const list = prev.map(u => isTargetUser(u) ? mergedFreshUser : u);
            saveUsers(list);
            return list;
          });
        }
        if (updatedUser.avatarUrl) {
          lastAvatarUpdateRef.current = { url: updatedUser.avatarUrl, timestamp: Date.now() };
        }
        triggerRealtimeBroadcast('data_changed', { type: 'employee', email: updatedUser.email });
        return { success: true };
      } else {
        if (updatedUser.avatarUrl) {
          console.warn('[Avatar Source] Full save failed, attempting direct avatar fallback update...', saveRes.error);
          const cleanEmail = (updatedUser.email || '').trim().toLowerCase();
          try {
            const targetId = isValidUuid(updatedUser.id) ? updatedUser.id : ensureUuid(updatedUser.id);
            await supabase
              .from('employees')
              .update({ avatar_url: updatedUser.avatarUrl, updated_at: new Date().toISOString() })
              .or(`id.eq.${targetId},email.ilike.${cleanEmail}`);
            lastAvatarUpdateRef.current = { url: updatedUser.avatarUrl, timestamp: Date.now() };
          } catch (e) {
            console.warn('[Avatar Source] Direct avatar fallback update note:', e);
          }
        }
        triggerRealtimeBroadcast('data_changed', { type: 'employee', email: updatedUser.email });
        return { success: false, error: saveRes.error };
      }
    }
    return { success: true };
  };

  const handleSaveDepartments = async (updatedDepts: Department[]) => {
    setDepartments(updatedDepts);
    saveDepartments(updatedDepts);

    if (isSupabaseConfigured) {
      try {
        for (const d of updatedDepts) {
          await saveDepartmentToSupabase(d);
        }
      } catch (err) {
        console.warn('[App] Department sync to Supabase note:', err);
      }
    }
  };

  const handleSaveEvaluation = async (updatedEval: Evaluation) => {
    await saveSingleEvaluation(updatedEval, currentUser ? { name: currentUser.name, role: currentUser.role, id: currentUser.id } : undefined);
    const updatedList = evaluations.map((e) => e.id === updatedEval.id ? updatedEval : e);
    if (!updatedList.some((e) => e.id === updatedEval.id)) {
      updatedList.unshift(updatedEval);
    }
    setEvaluations(updatedList);
    if (isSupabaseConfigured && currentUser) {
      fetchNotificationsFromSupabase(currentUser.id, currentUser.role).then(fresh => {
        if (fresh) setNotifications(getRoleBasedNotifications(fresh, currentUser));
      });
    }
  };

  const handleSaveTemplate = async (updatedTemplate: EvaluationTemplate) => {
    const existingIndex = templates.findIndex((t) => t.id === updatedTemplate.id);
    let newTemplates = [...templates];
    if (existingIndex >= 0) {
      newTemplates[existingIndex] = updatedTemplate;
    } else {
      newTemplates.unshift(updatedTemplate);
    }
    setTemplates(newTemplates);
    saveTemplates(newTemplates);

    // Synchronize changes to any matching draft evaluation in local state
    setEvaluations(prevEvals => {
      let changed = false;
      const updatedEvals = prevEvals.map(ev => {
        const isMatch = (ev.templateId === updatedTemplate.id ||
          (Boolean(updatedTemplate.createdForEmployeeId) && ev.employeeId === updatedTemplate.createdForEmployeeId)) &&
          (!ev.status || ev.status === 'draft' || (ev.status as string) === 'not_started');

        if (!isMatch) return ev;

        changed = true;
        const newKpiRatings = (updatedTemplate.kraCategories || []).flatMap(kra =>
          (kra.kpis || []).map(kpi => {
            const existing = (ev.kpiRatings || []).find(e => e.kpiId === kpi.id || (e.name === kpi.name && e.kraName === kra.name));
            return {
              kpiId: kpi.id,
              kraId: kra.id,
              kraName: kra.name,
              name: kpi.name,
              weightPercent: Number(kpi.weightPercent || 0),
              selfRating: existing?.selfRating || 0,
              supervisorRating: existing?.supervisorRating || 0,
              presidentRating: existing?.presidentRating || 0,
              podRating: existing?.podRating || 0,
              weightedScore: existing?.weightedScore || 0,
              comments: existing?.comments || '',
              standards: Array.isArray(kpi.standards) && kpi.standards.length > 0 ? kpi.standards : [
                { rating: 4, label: '4 - Exceeds', description: 'Exceeds target performance' },
                { rating: 3, label: '3 - Meets', description: 'Meets expected target' },
                { rating: 2, label: '2 - Barely Meets', description: 'Barely meets minimum target' },
                { rating: 1, label: '1 - Did Not Meet', description: 'Did not meet target performance' },
              ],
              evidenceRequired: Boolean(kpi.evidenceRequired),
              ratingHistory: existing?.ratingHistory || [],
            };
          })
        );

        return {
          ...ev,
          templateId: updatedTemplate.id,
          templateTitle: updatedTemplate.title,
          kpiRatings: newKpiRatings,
        };
      });

      if (changed) {
        saveEvaluations(updatedEvals);
        return updatedEvals;
      }
      return prevEvals;
    });

    if (isSupabaseConfigured) {
      try {
        const success = await saveEvaluationTemplateToSupabase(updatedTemplate);
        if (success) {
          triggerRealtimeBroadcast('data_changed', { type: 'template', templateId: updatedTemplate.id });
          const freshTemplates = await fetchEvaluationTemplatesFromSupabase();
          if (freshTemplates && freshTemplates.length > 0) {
            const mergedTemplates = mergeEvaluationTemplates(freshTemplates, newTemplates);
            setTemplates(mergedTemplates);
            saveTemplates(mergedTemplates);
          }
        } else {
          console.warn('[App] Template saved locally but cloud sync failed.');
        }
      } catch (err) {
        console.warn('[App] Template saved locally but cloud sync encountered an error:', err);
      }
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    const updated = templates.filter((t) => t.id !== templateId);
    setTemplates(updated);
    saveTemplates(updated);

    if (isSupabaseConfigured) {
      const deleted = await deleteEvaluationTemplateFromSupabase(templateId);
      if (deleted) {
        triggerRealtimeBroadcast('data_changed', { type: 'template_deleted', templateId });
      }
    }
  };

  const handleResetAllData = () => {
    if (window.confirm('Reset all evaluation records, employees, departments, and roles to initial seed state?')) {
      resetToDefaultSeedData();
      setUsers(getStoredUsers());
      setCurrentUser(SEED_USERS[0]);
      setCurrentUserStore(SEED_USERS[0]);
      setDepartments(getStoredDepartments());
      setTemplates(getStoredTemplates());
      setCycles(getStoredCycles());
      setEvaluations(getStoredEvaluations());
      setActiveTab('dashboard');
      setViewMode('normal');
    }
  };

  const currentEvaluation = useMemo(() => {
    if (selectedEvalId) {
      const found = evaluations.find((e) => e.id === selectedEvalId);
      if (found) {
        const isOwner = (found.employeeId && (found.employeeId === currentUser.id || found.employeeId === currentUser.employeeNumber)) ||
                        (found.employeeEmail && found.employeeEmail.toLowerCase() === currentUser.email.toLowerCase()) ||
                        (found.employeeName && found.employeeName.toLowerCase() === currentUser.name.toLowerCase());
        const isPrivileged = currentUser.role === 'system_admin' || currentUser.role === 'hr_admin' || currentUser.role === 'pod' || currentUser.role === 'dept_head' || currentUser.role === 'supervisor' || currentUser.role === 'president';

        if (isOwner || isPrivileged) {
          return found;
        }
      }
    }

    const activeEval = getUserActiveEvaluation(currentUser, evaluations);
    if (activeEval) return activeEval;

    const latestEval = getUserLatestEvaluation(currentUser, evaluations);
    if (latestEval) return latestEval;

    const userNormNum = currentUser.employeeNumber ? currentUser.employeeNumber.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    const userNormName = currentUser.name ? currentUser.name.trim().toLowerCase() : '';

    const employeeTemplate = templates.find(t => 
      checkIsTemplateOwner(currentUser, t) && (t.status === 'approved' || t.status === 'pod_approved' || t.status === 'deployed')
    ) || templates.find(t => 
      checkIsTemplateOwner(currentUser, t) && (t.status === 'submitted_to_is' || t.status === 'is_review' || t.status === 'submitted_to_pod' || t.status === 'is_approved')
    ) || templates.find(t => 
      checkIsTemplateOwner(currentUser, t)
    );
    const deptTemplate = templates.find(t => 
      t.status !== 'draft' && (
        (t.departmentId && currentUser.departmentId && t.departmentId === currentUser.departmentId) ||
        (t.departmentName && currentUser.departmentName && t.departmentName.trim().toLowerCase() === currentUser.departmentName.trim().toLowerCase())
      )
    );

    const fallbackTemplate = employeeTemplate || deptTemplate || templates.find(t => t.id === 'template_sales') || MASTER_SALES_EVALUATION_TEMPLATE;
    const currentYear = new Date().getFullYear();
    return createDraftEvaluationInMemory(currentUser, fallbackTemplate, `${currentYear} Annual Performance Evaluation`);
  }, [evaluations, selectedEvalId, currentUser, templates]);

  const printableEvaluation = useMemo(() => {
    if (selectedEvalId) {
      const foundEval = evaluations.find(e => e.id === selectedEvalId);
      if (foundEval) return foundEval;

      const foundArchive = scorecardArchives.find(a => a.id === selectedEvalId || a.evaluationId === selectedEvalId);
      if (foundArchive) {
        const reconstructed: Evaluation = {
          id: foundArchive.evaluationId || foundArchive.id,
          cycleId: foundArchive.cycleId || '',
          templateId: foundArchive.templateId || '',
          workflowType: (foundArchive.workflowType as any) || 'WORKFLOW_REGULAR',
          employeeId: foundArchive.employeeId,
          userId: foundArchive.employeeId,
          employeeName: foundArchive.employeeName,
          employeeEmail: foundArchive.employeeEmail || '',
          departmentName: foundArchive.departmentName || '',
          position: foundArchive.position || '',
          appraisalPeriod: foundArchive.appraisalPeriod,
          appraisalDate: foundArchive.archivedAt ? new Date(foundArchive.archivedAt).toLocaleDateString() : new Date().toLocaleDateString(),
          status: 'archived',
          eligibilityScore: foundArchive.eligibilityScore || 0,
          coreValuesScore: foundArchive.coreValuesScore || 0,
          totalEligibilityWeightedRating: foundArchive.eligibilityScore || 0,
          totalCoreValuesWeightedRating: foundArchive.coreValuesScore || 0,
          finalRating: foundArchive.finalRating || 0,
          ratingClassification: foundArchive.ratingClassification || '',
          kpiRatings: foundArchive.kpiRatingsData || [],
          coreValueRatings: foundArchive.coreValueRatingsData || [],
          developmentPlan: (foundArchive.developmentPlanData as DevelopmentPlan) || { strengths: '', areasForImprovement: '', learningNeeds: [] },
          personnelAction: (foundArchive.personnelActionData as PersonnelAction) || { actionType: 'no_action' },
          signatures: foundArchive.signaturesData || {},
          evidenceFiles: foundArchive.evidenceFilesData || [],
          stepHistory: foundArchive.stepHistoryData || [],
          auditTrail: foundArchive.auditTrailData || [],
          appraiseeSummaryComment: foundArchive.appraiseeSummaryComment || '',
          supervisorSummaryComment: foundArchive.supervisorSummaryComment || '',
          presidentSummaryComment: foundArchive.presidentSummaryComment || '',
          podValidationComment: foundArchive.podValidationComment || '',
          createdAt: foundArchive.createdAt || foundArchive.archivedAt || new Date().toISOString(),
          updatedAt: foundArchive.archivedAt || new Date().toISOString(),
        };
        return reconstructed;
      }
    }
    return currentEvaluation;
  }, [selectedEvalId, evaluations, scorecardArchives, currentEvaluation]);

  const renderRoleDashboard = () => {
    // Position-Based Access Control (PBAC) Dashboard Router
    switch (currentUser.role) {
      case 'employee':
        return (
          <EmployeeDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            templates={templates}
            onOpenEvaluation={handleOpenEvaluation}
          />
        );
      case 'supervisor':
        return (
          <SupervisorDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            allUsers={users}
            templates={templates}
            onOpenEvaluation={handleOpenEvaluation}
            onOpenTemplateBuilder={() => setActiveTab('template_builder')}
          />
        );
      case 'dept_head':
        return (
          <DeptHeadDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            allUsers={users}
            templates={templates}
            onOpenEvaluation={handleOpenEvaluation}
            onOpenTemplateBuilder={() => setActiveTab('template_builder')}
          />
        );
      case 'president':
        return (
          <PresidentDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            allUsers={users}
            templates={templates}
            onOpenEvaluation={handleOpenEvaluation}
            onOpenTemplateBuilder={() => setActiveTab('template_builder')}
          />
        );
      case 'pod':
        return (
          <PODDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            departments={departments}
            templates={templates}
            allUsers={users}
            onOpenEvaluation={handleOpenEvaluation}
            onOpenReports={() => handleSelectTab('reports')}
            onOpenWorkflowMonitoring={() => handleSelectTab('workflow_monitoring')}
            onOpenDeployment={() => handleSelectTab('evaluation_deployment')}
            onOpenTemplateBuilder={() => handleSelectTab('template_builder')}
          />
        );
      case 'hr_admin':
        return (
          <HRDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            cycles={cycles}
            departments={departments}
            users={users}
            onOpenEvaluation={handleOpenEvaluation}
            onOpenTemplateBuilder={() => handleSelectTab('template_builder')}
            onOpenReports={() => handleSelectTab('reports')}
            onSelectTab={handleSelectTab}
          />
        );
      case 'system_admin':
        return (
          <AdminDashboard
            currentUser={currentUser}
            users={users}
            departments={departments}
            auditLogs={auditLogs}
            onOpenAdminPanel={() => handleSelectTab('admin_panel')}
            onOpenWorkflowMonitoring={() => handleSelectTab('workflow_monitoring')}
            onSelectTab={handleSelectTab}
          />
        );
      default:
        return (
          <EmployeeDashboard
            currentUser={currentUser}
            evaluations={evaluations}
            templates={templates}
            onOpenEvaluation={handleOpenEvaluation}
          />
        );
    }
  };

  const renderMainContent = () => {
    if (viewMode === 'printable') {
      const targetForPrint = printableEvaluation || currentEvaluation;
      if (targetForPrint) {
        const printTemplate = templates.find(t => t.id === targetForPrint.templateId);
        return (
          <PrintableScorecard
            evaluation={targetForPrint}
            formulaConfig={printTemplate?.formulaConfig}
            onBack={() => setViewMode('normal')}
          />
        );
      }
    }

    // Strict Security RBAC Guard: If requested tab is not permitted for the user's role, fallback to their dashboard
    if (!isTabAllowedForRole(activeTab, currentUser?.role)) {
      return renderRoleDashboard();
    }

    if (activeTab === 'evaluations') {
      return (
        <EvaluationForm
          evaluation={currentEvaluation}
          currentUser={currentUser}
          allUsers={users}
          templates={templates}
          onSave={handleSaveEvaluation}
          onViewPrintable={() => setViewMode('printable')}
          onBack={() => {
            setSelectedEvalId('');
            setActiveTab('dashboard');
          }}
          onOpenMessenger={() => {
            setShowMessengerModal(true);
          }}
        />
      );
    }

    if (activeTab === 'employee_mgmt') {
      return (
        <EmployeeManagement
          users={users}
          departments={departments}
          onSaveUsers={handleSaveUsers}
        />
      );
    }

    if (activeTab === 'dept_mgmt') {
      return (
        <DepartmentManagement
          departments={departments}
          users={users}
          templates={templates}
          onSaveDepartments={handleSaveDepartments}
          onSaveUsers={handleSaveUsers}
          currentUser={currentUser}
        />
      );
    }

    if (activeTab === 'org_hierarchy') {
      return (
        <OrgHierarchyViewer
          users={users}
          departments={departments}
        />
      );
    }

    if (activeTab === 'template_builder' || activeTab === 'my_template') {
      return (
        <TemplateBuilder
          currentUser={currentUser}
          users={users}
          mode={activeTab === 'my_template' ? 'employee' : 'all'}
          templates={templates}
          departments={departments}
          evaluations={evaluations}
          onSaveTemplate={handleSaveTemplate}
          onDeleteTemplate={handleDeleteTemplate}
        />
      );
    }

    // Change 2 — Calibration Request (Employee view)
    if (activeTab === 'calibration_request') {
      return (
        <CalibrationRequestForm
          currentUser={currentUser}
          evaluations={evaluations}
        />
      );
    }

    // Change 2 — Calibration Requests (Dept Head review)
    if (activeTab === 'calibration_requests') {
      return (
        <CalibrationRequestsManager
          currentUser={currentUser}
          evaluations={evaluations}
          onUpdateEvaluation={(updated: Evaluation) => {
            setEvaluations(prev => prev.map(e => e.id === updated.id ? updated : e));
          }}
        />
      );
    }

    // Change 2 — Calibration POD Review (POD / HR Admin)
    if (activeTab === 'calibration_pod_review') {
      return (
        <CalibrationRequestsManager
          currentUser={currentUser}
          evaluations={evaluations}
          onUpdateEvaluation={(updated: Evaluation) => {
            setEvaluations(prev => prev.map(e => e.id === updated.id ? updated : e));
          }}
        />
      );
    }

    if (activeTab === 'reports') {
      return (
        <ReportsCenter
          evaluations={evaluations}
          departments={departments}
          templates={templates}
        />
      );
    }

    if (activeTab === 'my_profile') {
      return (
        <MyProfile
          currentUser={currentUser}
          users={users}
          onUpdateUser={handleUpdateCurrentUser}
        />
      );
    }

    if (activeTab === 'admin_panel') {
      return (
        <SystemAdminPanel
          users={users}
          departments={departments}
          cycles={cycles}
          auditLogs={auditLogs}
          onSaveUsers={handleSaveUsers}
          onSaveDepartments={handleSaveDepartments}
          onSelectTab={handleSelectTab}
        />
      );
    }

    if (activeTab === 'workflow_monitoring') {
      return (
        <WorkflowMonitoring
          currentUser={currentUser}
          users={users}
          evaluations={evaluations}
          departments={departments}
          templates={templates}
          onOpenEvaluation={handleOpenEvaluation}
          onRefreshEvaluations={() => {
            setEvaluations(getStoredEvaluations());
          }}
        />
      );
    }

    if (activeTab === 'evaluation_deployment') {
      return (
        <EvaluationDeploymentManager
          currentUser={currentUser}
          users={users}
          departments={departments}
          templates={templates}
          onSaveTemplate={handleSaveTemplate}
          onRefreshData={() => {
            setEvaluations(getStoredEvaluations());
            setDeployments(getStoredDeployments());
            setTemplates(getStoredTemplates());
          }}
        />
      );
    }

    if (activeTab === 'my_history') {
      return (
        <EvaluationHistoryView
          currentUser={currentUser}
          historyRecords={evaluationHistory}
          scorecardArchives={scorecardArchives}
          onOpenEvaluation={(id) => {
            setSelectedEvalId(id);
            setActiveTab('evaluations');
            setViewMode('normal');
          }}
          onViewPrintable={(id) => {
            setSelectedEvalId(id);
            setActiveTab('evaluations');
            setViewMode('printable');
          }}
          onViewArchive={(archiveId) => {
            // Open archive viewer - navigate to printable view of the archived evaluation
            setSelectedEvalId(archiveId);
            setActiveTab('evaluations');
            setViewMode('printable');
          }}
        />
      );
    }

    return renderRoleDashboard();
  };

  if (isSessionLoading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center space-y-4">
          <div className="p-3 bg-white/10 rounded-2xl border border-white/20 shadow-xl backdrop-blur-sm">
            <img src="/hdi-logo.png" alt="HDI APES" className="h-10 w-auto object-contain animate-pulse" />
          </div>
          <div className="flex items-center space-x-2 text-sm font-bold text-slate-300">
            <div className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            <span>Restoring Session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (viewMode === 'printable') {
    const targetForPrint = printableEvaluation || currentEvaluation;
    return (
      <div id="apes-print-shell" className="min-h-screen bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-4 sm:p-6 font-sans">
        <PrintableScorecard
          evaluation={targetForPrint}
          onBack={() => setViewMode('normal')}
        />
      </div>
    );
  }

  return (
    <div id="app-container" className="relative h-screen overflow-hidden bg-gradient-to-br from-[#FFF8F2] via-[#FFF4EA] via-60% to-[#F8FAFC] dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      {/* Soft Translucent Top-Right Ambient Glow */}
      <div className="no-print fixed top-0 right-0 w-[600px] h-[600px] bg-gradient-to-bl from-[#F28C28]/12 via-amber-200/5 to-transparent rounded-full blur-3xl pointer-events-none -mr-32 -mt-32 z-0" />
      {/* Subtle Dotted Pattern Overlay */}
      <div className="no-print fixed top-12 right-16 w-80 h-80 bg-[radial-gradient(#F28C28_1px,transparent_1px)] [background-size:18px_18px] opacity-10 pointer-events-none hidden lg:block z-0" />
      
      {/* Login & Create Account Modal Gating */}
      <LoginModal
        isOpen={!isAuthenticated}
        onLoginSuccess={handleLoginSuccess}
        allUsers={users}
        departments={departments}
        onRegisterNewUser={handleRegisterNewUser}
      />

      <div className="flex flex-1 flex-col overflow-hidden min-h-0">
        <div className="no-print">
          <Navbar
            currentUser={currentUser}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode(!darkMode)}
            onResetData={handleResetAllData}
            notifications={notifications}
            onMarkNotificationRead={handleMarkNotificationRead}
            onSelectEvaluation={(id) => {
              setSelectedEvalId(id);
              setActiveTab('evaluations');
              setViewMode('normal');
            }}
            onSelectTab={handleSelectTab}
            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
            isSidebarOpen={isSidebarOpen}
            onOpenAnnouncementModal={() => setShowAnnouncementModal(true)}
            onOpenMessenger={() => setShowMessengerModal(true)}
            unreadMessagesCount={unreadDirectMessagesCount}
          />
        </div>

        <div className="flex flex-1 overflow-hidden min-h-0">
          <Sidebar
            currentRole={currentUser.role}
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            pendingCount={notifications.filter(n => !n.read).length}
            pendingTemplateCount={pendingTemplateCount}
            pendingAccountCount={pendingAccountCount}
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          />

          <main className={`flex-1 min-w-0 ${activeTab === 'dashboard' ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'}`}>
            <div className={`max-w-6xl mx-auto px-3 sm:px-6 py-4 ${activeTab === 'dashboard' ? 'lg:h-full lg:py-4 pb-20 lg:pb-4 flex flex-col' : 'sm:py-6 pb-24 lg:pb-6'}`}>
              {renderMainContent()}
            </div>
          </main>
        </div>

        {/* Mobile Sticky Bottom Navigation Bar */}
        <MobileBottomNav
          currentRole={currentUser.role}
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          pendingCount={notifications.filter(n => !n.read).length}
          pendingTemplateCount={pendingTemplateCount}
          pendingAccountCount={pendingAccountCount}
          onOpenMenu={() => setIsSidebarOpen(true)}
        />
      </div>

      {/* Organization Announcement Modal */}
      <div className="no-print">
        <AnnouncementModal
          isOpen={showAnnouncementModal}
          onClose={() => setShowAnnouncementModal(false)}
          senderName={currentUser.name}
          onAnnouncementCreated={async () => {
            if (currentUser && isSupabaseConfigured) {
              const fresh = await fetchNotificationsFromSupabase(currentUser.id, currentUser.role);
              if (fresh) setNotifications(getRoleBasedNotifications(fresh, currentUser));
            }
          }}
        />

        {/* Messenger & Direct Concerns Modal */}
        <MessengerModal
          isOpen={showMessengerModal}
          onClose={() => {
            setShowMessengerModal(false);
            setDirectMessages(getStoredDirectMessages());
          }}
          currentUser={currentUser}
          allUsers={users}
          onMessagesUpdated={() => {
            setDirectMessages(getStoredDirectMessages());
          }}
        />

        {/* Forced Password Change Modal for Default Admin / Flagged Accounts */}
        {isAuthenticated && !isDevMode && currentUser.requiresPasswordChange && (
          <ChangePasswordModal
            isOpen={true}
            user={currentUser}
            isForced={true}
            onPasswordChanged={handleUpdateCurrentUser}
          />
        )}

        {/* Password Recovery Modal (from email reset link) */}
        {showRecoveryModal && recoverySessionUser && (
          <ChangePasswordModal
            isOpen={true}
            user={recoverySessionUser}
            isRecovery={true}
            onPasswordChanged={async (updatedUser) => {
              setShowRecoveryModal(false);
              setRecoverySessionUser(null);
              try {
                window.history.replaceState(null, '', window.location.pathname);
              } catch {}
              await handleUpdateCurrentUser(updatedUser);
            }}
            onClose={() => {
              setShowRecoveryModal(false);
              setRecoverySessionUser(null);
              try {
                window.history.replaceState(null, '', window.location.pathname);
              } catch {}
            }}
          />
        )}

        {/* Recovery Link Error / Expired Modal */}
        {recoveryErrorMsg && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    Reset Link Invalid or Expired
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Authentication error
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                {recoveryErrorMsg}. Please return to the login screen and request a fresh password reset link.
              </p>
              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setRecoveryErrorMsg(null)}
                  className="px-4 py-2 text-xs font-bold bg-[#E96B1A] text-white rounded-xl shadow-md hover:bg-[#d55f15] transition-colors"
                >
                  OK, Return to Login
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inactive Account Modal */}
        {inactiveAccountModal.open && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">Account On Hold</h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{inactiveAccountModal.message}</p>
              <div className="flex justify-end">
                <button
                  onClick={handleInactiveAccountOk}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-md transition-colors"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Campaign Closed / Overdue Modal */}
        {campaignBlockedModal.isOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-amber-200 dark:border-amber-800 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {campaignBlockedModal.reason === 'overdue' ? 'Campaign Deadline Expired' : 'Campaign Closed by POD'}
                  </h3>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                    Access Restricted
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {campaignBlockedModal.message}
              </p>
              {campaignBlockedModal.deadline && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Campaign Deadline: <strong>{campaignBlockedModal.deadline}</strong></span>
                </div>
              )}
              {campaignBlockedModal.requestSent ? (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Access request sent! POD has been notified to review this campaign.</span>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs text-slate-500 dark:text-slate-400">
                  To access or edit this evaluation template, please coordinate with the People Operations Department (POD) to reactivate the campaign.
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCampaignBlockedModal(prev => ({ ...prev, isOpen: false }));
                    setShowMessengerModal(true);
                  }}
                  className="text-xs font-bold text-[#E96B1A] hover:underline inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Message POD</span>
                </button>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  {!campaignBlockedModal.requestSent && (
                    <button
                      type="button"
                      disabled={campaignBlockedModal.isSending}
                      onClick={handleRequestCampaignAccessFromModal}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      <span>{campaignBlockedModal.isSending ? 'Sending...' : 'Request Access'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => setCampaignBlockedModal(prev => ({ ...prev, isOpen: false }))}
                    className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
