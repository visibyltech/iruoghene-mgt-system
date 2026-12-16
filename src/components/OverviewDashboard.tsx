import React from 'react';
import {
  Users,
  GraduationCap,
  Wallet,
  UserCheck,
  FileCheck2,
  Building2,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import {
  formatNaira,
  type AdmissionApplication,
  type AttendanceRecord,
  type Department,
  type ExpenseRecord,
  type FinancialTransaction,
  type PortalRoute,
  type SchoolSettings,
  type StaffProfile,
  type Student,
  SCHOOL_LOGO_URL,
  SCHOOL_MOTTO,
  SCHOOL_NAME,
} from '../types/smis';

interface OverviewDashboardProps {
  settings: SchoolSettings | null;
  departments: Department[];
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

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  settings,
  departments,
  staffList,
  students,
  attendance,
  transactions,
  expenses,
  admissions,
  isSuperAdmin,
  onNavigate,
  onInitializeBaseline,
  initializing,
}) => {
  const activeStudents = students.filter((s) => s.status === 'active');
  const nurseryCount = activeStudents.filter((s) => s.section === 'nursery').length;
  const primaryCount = activeStudents.filter((s) => s.section === 'primary').length;
  const secondaryCount = activeStudents.filter((s) => s.section === 'secondary').length;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAttendance = attendance.filter((a) => a.date === todayStr);
  const presentToday = todayAttendance.filter((a) => a.status === 'Present').length;
  const lateToday = todayAttendance.filter((a) => a.status === 'Late').length;
  const absentToday = todayAttendance.filter((a) => a.status === 'Absent').length;
  const attendanceRate =
    todayAttendance.length > 0
      ? Math.round(((presentToday + lateToday) / todayAttendance.length) * 100)
      : 0;

  const totalBilled = activeStudents.reduce(
    (sum, s) => sum + Math.max(0, (s.feeBilled || 0) - (s.scholarshipDiscount || 0)),
    0
  );
  const verifiedRevenue = transactions
    .filter((t) => t.status === 'verified')
    .reduce((sum, t) => sum + (t.amount || 0), 0);
  const pendingTransfers = transactions.filter((t) => t.status === 'pending_verification');
  const outstandingFees = Math.max(0, totalBilled - verifiedRevenue);
  const totalExpenses = expenses
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const pendingAdmissions = admissions.filter(
    (a) => a.status === 'pending' || a.status === 'reviewed'
  ).length;
  const approvedAdmissions = admissions.filter(
    (a) => a.status === 'approved' || a.status === 'enrolled'
  ).length;

  const maxSectionCount = Math.max(1, nurseryCount, primaryCount, secondaryCount);
  const financeMax = Math.max(1, totalBilled, verifiedRevenue, totalExpenses, outstandingFees);

  return (
    <div className="space-y-6 animate-settle">
      {/* Executive Header Strip */}
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <img
              src={SCHOOL_LOGO_URL}
              alt={SCHOOL_NAME}
              className="h-14 w-14 rounded-full object-contain border border-[#D8E6DC] shrink-0"
            />
            <div>
              <p className="text-xs font-medium text-[#118A27]">
                {settings?.activeSession || '2026/2027'} Session · {settings?.activeTerm || 'First Term'} · {SCHOOL_MOTTO}
              </p>
              <h1 className="mt-0.5 text-xl sm:text-2xl font-bold text-[#0D2112]">
                Executive Institutional Overview
              </h1>
              <p className="text-xs text-[#4E6554]">
                Real-time academic, attendance, admissions, and financial control across {departments.length} departments
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSuperAdmin && departments.length === 0 && (
              <button
                type="button"
                onClick={onInitializeBaseline}
                disabled={initializing}
                className="flex items-center gap-2 rounded-lg bg-[#118A27] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4217] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {initializing ? 'Initializing School...' : 'Initialize Institutional Baseline'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="flex items-center gap-1.5 rounded-lg border border-[#D8E6DC] bg-[#F6FAF7] px-3.5 py-2 text-xs font-semibold text-[#0B4217] hover:bg-[#EDF5EF] cursor-pointer whitespace-nowrap"
            >
              <span>Financial Ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('staff_rbac')}
                className="flex items-center gap-1.5 rounded-lg bg-[#0B4217] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer whitespace-nowrap"
              >
                <span>Manage Staff & Permissions</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#D8E6DC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E6554]">Active Students & Staff</span>
            <Users className="w-4 h-4 text-[#118A27]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0D2112] font-mono tabular-nums">
            {activeStudents.length}
          </p>
          <p className="mt-1 text-xs text-[#4E6554] tabular-nums">
            {staffList.filter((s) => s.status === 'active').length} authorised active staff
          </p>
        </div>

        <div className="rounded-xl border border-[#D8E6DC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E6554]">Daily Attendance ({todayStr})</span>
            <UserCheck className="w-4 h-4 text-[#118A27]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0D2112] font-mono tabular-nums">
            {todayAttendance.length > 0 ? `${attendanceRate}%` : 'No Roll'}
          </p>
          <p className="mt-1 text-xs text-[#4E6554] tabular-nums">
            {presentToday} present · {lateToday} late · {absentToday} absent
          </p>
        </div>

        <div className="rounded-xl border border-[#D8E6DC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E6554]">Verified Revenue Collected</span>
            <Wallet className="w-4 h-4 text-[#118A27]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0B4217] font-mono tabular-nums">
            {formatNaira(verifiedRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#4E6554] tabular-nums">
            Outstanding: {formatNaira(outstandingFees)} · {pendingTransfers.length} pending verify
          </p>
        </div>

        <div className="rounded-xl border border-[#D8E6DC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E6554]">Admissions Pipeline</span>
            <FileCheck2 className="w-4 h-4 text-[#118A27]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0D2112] font-mono tabular-nums">
            {admissions.length}
          </p>
          <p className="mt-1 text-xs text-[#4E6554] tabular-nums">
            {pendingAdmissions} awaiting review · {approvedAdmissions} approved/enrolled
          </p>
        </div>
      </div>

      {/* Distribution & Financial Analytics */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Section Enrolment Breakdown */}
        <div className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0D2112]">
                Student Distribution by Section
              </h2>
              <p className="text-xs text-[#4E6554]">
                Nursery, Primary, and Secondary active enrolment
              </p>
            </div>
            <GraduationCap className="w-4 h-4 text-[#118A27]" />
          </div>

          <div className="mt-6 space-y-4">
            {[
              { label: 'Nursery Section', count: nurseryCount, color: 'bg-[#19B332]' },
              { label: 'Primary Section', count: primaryCount, color: 'bg-[#118A27]' },
              { label: 'Secondary Section', count: secondaryCount, color: 'bg-[#0B4217]' },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-[#0D2112]">{item.label}</span>
                  <span className="font-mono tabular-nums text-[#4E6554]">
                    {item.count} students
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full rounded-full bg-[#EDF5EF] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.color} transition-all duration-300`}
                    style={{ width: `${Math.round((item.count / maxSectionCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-[#D8E6DC] pt-4 flex items-center justify-between text-xs">
            <span className="text-[#4E6554]">Total Billed (Net of Scholarships)</span>
            <span className="font-mono font-semibold tabular-nums text-[#0D2112]">
              {formatNaira(totalBilled)}
            </span>
          </div>
        </div>

        {/* Financial Comparison Chart */}
        <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0D2112]">
                Institutional Cashflow & Fee Position
              </h2>
              <p className="text-xs text-[#4E6554]">
                Only Paystack and Bursar-verified transactions count toward revenue
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs font-semibold text-[#118A27] hover:underline cursor-pointer"
            >
              Open Bursary
            </button>
          </div>

          <div className="mt-6 grid grid-cols-4 gap-4 items-end h-44 pt-4 border-b border-[#D8E6DC] pb-3">
            {[
              { label: 'Billed Fees', amount: totalBilled, fill: 'bg-[#0B4217]' },
              { label: 'Verified Paid', amount: verifiedRevenue, fill: 'bg-[#118A27]' },
              { label: 'Outstanding', amount: outstandingFees, fill: 'bg-amber-600' },
              { label: 'Expenses', amount: totalExpenses, fill: 'bg-slate-600' },
            ].map((bar) => {
              const pct = Math.max(8, Math.round((bar.amount / financeMax) * 100));
              return (
                <div key={bar.label} className="flex flex-col items-center justify-end h-full">
                  <span className="mb-1.5 text-[11px] font-mono font-medium tabular-nums text-[#0D2112] text-center">
                    {formatNaira(bar.amount)}
                  </span>
                  <div className="w-full max-w-[64px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md ${bar.fill} transition-all duration-300`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-4 text-center text-xs font-medium text-[#4E6554]">
            <span>Billed Fees</span>
            <span>Verified Paid</span>
            <span>Outstanding</span>
            <span>Expenses</span>
          </div>
        </div>
      </div>

      {/* Departmental Readiness & Recent Financial Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-[#D8E6DC] bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0D2112]">
              Active Institutional Departments
            </h2>
            <Building2 className="w-4 h-4 text-[#118A27]" />
          </div>
          {departments.length === 0 ? (
            <p className="text-sm text-[#4E6554]">
              No departments configured yet. Click Initialize Institutional Baseline above to set up all 10 school departments.
            </p>
          ) : (
            <div className="divide-y divide-[#D8E6DC]">
              {departments.slice(0, 6).map((dept) => (
                <div key={dept.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0D2112] truncate">{dept.name}</p>
                    <p className="text-xs text-[#4E6554]">
                      {dept.code} · Head: {dept.headName}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#118A27] shrink-0">
                    {dept.status === 'active' ? 'Operational' : 'Inactive'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-[#D8E6DC] bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0D2112]">
              Recent Fee Transactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs font-semibold text-[#118A27] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          {transactions.length === 0 ? (
            <p className="text-sm text-[#4E6554]">
              No financial transactions recorded yet. Record payments or verify Paystack / bank transfers in Finance & Accounts.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E6DC] text-[#4E6554]">
                    <th className="py-2 font-medium">Student</th>
                    <th className="py-2 font-medium">Channel</th>
                    <th className="py-2 font-medium text-right">Amount</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E6DC]">
                  {transactions.slice(0, 6).map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F6FAF7]">
                      <td className="py-2.5 pr-2">
                        <p className="font-medium text-[#0D2112]">{tx.studentName}</p>
                        <p className="font-mono text-[11px] text-[#4E6554]">{tx.reference}</p>
                      </td>
                      <td className="py-2.5 capitalize text-[#4E6554]">
                        {tx.channel.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right font-mono font-medium tabular-nums text-[#0D2112]">
                        {formatNaira(tx.amount)}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={
                            tx.status === 'verified'
                              ? 'text-[#118A27] font-semibold'
                              : tx.status === 'pending_verification'
                                ? 'text-amber-700 font-semibold'
                                : 'text-red-700 font-semibold'
                          }
                        >
                          {tx.status === 'verified'
                            ? 'Verified'
                            : tx.status === 'pending_verification'
                              ? 'Pending'
                              : 'Rejected'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
