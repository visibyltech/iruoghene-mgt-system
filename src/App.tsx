import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  Users,
  BookOpen,
  Award,
  FileCheck2,
  Wallet,
  MessageSquare,
  Globe,
  Shield,
  History,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Library,
  Bus,
  Package,
  HeartHandshake,
  Briefcase,
} from 'lucide-react';
import { where } from 'firebase/firestore';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginScreen } from './components/LoginScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { OverviewDashboard } from './components/OverviewDashboard';
import { SchoolSetupView } from './components/SchoolSetupView';
import { ClassDetailPage } from './components/ClassDetailPage';
import { StaffRBACView } from './components/StaffRBACView';
import { AuditLogsView } from './components/AuditLogsView';
import { TeacherClassPortal } from './components/TeacherClassPortal';
import { StudentManagementView } from './components/StudentManagementView';
import { ExaminationsView } from './components/ExaminationsView';
import { FinancePaystackView } from './components/FinancePaystackView';
import { AdmissionsView } from './components/AdmissionsView';
import { SmsNotificationsView } from './components/SmsNotificationsView';
import { WebsiteSyncView } from './components/WebsiteSyncView';
import { DepartmentPortalsView } from './components/DepartmentPortalsView';
import { StaffAcademicFinanceView } from './components/StaffAcademicFinanceView';
import { StaffMessagesView } from './components/StaffMessagesView';
import {
  fetchCollection,
  fetchOrderedCollection,
  initializeSchoolBaseline,
  INITIAL_CLASSES,
} from './services/smisData';
import {
  SCHOOL_LOGO_URL,
  SCHOOL_MOTTO,
  SCHOOL_NAME,
  type AdmissionApplication,
  type AnnouncementItem,
  type Assessment,
  type AttendanceRecord,
  type AuditLogItem,
  type CalendarEvent,
  type Department,
  type DisciplineRecord,
  type ExpenseRecord,
  type FeeStructure,
  type FinancialTransaction,
  type HomeworkItem,
  type InventoryAsset,
  type LibraryBook,
  type ParentPortalAccount,
  type PayrollRecord,
  type PortalRoute,
  type SchoolClass,
  type SchoolSettings,
  type SmsLogRecord,
  type StaffAttendanceRecord,
  type StaffInvite,
  type TeacherSignupRequest,
  type StaffProfile,
  type Student,
  type TimetableSlot,
  type TransportRoute,
} from './types/smis';

interface NavItem {
  id: PortalRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}

const VALID_ROUTES: PortalRoute[] = [
  'overview',
  'teachers',
  'staff_reports',
  'messages',
  'students',
  'examinations',
  'admissions',
  'finance',
  'sms',
  'website_sync',
  'secretariat',
  'academic',
  'hr_payroll',
  'welfare',
  'library',
  'transport',
  'inventory',
  'staff_rbac',
  'audit_logs',
  'class_detail',
  'school_setup',
];

function getRouteFromHash(): PortalRoute {
  const raw = window.location.hash.replace(/^#\/?/, '') as PortalRoute;
  return VALID_ROUTES.includes(raw) ? raw : 'overview';
}

const SMISWorkspace: React.FC = () => {
  const {
    user,
    authReady,
    staffProfile,
    isSuperAdmin,
    accessDeniedEmail,
    authError,
    signInWithEmail,
    logout,
    logAudit,
  } = useAuth();

  const [route, setRoute] = useState<PortalRoute>(getRouteFromHash);
  const [selectedClassId, setSelectedClassId] = useState<string>(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('classId') || '');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [initializing, setInitializing] = useState(false);

  // School state collections
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [teacherRequests, setTeacherRequests] = useState<TeacherSignupRequest[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [admissions, setAdmissions] = useState<AdmissionApplication[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsLogRecord[]>([]);
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendanceRecord[]>([]);
  const [payroll, setPayroll] = useState<PayrollRecord[]>([]);
  const [timetables, setTimetables] = useState<TimetableSlot[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [discipline, setDiscipline] = useState<DisciplineRecord[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [transportRoutes, setTransportRoutes] = useState<TransportRoute[]>([]);
  const [inventoryAssets, setInventoryAssets] = useState<InventoryAsset[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [parents, setParents] = useState<ParentPortalAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // Browser Back / Forward History Sync
  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState({ route: 'overview' }, '', '#/overview');
    }
    const handlePop = () => {
      setRoute(getRouteFromHash());
      setSelectedClassId(new URLSearchParams(window.location.hash.split('?')[1] || '').get('classId') || '');
    };
    window.addEventListener('popstate', handlePop);
    window.addEventListener('hashchange', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
      window.removeEventListener('hashchange', handlePop);
    };
  }, []);

  const navigate = (next: PortalRoute) => {
    setRoute(next);
    setSidebarOpen(false);
    if (window.location.hash !== `#/${next}`) {
      window.history.pushState({ route: next }, '', `#/${next}`);
    }
  };

  // Dashboard panels load independently so one collection permission failure
  // cannot blank every other panel (notably the class cards).
  const safeFetchCollection = async <T,>(
    collectionName: string,
    maxRows = 100,
    constraints: ReturnType<typeof where>[] = []
  ): Promise<T[]> => {
    try {
      return await fetchCollection<T>(collectionName, maxRows, constraints);
    } catch (error) {
      console.error(`Dashboard collection load failed: ${collectionName}`, error);
      return [];
    }
  };

  const safeFetchOrderedCollection = async <T,>(collectionName: string, orderField: string, direction: 'asc' | 'desc' = 'desc', maxRows = 100): Promise<T[]> => {
    try { return await fetchOrderedCollection<T>(collectionName, orderField, direction, maxRows); }
    catch (error) { console.error(`Dashboard ordered collection load failed: ${collectionName}`, error); return []; }
  };

  const loadWorkspaceData = useCallback(async () => {
    if (!authReady || !user || !staffProfile) return;
    setLoadingData(true);
    try {
      const role = staffProfile.role;
      const isLeader = isSuperAdmin || role === 'admin';
      const isTeacher = role === 'teacher' && !isLeader;
      const teacherClassIds = isTeacher ? (staffProfile.assignedClasses || []) : [];
      // Fetch all assigned classrooms in chunks so students in later classes don't disappear.
      const fetchTeacherScoped = async <T,>(collectionName: string, maxRows: number): Promise<T[]> => {
        if (!isTeacher) return safeFetchCollection<T>(collectionName, maxRows);
        if (teacherClassIds.length === 0) return [];
        const chunks: string[][] = [];
        for (let i = 0; i < teacherClassIds.length; i += 10) chunks.push(teacherClassIds.slice(i, i + 10));
        const results = await Promise.all(chunks.map((ids) =>
          safeFetchCollection<T>(collectionName, maxRows, [where('classId', 'in', ids)])
        ));
        const unique = new Map<string, T>();
        results.flat().forEach((row) => {
          const id = (row as { id?: string }).id;
          if (id) unique.set(id, row);
        });
        return Array.from(unique.values()).slice(0, maxRows);
      };

      const [
        settingsRows,
        deptRows,
        classRows,
        feeRows,
        calendarRows,
        announcementRows,
        timetableRows,
        libraryRows,
        transportRows,
        inventoryRows,
        smsRows,
      ] = await Promise.all([
        safeFetchCollection<SchoolSettings>('school_settings', 5),
        safeFetchCollection<Department>('departments', 30),
        safeFetchCollection<SchoolClass>('classes', 50),
        safeFetchCollection<FeeStructure>('fee_structures', 50),
        safeFetchCollection<CalendarEvent>('calendar_events', 60),
        safeFetchCollection<AnnouncementItem>('announcements', 50),
        safeFetchCollection<TimetableSlot>('timetables', 100),
        safeFetchCollection<LibraryBook>('library_books', 80),
        safeFetchCollection<TransportRoute>('transport_routes', 40),
        safeFetchCollection<InventoryAsset>('inventory_assets', 80),
        safeFetchCollection<SmsLogRecord>('sms_logs', 100),
      ]);

      setSettings(settingsRows[0] || null);
      setDepartments(deptRows);
      setClasses(classRows);
      setFeeStructures(feeRows);
      setCalendarEvents(calendarRows);
      setAnnouncements(announcementRows);
      setTimetables(timetableRows);
      setLibraryBooks(libraryRows);
      setTransportRoutes(transportRows);
      setInventoryAssets(inventoryRows);
      setSmsLogs(smsRows);

      // Class-scoped or leadership academic records
      if (!isTeacher || staffProfile.assignedClasses.length > 0) {
        const [stuRows, attRows, assRows, hwRows, discRows] = await Promise.all([
          fetchTeacherScoped<Student>('students', 200),
          fetchTeacherScoped<AttendanceRecord>('attendance', 200),
          fetchTeacherScoped<Assessment>('assessments', 200),
          fetchTeacherScoped<HomeworkItem>('homework', 100),
          fetchTeacherScoped<DisciplineRecord>('discipline_records', 100),
        ]);
        setStudents(stuRows);
        setAttendance(attRows);
        setAssessments(assRows);
        setHomework(hwRows);
        setDiscipline(discRows);
      }

      if (isLeader || role === 'hr_officer' || role === 'bursar') {
        const [stRows, saRows, prRows] = await Promise.all([
          safeFetchCollection<StaffProfile>('staff', 100),
          safeFetchCollection<StaffAttendanceRecord>('staff_attendance', 100),
          safeFetchCollection<PayrollRecord>('payroll', 100),
        ]);
        setStaffList(stRows);
        setStaffAttendance(saRows);
        setPayroll(prRows);
      } else {
        setStaffList([staffProfile]);
      }

      if (isLeader || role === 'hr_officer') {
        setStaffInvites(await safeFetchCollection<StaffInvite>('staff_invites', 100));
      }
      if (isSuperAdmin) {
        setTeacherRequests(await safeFetchCollection<TeacherSignupRequest>('staff_requests', 100));
      }

      if (isLeader || role === 'bursar') {
        const [txRows, expRows] = await Promise.all([
          safeFetchCollection<FinancialTransaction>('transactions', 150),
          safeFetchCollection<ExpenseRecord>('expenses', 100),
        ]);
        setTransactions(txRows);
        setExpenses(expRows);
      }

      if (isLeader || role === 'admissions_officer') {
        const [admRows, parRows] = await Promise.all([
          safeFetchCollection<AdmissionApplication>('admissions', 120),
          safeFetchCollection<ParentPortalAccount>('parent_portal_accounts', 120),
        ]);
        setAdmissions(admRows);
        setParents(parRows);
      }

      if (isSuperAdmin) {
        setAuditLogs(await safeFetchOrderedCollection<AuditLogItem>('audit_logs', 'timestamp', 'desc', 100));
      }
    } finally {
      setLoadingData(false);
    }
  }, [authReady, isSuperAdmin, staffProfile, user]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Teachers must never enter the institution-wide executive dashboard.
  useEffect(() => {
    if (staffProfile?.role === 'teacher' && route === 'overview') {
      setRoute('teachers');
      window.history.replaceState({ route: 'teachers' }, '', '#/teachers');
    }
  }, [staffProfile?.role, route]);

  const handleInitializeBaseline = async () => {
    if (initializing) return;
    setInitializing(true);
    try {
      // Baseline writes are the setup operation. Do not report them as failed
      // merely because a later dashboard LIST/refresh is denied by Firestore.
      await initializeSchoolBaseline();
      window.alert('School setup writes completed. Departments, classes, and fee structures were submitted. The dashboard will now refresh; if refresh fails, setup itself was not rolled back.');
      try {
        await loadWorkspaceData();
      } catch (refreshError) {
        console.error('Baseline setup completed, but dashboard refresh failed:', refreshError);
        const refreshMessage = refreshError instanceof Error ? refreshError.message : String(refreshError);
        window.alert('School setup completed, but dashboard refresh failed. Check Firestore LIST access for the affected collection.\n\nRefresh error: ' + refreshMessage);
      }
      try {
        await logAudit(
          'INITIALIZED_SCHOOL_BASELINE',
          'school_settings',
          'main',
          'Initialized institutional departments, classes, and fee structures'
        );
      } catch (auditError) {
        console.warn('School setup succeeded, but audit logging failed:', auditError);
      }
    } catch (error) {
      console.error('School baseline setup failed:', error);
      const message = error instanceof Error ? error.message : String(error);
      window.alert('School setup failed. Nothing was confirmed as complete.\n\nReason: ' + message + '\n\nPlease check your internet connection and Firestore permissions, then try again.');
    } finally {
      setInitializing(false);
    }
  };

  const navItems: NavItem[] = useMemo(() => {
    const role = staffProfile?.role;
    const isLeader = isSuperAdmin || role === 'admin';
    const items: NavItem[] = [
      ...(isLeader ? [{ id: 'overview' as PortalRoute, label: 'Executive Overview', icon: LayoutDashboard, group: 'Institution' }] : []),
      { id: 'teachers', label: 'Teachers & Classes', icon: GraduationCap, group: 'Academics' },
      { id: 'staff_reports', label: 'Reports, Lesson Notes & Finance', icon: FileCheck2, group: 'Academics' },
      { id: 'messages', label: 'Staff Messages', icon: MessageSquare, group: 'Communications' },
      { id: 'students', label: 'Student Registry', icon: Users, group: 'Academics' },
      { id: 'examinations', label: 'Examinations', icon: Award, group: 'Academics' },
      { id: 'academic', label: 'Academic & Timetables', icon: BookOpen, group: 'Academics' },
    ];

    if (isLeader || role === 'admissions_officer') {
      items.push({ id: 'admissions', label: 'Admissions', icon: FileCheck2, group: 'Departments' });
    }
    if (isLeader || role === 'bursar') {
      items.push({ id: 'finance', label: 'Finance & Paystack', icon: Wallet, group: 'Departments' });
    }
    items.push({ id: 'secretariat', label: 'Secretariat & Circulars', icon: Building2, group: 'Departments' });
    if (isLeader || role === 'hr_officer' || role === 'bursar') {
      items.push({ id: 'hr_payroll', label: 'HR & Payroll', icon: Briefcase, group: 'Departments' });
    }
    items.push(
      { id: 'welfare', label: 'Student Welfare', icon: HeartHandshake, group: 'Departments' },
      { id: 'library', label: 'Library', icon: Library, group: 'Operations' },
      { id: 'transport', label: 'Transport', icon: Bus, group: 'Operations' },
      { id: 'inventory', label: 'Inventory & Assets', icon: Package, group: 'Operations' },
      { id: 'sms', label: 'Parent SMS Console', icon: MessageSquare, group: 'Communications' }
    );
    if (isLeader || role === 'admissions_officer') {
      items.push({ id: 'website_sync', label: 'Public Website Sync', icon: Globe, group: 'Communications' });
    }
    if (isSuperAdmin || role === 'hr_officer') {
      items.push({ id: 'staff_rbac', label: 'Departments & RBAC', icon: Shield, group: 'Governance' });
    }
    if (isSuperAdmin) {
      items.push({ id: 'audit_logs', label: 'Audit Logs', icon: History, group: 'Governance' });
    }
    return items;
  }, [isSuperAdmin, staffProfile?.role]);

  if (!authReady) {
    return <LoadingScreen />;
  }

  if (!user || !staffProfile) {
    return (
      <>
        <LoginScreen
          onSignIn={signInWithEmail}
          error={authError}
          accessDeniedEmail={accessDeniedEmail}
          onSignOut={logout}
        />
        <OfflineIndicator />
      </>
    );
  }

  const activeNav = navItems.find((n) => n.id === route) || navItems[0];

  return (
    <div className="min-h-screen w-full max-w-full min-w-0 overflow-x-clip bg-[#F6FAF7] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Institutional Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B4217] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-white/15">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-full bg-white p-0.5 shrink-0">
              <img
                src={SCHOOL_LOGO_URL}
                alt={SCHOOL_NAME}
                className="h-full w-full rounded-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold leading-tight text-white truncate">
                IRUOGHENE
              </p>
              <p className="text-[10px] font-medium tracking-wider text-[#A8E6B5] truncate">
                {SCHOOL_MOTTO}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded p-1 text-white/80 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.id === 'staff_reports' ? MessageSquare : item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#118A27] text-white font-semibold'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/15 p-3 space-y-2.5">
          <PWAInstallButton variant="sidebar" />
          <div className="rounded-lg bg-white/10 px-3 py-2">
            <p className="text-xs font-semibold text-white truncate">{staffProfile.fullName}</p>
            <p className="text-[11px] text-[#A8E6B5] capitalize truncate">
              {staffProfile.role.replace('_', ' ')} · {staffProfile.staffNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-white/20 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-[#D8E6DC] bg-white px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-[#D8E6DC] p-2 text-[#0B4217]"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-[#4E6554] truncate">
              <span>{SCHOOL_NAME}</span>
              <span className="mx-1.5">/</span>
              <span className="font-semibold text-[#0B4217]">{activeNav?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={loadWorkspaceData}
              disabled={loadingData}
              className="flex items-center gap-1.5 rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-semibold text-[#0B4217] hover:bg-[#F6FAF7] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{loadingData ? 'Syncing...' : 'Sync Data'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full max-w-7xl overflow-x-hidden p-4 pb-24 sm:p-6 sm:pb-6 mx-auto">
          {route === 'overview' && (isSuperAdmin || staffProfile.role === 'admin') && (
            <OverviewDashboard
              settings={settings}
              departments={departments}
              classes={staffProfile.role === 'teacher' ? classes.filter((cls) => staffProfile.assignedClasses.includes(cls.id)) : (classes.length ? classes : INITIAL_CLASSES as SchoolClass[])}
              staffList={staffList}
              students={students}
              attendance={attendance}
              transactions={transactions}
              expenses={expenses}
              admissions={admissions}
              isSuperAdmin={isSuperAdmin}
              onNavigate={navigate}
              onOpenClass={(classId) => { setSelectedClassId(classId); setRoute('class_detail'); setSidebarOpen(false); window.history.pushState({ route: 'class_detail', classId }, '', `#/class_detail?classId=${encodeURIComponent(classId)}`); }}
              onOpenSchoolSetup={() => navigate('school_setup')}
              onInitializeBaseline={() => { void handleInitializeBaseline(); }}
              initializing={initializing}
            />
          )}

          {route === 'school_setup' && isSuperAdmin && (
            <SchoolSetupView
              settings={settings}
              departments={departments}
              classes={classes.length ? classes : INITIAL_CLASSES as SchoolClass[]}
              fees={feeStructures}
              onRefresh={loadWorkspaceData}
              onInitializeBaseline={() => { void handleInitializeBaseline(); }}
              initializing={initializing}
              onClose={() => navigate('overview')}
            />
          )}

          {route === 'class_detail' && (
            <ClassDetailPage
              schoolClass={[...INITIAL_CLASSES as SchoolClass[], ...classes].find((cls) => cls.id === selectedClassId) || [...INITIAL_CLASSES as SchoolClass[], ...classes].find((cls) => `${cls.name} ${cls.arm}`.trim().toLowerCase() === decodeURIComponent(selectedClassId).trim().toLowerCase()) || [...INITIAL_CLASSES as SchoolClass[], ...classes].find((cls) => cls.id.toLowerCase().replace(/[^a-z0-9]/g, '') === decodeURIComponent(selectedClassId).toLowerCase().replace(/[^a-z0-9]/g, '')) || null}
              students={students}
              attendance={attendance}
              onBack={() => navigate('overview')}
            />
          )}

          {route === 'teachers' && (
            <TeacherClassPortal
              classes={classes.length ? classes : INITIAL_CLASSES as SchoolClass[]}
              students={students}
              attendance={attendance}
              assessments={assessments}
              homework={homework}
              calendarEvents={calendarEvents}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'messages' && (
            <StaffMessagesView staffList={staffList} isSuperAdmin={isSuperAdmin} onRefresh={loadWorkspaceData} />
          )}

          {route === 'staff_reports' && (
            <StaffAcademicFinanceView
              staffList={staffList}
              students={students}
              classes={classes}
              isSuperAdmin={isSuperAdmin}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'students' && (
            <StudentManagementView
              students={students}
              classes={classes}
              attendance={attendance}
              assessments={assessments}
              discipline={discipline}
              transactions={transactions}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'examinations' && (
            <ExaminationsView
              assessments={assessments}
              students={students}
              classes={classes}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'admissions' && (
            <AdmissionsView
              admissions={admissions}
              classes={classes}
              students={students}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'finance' && (
            <FinancePaystackView
              students={students}
              feeStructures={feeStructures}
              transactions={transactions}
              expenses={expenses}
              departments={departments}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'sms' && (
            <SmsNotificationsView
              students={students}
              classes={classes}
              smsLogs={smsLogs}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'website_sync' && (
            <WebsiteSyncView
              parents={parents}
              students={students}
              assessments={assessments}
              announcements={announcements}
              calendarEvents={calendarEvents}
              homework={homework}
              discipline={discipline}
              settings={settings}
              onRefresh={loadWorkspaceData}
            />
          )}

          {(route === 'secretariat' ||
            route === 'academic' ||
            route === 'hr_payroll' ||
            route === 'welfare' ||
            route === 'library' ||
            route === 'transport' ||
            route === 'inventory') && (
            <DepartmentPortalsView
              section={route}
              settings={settings}
              departments={departments}
              classes={classes}
              staffList={staffList}
              students={students}
              announcements={announcements}
              calendarEvents={calendarEvents}
              timetables={timetables}
              staffAttendance={staffAttendance}
              payroll={payroll}
              discipline={discipline}
              libraryBooks={libraryBooks}
              transportRoutes={transportRoutes}
              inventoryAssets={inventoryAssets}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'staff_rbac' && (
            <StaffRBACView
              departments={departments}
              staffList={staffList}
              staffInvites={staffInvites}
              teacherRequests={teacherRequests}
              classes={classes.length ? classes : INITIAL_CLASSES as SchoolClass[]}
              onRefresh={loadWorkspaceData}
            />
          )}

          {route === 'audit_logs' && <AuditLogsView logs={auditLogs} />}
        </main>

        {/* Mobile quick navigation shares route state with the sidebar. */}
        <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 flex w-full border-t border-[#D8E6DC] bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] pt-1 shadow-[0_-4px_16px_rgba(11,66,23,0.08)] backdrop-blur lg:hidden">
          {[
            ...(isSuperAdmin || staffProfile.role === 'admin' ? [{ id: 'overview' as PortalRoute, label: 'Home', icon: LayoutDashboard }] : [{ id: 'teachers' as PortalRoute, label: 'My Classes', icon: GraduationCap }]),
            { id: 'teachers' as PortalRoute, label: 'Classes', icon: GraduationCap },
            { id: 'staff_reports' as PortalRoute, label: 'Reports', icon: FileCheck2 },
            { id: 'students' as PortalRoute, label: 'Students', icon: Users },
            { id: 'finance' as PortalRoute, label: 'Finance', icon: Wallet },
            { id: 'messages' as PortalRoute, label: 'Messages', icon: MessageSquare },
          ].map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button key={item.label} type="button" onClick={() => navigate(item.id)} aria-current={active ? 'page' : undefined} aria-label={item.label} className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0 py-2 text-[10px] font-semibold ${active ? 'text-[#0B4217]' : 'text-[#6B7D70]'}`}>
                <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-[#118A27]' : ''}`} />
                <span className="w-full text-center leading-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <SMISWorkspace />
    </AuthProvider>
  );
}
