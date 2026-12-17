import React, { useMemo, useState } from 'react';
import {
  Users, GraduationCap, Wallet, UserCheck, FileCheck2, Building2, ArrowUpRight,
  Sparkles, TrendingUp, TrendingDown, CalendarDays, Receipt, ChevronRight,
  CircleDollarSign, Clock3, Activity, ShieldCheck, RefreshCw,
} from 'lucide-react';
import {
  formatNaira, type AdmissionApplication, type AttendanceRecord, type Department,
  type ExpenseRecord, type FinancialTransaction, type PortalRoute, type SchoolSettings,
  type StaffProfile, type Student, type SchoolClass, SCHOOL_LOGO_URL, SCHOOL_MOTTO, SCHOOL_NAME,
} from '../types/smis';

interface OverviewDashboardProps {
  settings: SchoolSettings | null;
  departments: Department[];
  classes: SchoolClass[];
  staffList: StaffProfile[];
  students: Student[];
  attendance: AttendanceRecord[];
  transactions: FinancialTransaction[];
  expenses: ExpenseRecord[];
  admissions: AdmissionApplication[];
  isSuperAdmin: boolean;
  onNavigate: (route: PortalRoute) => void;
  onInitializeBaseline: () => Promise<void>;
  initializing: boolean;
}

type Period = 'today' | 'week' | 'month' | 'session';
type DatedTransaction = FinancialTransaction & { createdAt?: unknown; paidAt?: unknown; verifiedAt?: unknown; paymentDate?: string };

const dateKey = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as {toDate?: unknown}).toDate === 'function') {
    try { return ((value as {toDate: () => Date}).toDate()).toISOString().slice(0, 10); } catch { return ''; }
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return new Date(Number((value as {seconds: number}).seconds) * 1000).toISOString().slice(0, 10);
  }
  return '';
};

const localDateKey = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const periodLabel: Record<Period, string> = {
  today: 'Today', week: 'This week', month: 'This month', session: 'This session',
};

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  settings, departments, classes, staffList, students, attendance, transactions, expenses,
  admissions, isSuperAdmin, onNavigate, onInitializeBaseline, initializing,
}) => {
  const [period, setPeriod] = useState<Period>('month');
  const [selectedClass, setSelectedClass] = useState<SchoolClass | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const now = new Date();
  const todayStr = localDateKey(now);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const weekStartKey = localDateKey(weekStart);
  const monthStartKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

  const inPeriod = (date: string) => {
    if (!date) return false;
    if (period === 'today') return date === todayStr;
    if (period === 'week') return date >= weekStartKey && date <= todayStr;
    if (period === 'month') return date >= monthStartKey && date <= todayStr;
    return true;
  };

  const activeStudents = students.filter((s) => s.status === 'active');
  const activeStaff = staffList.filter((s) => s.status === 'active');
  const nurseryCount = activeStudents.filter((s) => s.section === 'nursery').length;
  const primaryCount = activeStudents.filter((s) => s.section === 'primary').length;
  const secondaryCount = activeStudents.filter((s) => s.section === 'secondary').length;
  const todayAttendance = attendance.filter((a) => a.date === todayStr);
  const presentToday = todayAttendance.filter((a) => a.status === 'Present').length;
  const lateToday = todayAttendance.filter((a) => a.status === 'Late').length;
  const absentToday = todayAttendance.filter((a) => a.status === 'Absent').length;
  const attendanceRate = todayAttendance.length ? Math.round(((presentToday + lateToday) / todayAttendance.length) * 100) : 0;

  const totalBilled = activeStudents.reduce((sum, s) => sum + Math.max(0, (s.feeBilled || 0) - (s.scholarshipDiscount || 0)), 0);
  const verifiedTransactions = transactions.filter((t) => t.status === 'verified');
  const verifiedRevenue = verifiedTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
  const pendingTransfers = transactions.filter((t) => t.status === 'pending_verification');
  const outstandingFees = Math.max(0, totalBilled - verifiedRevenue);
  const approvedExpenses = expenses.filter((e) => e.status === 'approved' || e.status === 'paid');
  const totalExpenses = approvedExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  const revenueInPeriod = verifiedTransactions.filter((t) => {
    const tx = t as DatedTransaction;
    const date = dateKey(tx.paidAt) || dateKey(tx.verifiedAt) || dateKey(tx.createdAt) || dateKey(tx.paymentDate);
    return inPeriod(date);
  }).reduce((sum, t) => sum + (t.amount || 0), 0);
  const expensesInPeriod = approvedExpenses.filter((e) => inPeriod(e.expenseDate)).reduce((sum, e) => sum + (e.amount || 0), 0);
  const netCashflow = revenueInPeriod - expensesInPeriod;

  const pendingAdmissions = admissions.filter((a) => a.status === 'pending' || a.status === 'reviewed').length;
  const approvedAdmissions = admissions.filter((a) => a.status === 'approved' || a.status === 'enrolled').length;
  const maxSectionCount = Math.max(1, nurseryCount, primaryCount, secondaryCount);
  const financeMax = Math.max(1, totalBilled, verifiedRevenue, totalExpenses, outstandingFees);
  const recentTransactions = [...transactions].slice(0, 5);

  const kpis = [
    { title: 'Total enrolled students', value: activeStudents.length.toLocaleString(), note: `${activeStaff.length} active staff members`, icon: Users, tone: 'emerald', route: 'students' as PortalRoute },
    { title: 'Attendance today', value: todayAttendance.length ? `${attendanceRate}%` : 'Not marked', note: `${presentToday} present · ${lateToday} late · ${absentToday} absent`, icon: UserCheck, tone: 'blue', route: 'academic' as PortalRoute },
    { title: 'Fees outstanding', value: formatNaira(outstandingFees), note: 'Current student fee balance', icon: Wallet, tone: 'amber', route: 'finance' as PortalRoute },
    { title: 'Admissions pipeline', value: admissions.length.toString(), note: `${pendingAdmissions} awaiting review · ${approvedAdmissions} approved/enrolled`, icon: FileCheck2, tone: 'violet', route: 'admissions' as PortalRoute },
  ];

  return (
    <div className="space-y-5 pb-5 text-[#10291A]">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#073B1B] via-[#0B5728] to-[#14763A] p-5 sm:p-7 text-white shadow-lg shadow-emerald-950/10">
        <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full border-[30px] border-white/5" />
        <div className="absolute right-20 bottom-[-70px] h-44 w-44 rounded-full bg-emerald-300/10 blur-2xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <img src={SCHOOL_LOGO_URL} alt={SCHOOL_NAME} className="h-16 w-16 rounded-2xl bg-white p-1.5 object-contain shadow-md sm:h-20 sm:w-20 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-100">{settings?.activeSession || '2026/2027'} session <span className="mx-1.5 text-emerald-300/60">•</span> {settings?.activeTerm || 'First Term'}</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Executive Dashboard</h1>
              <p className="mt-1 text-sm text-emerald-100">{SCHOOL_NAME} · {SCHOOL_MOTTO}</p>
              <p className="mt-3 flex items-center gap-2 text-xs text-emerald-100/80"><CalendarDays className="h-3.5 w-3.5" /> {now.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} <span className="mx-1">·</span> Institutional overview</p>
            </div>
          </div>
          <div className="relative flex flex-wrap gap-2">
            {isSuperAdmin && departments.length === 0 && <button onClick={onInitializeBaseline} disabled={initializing} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#0B5728] shadow hover:bg-emerald-50 disabled:opacity-60"><Sparkles className="h-4 w-4" />{initializing ? 'Setting up...' : 'Set up school'}</button>}
            <button onClick={() => onNavigate('finance')} className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"><CircleDollarSign className="h-4 w-4" /> Finance & Accounts <ArrowUpRight className="h-3.5 w-3.5" /></button>
            {isSuperAdmin && <button onClick={() => onNavigate('staff_rbac')} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0B5728] hover:bg-emerald-50"><ShieldCheck className="h-4 w-4" /> Staff access</button>}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#DCE9DF] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-[#64816C]">Financial pulse</p><h2 className="mt-1 text-lg font-bold">Income, expenses & cashflow</h2><p className="text-xs text-[#64816C]">Verified receipts and approved/paid expenses · {periodLabel[period]}</p></div>
          <div className="inline-flex w-full rounded-xl bg-[#F0F6F1] p-1 sm:w-auto">
            {(['today', 'week', 'month', 'session'] as Period[]).map((p) => <button key={p} onClick={() => setPeriod(p)} className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none ${period === p ? 'bg-white text-[#0B5728] shadow-sm' : 'text-[#64816C] hover:text-[#0B5728]'}`}>{periodLabel[p]}</button>)}
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <button onClick={() => onNavigate('finance')} className="group rounded-xl bg-[#F1F8F3] p-4 text-left transition hover:bg-[#E4F2E8]">
            <div className="flex items-center justify-between text-xs font-semibold text-[#52745D]"><span>Money received</span><TrendingUp className="h-4 w-4 text-emerald-700" /></div>
            <p className="mt-2 text-2xl font-extrabold tracking-tight text-[#0B5728] sm:text-3xl">{formatNaira(revenueInPeriod)}</p><p className="mt-1 text-xs text-[#64816C]">Verified payments <span className="float-right group-hover:translate-x-1 transition">↗</span></p>
          </button>
          <button onClick={() => onNavigate('finance')} className="group rounded-xl bg-[#FFF6ED] p-4 text-left transition hover:bg-[#FDEBDD]">
            <div className="flex items-center justify-between text-xs font-semibold text-[#8B684A]"><span>Expenses recorded</span><TrendingDown className="h-4 w-4 text-orange-700" /></div>
            <p className="mt-2 text-2xl font-extrabold tracking-tight text-[#8B4A17] sm:text-3xl">{formatNaira(expensesInPeriod)}</p><p className="mt-1 text-xs text-[#8B684A]">Approved and paid <span className="float-right group-hover:translate-x-1 transition">↗</span></p>
          </button>
          <button onClick={() => onNavigate('finance')} className={`group rounded-xl p-4 text-left transition hover:brightness-[0.98] ${netCashflow >= 0 ? 'bg-[#EAF2FF]' : 'bg-[#FFF0F0]'}`}>
            <div className="flex items-center justify-between text-xs font-semibold text-[#526A91]"><span>Net cashflow</span><Activity className="h-4 w-4" /></div>
            <p className={`mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl ${netCashflow >= 0 ? 'text-[#244D91]' : 'text-[#9D3030]'}`}>{formatNaira(netCashflow)}</p><p className="mt-1 text-xs text-[#526A91]">Income minus expenses <span className="float-right group-hover:translate-x-1 transition">↗</span></p>
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-[#789080]"><Clock3 className="mr-1 inline h-3 w-3" /> Financial totals use available transaction and expense dates. Transactions without a recorded date are excluded from the selected time period.</p>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          const color = item.tone === 'blue' ? 'bg-blue-50 text-blue-700' : item.tone === 'amber' ? 'bg-amber-50 text-amber-700' : item.tone === 'violet' ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700';
          return <button key={item.title} onClick={() => onNavigate(item.route)} className="group rounded-2xl border border-[#DCE9DF] bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#A9CDB4] hover:shadow-md sm:p-5"><div className="flex items-start justify-between"><span className="text-xs font-semibold text-[#64816C]">{item.title}</span><span className={`rounded-xl p-2 ${color}`}><Icon className="h-4 w-4" /></span></div><p className="mt-3 text-2xl font-extrabold tracking-tight text-[#10291A]">{item.value}</p><p className="mt-1 text-xs text-[#64816C]">{item.note}</p><p className="mt-3 flex items-center gap-1 text-xs font-bold text-[#16813A]">View details <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></p></button>;
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#DCE9DF] bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-start justify-between"><div><h2 className="font-bold">Student population</h2><p className="mt-1 text-xs text-[#64816C]">Active enrolment by school section</p></div><GraduationCap className="h-5 w-5 text-emerald-700" /></div>
          <div className="mt-5 space-y-4">{[{label:'Nursery',count:nurseryCount,color:'bg-emerald-400'},{label:'Primary',count:primaryCount,color:'bg-emerald-600'},{label:'Secondary',count:secondaryCount,color:'bg-[#0B5728]'}].map((item) => <div key={item.label}><div className="mb-1.5 flex justify-between text-xs"><span className="font-semibold">{item.label}</span><span className="font-mono text-[#64816C]">{item.count} students</span></div><div className="h-2.5 overflow-hidden rounded-full bg-[#EDF4EF]"><div className={`h-full rounded-full ${item.color}`} style={{width:`${Math.round(item.count/maxSectionCount*100)}%`}} /></div></div>)}</div>
          <div className="mt-5 flex items-center justify-between border-t border-[#E5EEE7] pt-4 text-xs"><span className="text-[#64816C]">Total fee billed</span><strong>{formatNaira(totalBilled)}</strong></div><button onClick={() => onNavigate('students')} className="mt-3 text-xs font-bold text-emerald-700 hover:underline">Open student register →</button>
        </div>
        <div className="rounded-2xl border border-[#DCE9DF] bg-white p-5 shadow-sm lg:col-span-3">
          <div className="flex items-start justify-between"><div><h2 className="font-bold">School-wide financial position</h2><p className="mt-1 text-xs text-[#64816C]">Overall totals across the active records</p></div><button onClick={() => onNavigate('finance')} className="text-xs font-bold text-emerald-700 hover:underline">Full ledger ↗</button></div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{[{label:'Fees billed',amount:totalBilled,color:'bg-[#0B5728]'},{label:'Verified fees',amount:verifiedRevenue,color:'bg-emerald-500'},{label:'Outstanding',amount:outstandingFees,color:'bg-amber-500'},{label:'Expenses',amount:totalExpenses,color:'bg-slate-500'}].map((bar) => <div key={bar.label} className="rounded-xl bg-[#F7FAF8] p-3"><div className="flex h-20 items-end"><div className={`w-full rounded-t-lg ${bar.color}`} style={{height:`${Math.max(6,Math.round(bar.amount/financeMax*100))}%`}} /></div><p className="mt-2 truncate text-[11px] font-semibold text-[#64816C]">{bar.label}</p><p className="mt-1 break-words text-sm font-extrabold">{formatNaira(bar.amount)}</p></div>)}</div>
          <div className="mt-4 rounded-xl border border-[#E5EEE7] p-3 text-xs text-[#64816C]">Collected revenue is based only on verified transactions. Expenses include approved or paid entries.</div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#DCE9DF] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Classes & student directory</h2><p className="mt-1 text-xs text-[#64816C]">Tap a class to open its live register, then tap a student for their profile.</p></div><button onClick={() => onNavigate('students')} className="rounded-xl bg-[#0B5728] px-4 py-2 text-xs font-bold text-white">Full student register ↗</button></div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{classes.map((cls) => { const roster = activeStudents.filter((stu) => stu.classId === cls.id); const isSelected = selectedClass?.id === cls.id; return <button key={cls.id} onClick={() => setSelectedClass(isSelected ? null : cls)} className={`rounded-xl border p-4 text-left transition hover:shadow-sm ${isSelected ? 'border-[#0B5728] bg-[#EAF5ED]' : 'border-[#DCE9DF] bg-[#F8FBF9]'}`}><div className="flex items-start justify-between gap-2"><GraduationCap className="h-5 w-5 text-emerald-700"/><span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-emerald-800">{roster.length} students</span></div><p className="mt-3 font-bold">{cls.name} {cls.arm}</p><p className="mt-1 text-[11px] capitalize text-[#64816C]">{cls.section} section</p><p className="mt-2 text-xs font-semibold text-emerald-700">{isSelected ? 'Hide class roster ↑' : 'View class roster →'}</p></button>;})}</div>
        {classes.length === 0 && <p className="mt-4 rounded-xl bg-[#F3F8F4] p-4 text-sm text-[#64816C]">No classes configured yet. Initialize school setup to populate this directory.</p>}
        {selectedClass && <div className="mt-5 rounded-xl border border-[#DCE9DF] overflow-hidden"><div className="flex items-center justify-between gap-3 bg-[#F0F7F2] px-4 py-3"><div><h3 className="font-bold">{selectedClass.name} {selectedClass.arm} register</h3><p className="text-xs text-[#64816C]">{activeStudents.filter((stu) => stu.classId === selectedClass.id).length} active students</p></div><button onClick={() => setSelectedClass(null)} className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold">Close</button></div><div className="divide-y divide-[#E5EEE7]">{activeStudents.filter((stu) => stu.classId === selectedClass.id).map((stu) => <button key={stu.id} onClick={() => setSelectedStudent(stu)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F8FBF9]"><div className="min-w-0"><p className="truncate text-sm font-semibold">{stu.fullName}</p><p className="text-[11px] text-[#64816C]">{stu.studentIdNumber} · {stu.gender}</p></div><ChevronRight className="h-4 w-4 shrink-0 text-emerald-700"/></button>)}{activeStudents.filter((stu) => stu.classId === selectedClass.id).length === 0 && <p className="px-4 py-6 text-center text-sm text-[#64816C]">No active students registered in this class yet.</p>}</div></div>}
      </section>
      {selectedStudent && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelectedStudent(null)}><div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl sm:p-7" onClick={(e) => e.stopPropagation()}><div className="flex items-start justify-between gap-3 border-b border-[#DCE9DF] pb-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Student profile</p><h2 className="mt-1 text-xl font-extrabold">{selectedStudent.fullName}</h2><p className="text-xs text-[#64816C]">{selectedStudent.studentIdNumber} · {selectedStudent.className}</p></div><button onClick={() => setSelectedStudent(null)} className="rounded-lg border px-3 py-1.5 text-sm">Close</button></div><div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">{[['Admission number',selectedStudent.admissionNumber],['Class',selectedStudent.className],['Gender',selectedStudent.gender],['Date of birth',selectedStudent.dateOfBirth],['Parent / guardian',selectedStudent.parentName],['Guardian phone',selectedStudent.parentPhone],['Guardian email',selectedStudent.parentEmail],['Emergency contact',selectedStudent.emergencyContact],['Home address',selectedStudent.address],['Date joined',selectedStudent.classHistory?.[0] || 'Not recorded'],['Medical notes',selectedStudent.medicalInfo],['Student status',selectedStudent.status]].map(([label,value]) => <div key={label} className="rounded-xl bg-[#F6FAF7] p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#64816C]">{label}</p><p className="mt-1 break-words text-sm font-semibold">{value || 'Not provided'}</p></div>)}</div><button onClick={() => {setSelectedStudent(null);onNavigate('students');}} className="mt-5 rounded-xl bg-[#0B5728] px-4 py-2.5 text-xs font-bold text-white">Open full student dossier ↗</button></div></div>}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DCE9DF] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Institutional departments</h2><p className="mt-1 text-xs text-[#64816C]">School operations at a glance</p></div><Building2 className="h-5 w-5 text-emerald-700" /></div>
          {departments.length === 0 ? <div className="rounded-xl bg-[#F3F8F4] p-4"><p className="text-sm text-[#64816C]">Departments have not been configured yet.</p>{isSuperAdmin && <button onClick={onInitializeBaseline} disabled={initializing} className="mt-3 rounded-lg bg-[#0B5728] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{initializing ? 'Setting up...' : 'Initialize school departments'}</button>}</div> : <div className="divide-y divide-[#E5EEE7]">{departments.slice(0,5).map((dept) => <div key={dept.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{dept.name}</p><p className="mt-0.5 text-xs text-[#64816C]">{dept.code} · {dept.headName || 'Head unassigned'}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${dept.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{dept.status === 'active' ? 'Active' : 'Inactive'}</span></div>)}</div>}
        </div>
        <div className="rounded-2xl border border-[#DCE9DF] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Recent fee activity</h2><p className="mt-1 text-xs text-[#64816C]">Latest payments and verification status</p></div><Receipt className="h-5 w-5 text-emerald-700" /></div>
          {recentTransactions.length === 0 ? <div className="rounded-xl bg-[#F3F8F4] p-4"><p className="text-sm text-[#64816C]">No fee transactions recorded yet. Payments and bank transfers will appear here as they are recorded.</p><button onClick={() => onNavigate('finance')} className="mt-3 text-xs font-bold text-emerald-700 hover:underline">Open Finance & Accounts →</button></div> : <div className="divide-y divide-[#E5EEE7]">{recentTransactions.map((tx) => <div key={tx.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><Receipt className="h-4 w-4" /></span><div className="min-w-0"><p className="truncate text-sm font-semibold">{tx.studentName || 'Student payment'}</p><p className="truncate text-[11px] text-[#64816C]">{tx.reference || tx.channel.replace('_',' ')}</p></div></div><div className="shrink-0 text-right"><p className="text-sm font-extrabold">{formatNaira(tx.amount)}</p><span className={`text-[10px] font-bold ${tx.status === 'verified' ? 'text-emerald-700' : tx.status === 'pending_verification' ? 'text-amber-700' : 'text-red-600'}`}>{tx.status === 'verified' ? 'Verified' : tx.status === 'pending_verification' ? 'Awaiting verification' : 'Rejected'}</span></div></div>)}</div>}
          <button onClick={() => onNavigate('finance')} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F1F8F3] py-2.5 text-xs font-bold text-[#0B5728] hover:bg-[#E4F2E8]">View all financial records <ArrowUpRight className="h-3.5 w-3.5" /></button>
        </div>
      </section>
    </div>
  );
};
