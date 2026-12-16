import React, { useState } from 'react';
import {
  Megaphone,
  Calendar,
  BookOpen,
  Users,
  HeartHandshake,
  Library,
  Bus,
  Package,
} from 'lucide-react';
import {
  formatNaira,
  type AnnouncementItem,
  type CalendarEvent,
  type Department,
  type DisciplineRecord,
  type InventoryAsset,
  type LibraryBook,
  type PayrollRecord,
  type SchoolClass,
  type SchoolSettings,
  type StaffAttendanceRecord,
  type StaffProfile,
  type Student,
  type TermName,
  type TimetableSlot,
  type TransportRoute,
} from '../types/smis';
import { useAuth } from '../context/AuthContext';
import { createDocumentWithId, updateDocumentFields, upsertDocument } from '../services/smisData';

export type OperationalSection =
  | 'secretariat'
  | 'academic'
  | 'hr_payroll'
  | 'welfare'
  | 'library'
  | 'transport'
  | 'inventory';

interface DepartmentPortalsViewProps {
  section: OperationalSection;
  settings: SchoolSettings | null;
  departments: Department[];
  classes: SchoolClass[];
  staffList: StaffProfile[];
  students: Student[];
  announcements: AnnouncementItem[];
  calendarEvents: CalendarEvent[];
  timetables: TimetableSlot[];
  staffAttendance: StaffAttendanceRecord[];
  payroll: PayrollRecord[];
  discipline: DisciplineRecord[];
  libraryBooks: LibraryBook[];
  transportRoutes: TransportRoute[];
  inventoryAssets: InventoryAsset[];
  onRefresh: () => Promise<void>;
}

export const DepartmentPortalsView: React.FC<DepartmentPortalsViewProps> = ({
  section,
  settings,
  departments,
  classes,
  staffList,
  students,
  announcements,
  calendarEvents,
  timetables,
  staffAttendance,
  payroll,
  discipline,
  libraryBooks,
  transportRoutes,
  inventoryAssets,
  onRefresh,
}) => {
  const { staffProfile, isSuperAdmin, logAudit } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Secretariat states
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<AnnouncementItem['audience']>('all');
  const [annPublish, setAnnPublish] = useState(true);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evCat, setEvCat] = useState<CalendarEvent['category']>('academic');

  // Academic states
  const [ttClassId, setTtClassId] = useState(classes[0]?.id || '');
  const [ttDay, setTtDay] = useState<TimetableSlot['day']>('Monday');
  const [ttTime, setTtTime] = useState('08:00 - 08:45');
  const [ttSubject, setTtSubject] = useState('Mathematics');
  const [ttTeacher, setTtTeacher] = useState('');
  const [activeSession, setActiveSession] = useState(settings?.activeSession || '2026/2027');
  const [activeTerm, setActiveTerm] = useState<TermName>(settings?.activeTerm || 'First Term');
  const [passMark, setPassMark] = useState(String(settings?.promotionPassMark ?? 50));

  // HR & Payroll states
  const [hrStaffId, setHrStaffId] = useState(staffList[0]?.id || '');
  const [hrStatus, setHrStatus] = useState<StaffAttendanceRecord['status']>('Present');
  const [leaveReason, setLeaveReason] = useState('');
  const [payMonth, setPayMonth] = useState(new Date().toISOString().slice(0, 7));

  // Welfare states
  const [welStudentId, setWelStudentId] = useState(students[0]?.id || '');
  const [welType, setWelType] = useState<DisciplineRecord['type']>('commendation');
  const [welDesc, setWelDesc] = useState('');
  const [welAction, setWelAction] = useState('');
  const [welParentVisible, setWelParentVisible] = useState(true);

  // Library states
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookIsbn, setBookIsbn] = useState('');
  const [bookCopies, setBookCopies] = useState('10');

  // Transport states
  const [busCode, setBusCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [busCap, setBusCap] = useState('32');

  // Inventory states
  const [assetName, setAssetName] = useState('');
  const [assetDept, setAssetDept] = useState(departments[0]?.id || 'dept_inventory');
  const [assetQty, setAssetQty] = useState('10');
  const [assetLoc, setAssetLoc] = useState('Main Block');

  const notify = (msg: string) => setNotice(msg);

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !staffProfile) return;
    setBusy(true);
    try {
      const id = `ann_${Date.now()}`;
      await createDocumentWithId(
        'announcements',
        id,
        {
          title: annTitle.trim(),
          body: annBody.trim(),
          audience: annAudience,
          publishedToWebsite: annPublish,
          authorUid: staffProfile.uid,
          authorName: staffProfile.fullName,
        },
        false
      );
      await logAudit('POSTED_ANNOUNCEMENT', 'announcements', id, annTitle.trim());
      setAnnTitle('');
      setAnnBody('');
      notify('Announcement published.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    setBusy(true);
    try {
      const id = `evt_${Date.now()}`;
      await createDocumentWithId(
        'calendar_events',
        id,
        {
          title: evTitle.trim(),
          category: evCat,
          startDate: evDate,
          section: 'all',
          description: `${evCat.toUpperCase()} — Iruoghene Demonstration School`,
          publishedToWebsite: true,
        },
        false
      );
      await logAudit('ADDED_CALENDAR_EVENT', 'calendar_events', id, evTitle.trim());
      setEvTitle('');
      notify('Calendar event added and synced.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAcademicSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await upsertDocument('school_settings', 'main', {
        schoolName: settings?.schoolName || 'Iruoghene Demonstration School',
        motto: settings?.motto || 'IN GOD WE GROW',
        activeSession,
        activeTerm,
        promotionPassMark: Number(passMark) || 50,
        smsProvider: settings?.smsProvider || 'termii',
        smsAutoAttendance: settings?.smsAutoAttendance ?? true,
        smsAutoFeeReminder: settings?.smsAutoFeeReminder ?? true,
        smsAutoResults: settings?.smsAutoResults ?? true,
        publicWebsiteUrl: settings?.publicWebsiteUrl || 'https://iruogheneschool.edu.ng',
      });
      await logAudit('UPDATED_ACADEMIC_SETTINGS', 'school_settings', 'main', `${activeSession} · ${activeTerm}`);
      notify('Academic session, term, and promotion threshold updated.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === ttClassId) || classes[0];
    if (!cls) return;
    setBusy(true);
    try {
      const id = `tt_${Date.now()}`;
      await upsertDocument('timetables', id, {
        classId: cls.id,
        className: `${cls.name} ${cls.arm}`,
        day: ttDay,
        timeRange: ttTime,
        subject: ttSubject,
        teacherName: ttTeacher.trim() || 'Assigned Teacher',
      });
      notify('Timetable slot added.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleRecordStaffAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const s = staffList.find((st) => st.id === hrStaffId) || staffProfile;
    if (!s) return;
    setBusy(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const id = `${dateStr}_${s.id}`;
      await upsertDocument('staff_attendance', id, {
        staffId: s.id,
        staffName: s.fullName,
        date: dateStr,
        status: hrStatus,
        leaveReason: leaveReason.trim(),
        leaveStatus: hrStatus === 'On Leave' ? 'pending' : 'none',
      });
      setLeaveReason('');
      notify(`Recorded ${s.fullName} as ${hrStatus}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePayroll = async () => {
    setBusy(true);
    try {
      for (const st of staffList.filter((x) => x.status === 'active')) {
        const basic = st.salaryBasic || 100000;
        const allowances = Math.round(basic * 0.15);
        const deductions = Math.round(basic * 0.05);
        const id = `${payMonth}_${st.id}`;
        await upsertDocument('payroll', id, {
          staffId: st.id,
          staffName: st.fullName,
          departmentId: st.departmentId,
          month: payMonth,
          basicSalary: basic,
          allowances,
          deductions,
          netPay: basic + allowances - deductions,
          status: 'draft',
        });
      }
      await logAudit('GENERATED_PAYROLL', 'payroll', payMonth, `Generated payroll for ${payMonth}`);
      notify(`Payroll schedule generated for ${payMonth}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddWelfare = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === welStudentId);
    if (!stu || !welDesc.trim()) return;
    setBusy(true);
    try {
      const id = `wel_${Date.now()}`;
      await createDocumentWithId(
        'discipline_records',
        id,
        {
          studentId: stu.id,
          studentName: stu.fullName,
          classId: stu.classId,
          type: welType,
          description: welDesc.trim(),
          actionTaken: welAction.trim() || 'Counselled',
          recordedByName: staffProfile?.fullName || 'Welfare Officer',
          parentVisible: welParentVisible,
          status: isSuperAdmin || staffProfile?.permissions?.approve ? 'authorised' : 'draft',
        },
        false
      );
      await logAudit('LOGGED_WELFARE', 'discipline_records', id, `${stu.fullName}: ${welType}`);
      setWelDesc('');
      setWelAction('');
      notify('Student welfare/discipline record logged.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTitle.trim()) return;
    setBusy(true);
    try {
      const copies = Number(bookCopies) || 1;
      const id = `bk_${Date.now()}`;
      await upsertDocument('library_books', id, {
        isbn: bookIsbn.trim() || 'ISBN-978-IDS',
        title: bookTitle.trim(),
        author: bookAuthor.trim() || 'Editorial Press',
        category: 'Academic Textbook',
        copiesTotal: copies,
        copiesAvailable: copies,
      });
      setBookTitle('');
      setBookAuthor('');
      setBookIsbn('');
      notify('Book added to library catalogue.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busCode.trim() || !routeName.trim()) return;
    setBusy(true);
    try {
      const id = `bus_${Date.now()}`;
      await upsertDocument('transport_routes', id, {
        busCode: busCode.trim().toUpperCase(),
        routeName: routeName.trim(),
        driverName: driverName.trim() || 'Assigned Driver',
        driverPhone: driverPhone.trim(),
        capacity: Number(busCap) || 32,
        assignedCount: 0,
        assignedStudentNames: [],
        status: 'active',
      });
      setBusCode('');
      setRouteName('');
      setDriverName('');
      setDriverPhone('');
      notify('School bus route saved.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    setBusy(true);
    try {
      const id = `inv_${Date.now()}`;
      await upsertDocument('inventory_assets', id, {
        itemName: assetName.trim(),
        departmentId: assetDept,
        category: 'School Equipment',
        quantity: Number(assetQty) || 1,
        condition: 'good',
        location: assetLoc.trim(),
      });
      setAssetName('');
      notify('Asset registered in school inventory.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      {notice && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217]">
          {notice}
        </div>
      )}

      {section === 'secretariat' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handlePostAnnouncement} className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#118A27]" />
              <span>Secretariat Circulars & Announcements</span>
            </h2>
            <input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Circular Headline" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <textarea required rows={3} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Official notice body..." className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <select value={annAudience} onChange={(e) => setAnnAudience(e.target.value as AnnouncementItem['audience'])} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              <option value="all">All Parents & Staff</option>
              <option value="nursery">Nursery Parents</option>
              <option value="primary">Primary Parents</option>
              <option value="secondary">Secondary Parents</option>
              <option value="staff_only">Internal Staff Only</option>
            </select>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={annPublish} onChange={(e) => setAnnPublish(e.target.checked)} className="accent-[#118A27]" />
              <span>Publish to Public Website Parent Portal</span>
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white cursor-pointer">
              Publish Circular
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <form onSubmit={handleAddCalendarEvent} className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#118A27]" />
                <span>Add Academic Calendar / School Event</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <input required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event (e.g. Mid-Term Break)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
                <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
                <select value={evCat} onChange={(e) => setEvCat(e.target.value as CalendarEvent['category'])} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
                  <option value="academic">Academic</option>
                  <option value="exam">Examination</option>
                  <option value="pta">PTA Meeting</option>
                  <option value="holiday">Holiday</option>
                  <option value="activity">School Activity</option>
                </select>
              </div>
              <button type="submit" disabled={busy} className="rounded-lg bg-[#118A27] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Add Event to Calendar
              </button>
            </form>

            <div className="rounded-xl border border-[#D8E6DC] bg-white p-6">
              <h3 className="text-sm font-semibold text-[#0D2112] mb-3">
                Published Announcements ({announcements.length}) & Calendar ({calendarEvents.length})
              </h3>
              <div className="divide-y divide-[#D8E6DC]">
                {announcements.map((a) => (
                  <div key={a.id} className="py-2.5 text-xs">
                    <p className="font-semibold text-[#0D2112]">{a.title}</p>
                    <p className="text-[#4E6554] mt-0.5">{a.body}</p>
                    <p className="text-[11px] text-[#118A27] mt-1">
                      Audience: {a.audience} · {a.publishedToWebsite ? 'Synced to Public Website' : 'Internal'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'academic' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-6">
            {isSuperAdmin && (
              <form onSubmit={handleSaveAcademicSettings} className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
                <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#118A27]" />
                  <span>Academic Session & Promotion Rules</span>
                </h2>
                <input value={activeSession} onChange={(e) => setActiveSession(e.target.value)} placeholder="2026/2027" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
                <select value={activeTerm} onChange={(e) => setActiveTerm(e.target.value as TermName)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
                  <option value="First Term">First Term</option>
                  <option value="Second Term">Second Term</option>
                  <option value="Third Term">Third Term</option>
                </select>
                <input type="number" min={0} max={100} value={passMark} onChange={(e) => setPassMark(e.target.value)} placeholder="Promotion Pass Mark (%)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
                <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2 text-xs font-semibold text-white cursor-pointer">
                  Save Academic Configuration
                </button>
              </form>
            )}

            <form onSubmit={handleAddTimetableSlot} className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#0D2112]">Create Timetable Slot</h2>
              <select value={ttClassId} onChange={(e) => setTtClassId(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} {c.arm}</option>
                ))}
              </select>
              <div className="grid gap-3 grid-cols-2">
                <select value={ttDay} onChange={(e) => setTtDay(e.target.value as TimetableSlot['day'])} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
                  {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input value={ttTime} onChange={(e) => setTtTime(e.target.value)} placeholder="08:00 - 08:45" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
              </div>
              <input value={ttSubject} onChange={(e) => setTtSubject(e.target.value)} placeholder="Subject" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
              <input value={ttTeacher} onChange={(e) => setTtTeacher(e.target.value)} placeholder="Subject Teacher Name" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#118A27] py-2 text-xs font-semibold text-white cursor-pointer">
                Add to Timetable
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">
              Master Class Timetables ({timetables.length})
            </h2>
            <div className="divide-y divide-[#D8E6DC]">
              {timetables.length === 0 ? (
                <p className="text-xs text-[#4E6554]">No timetable slots added yet.</p>
              ) : (
                timetables.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#0D2112]">{t.className} · {t.subject}</p>
                      <p className="text-[#4E6554]">{t.teacherName}</p>
                    </div>
                    <span className="font-mono text-[#118A27]">{t.day} · {t.timeRange}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'hr_payroll' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleRecordStaffAttendance} className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#118A27]" />
              <span>Staff Attendance & Leave Management</span>
            </h2>
            <select value={hrStaffId} onChange={(e) => setHrStaffId(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.staffNumber})</option>
              ))}
            </select>
            <select value={hrStatus} onChange={(e) => setHrStatus(e.target.value as StaffAttendanceRecord['status'])} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Absent">Absent</option>
              <option value="On Leave">On Leave</option>
            </select>
            <input value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="Leave reason / note (if applicable)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2 text-xs font-semibold text-white cursor-pointer">
              Save Staff Attendance
            </button>

            <div className="border-t border-[#D8E6DC] pt-4 space-y-2">
              <p className="text-xs font-semibold text-[#0D2112]">Monthly Payroll Run</p>
              <div className="flex gap-2">
                <input type="month" value={payMonth} onChange={(e) => setPayMonth(e.target.value)} className="flex-1 rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-mono" />
                <button type="button" disabled={busy} onClick={handleGeneratePayroll} className="rounded-lg bg-[#118A27] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                  Run Payroll
                </button>
              </div>
            </div>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0D2112]">
              Payroll Schedule ({payroll.length}) & Staff Attendance ({staffAttendance.length})
            </h2>
            <div className="divide-y divide-[#D8E6DC]">
              {payroll.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#0D2112]">{p.staffName} · {p.month}</p>
                    <p className="text-[#4E6554]">Basic {formatNaira(p.basicSalary)} + Allowances {formatNaira(p.allowances)} - Deductions {formatNaira(p.deductions)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold text-[#0B4217]">{formatNaira(p.netPay)}</p>
                    {p.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => updateDocumentFields('payroll', p.id, { status: 'paid' }).then(onRefresh)}
                        className="text-[11px] text-[#118A27] underline cursor-pointer"
                      >
                        Mark Paid
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'welfare' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddWelfare} className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[#118A27]" />
              <span>Student Affairs, Welfare & Discipline</span>
            </h2>
            <select value={welStudentId} onChange={(e) => setWelStudentId(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>
              ))}
            </select>
            <select value={welType} onChange={(e) => setWelType(e.target.value as DisciplineRecord['type'])} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              <option value="commendation">Commendation / Merit</option>
              <option value="welfare_note">Pastoral / Welfare Note</option>
              <option value="warning">Disciplinary Warning</option>
              <option value="suspension">Suspension</option>
            </select>
            <textarea required rows={3} value={welDesc} onChange={(e) => setWelDesc(e.target.value)} placeholder="Incident or commendation details..." className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={welAction} onChange={(e) => setWelAction(e.target.value)} placeholder="Action taken" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={welParentVisible} onChange={(e) => setWelParentVisible(e.target.checked)} className="accent-[#118A27]" />
              <span>Authorise for Parent Portal View</span>
            </label>
            <button type="submit" disabled={busy || students.length === 0} className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white cursor-pointer">
              Save Record
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">Welfare & Discipline Log ({discipline.length})</h2>
            <div className="divide-y divide-[#D8E6DC]">
              {discipline.map((d) => (
                <div key={d.id} className="py-3 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#0D2112]">{d.studentName} · <span className="capitalize">{d.type.replace('_', ' ')}</span></span>
                    <span className="font-semibold text-[#118A27] capitalize">{d.status}</span>
                  </div>
                  <p className="text-[#4E6554] mt-1">{d.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'library' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddBook} className="lg:col-span-4 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <Library className="w-4 h-4 text-[#118A27]" />
              <span>Add Library Book</span>
            </h2>
            <input required value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} placeholder="Book Title" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={bookAuthor} onChange={(e) => setBookAuthor(e.target.value)} placeholder="Author" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={bookIsbn} onChange={(e) => setBookIsbn(e.target.value)} placeholder="ISBN" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input type="number" min={1} value={bookCopies} onChange={(e) => setBookCopies(e.target.value)} placeholder="Copies" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2 text-xs font-semibold text-white cursor-pointer">
              Catalogue Book
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">Library Inventory ({libraryBooks.length})</h2>
            <div className="divide-y divide-[#D8E6DC]">
              {libraryBooks.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#0D2112]">{b.title}</p>
                    <p className="text-[#4E6554]">{b.author} · ISBN: {b.isbn}</p>
                  </div>
                  <span className="font-mono text-[#0B4217]">{b.copiesAvailable}/{b.copiesTotal} available</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'transport' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddRoute} className="lg:col-span-4 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <Bus className="w-4 h-4 text-[#118A27]" />
              <span>Add Bus Route</span>
            </h2>
            <input required value={busCode} onChange={(e) => setBusCode(e.target.value)} placeholder="Bus Code (e.g. IDS-BUS-01)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input required value={routeName} onChange={(e) => setRouteName(e.target.value)} placeholder="Route Name" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Driver Name" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} placeholder="Driver Phone" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input type="number" min={1} value={busCap} onChange={(e) => setBusCap(e.target.value)} placeholder="Seat Capacity" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2 text-xs font-semibold text-white cursor-pointer">
              Save Route
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">Active School Bus Fleet ({transportRoutes.length})</h2>
            <div className="divide-y divide-[#D8E6DC]">
              {transportRoutes.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#0D2112]">{r.busCode} · {r.routeName}</p>
                    <p className="text-[#4E6554]">Driver: {r.driverName} ({r.driverPhone})</p>
                  </div>
                  <span className="font-mono text-[#118A27]">{r.assignedCount}/{r.capacity} seats</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'inventory' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddAsset} className="lg:col-span-4 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <Package className="w-4 h-4 text-[#118A27]" />
              <span>Register School Asset</span>
            </h2>
            <input required value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="Item Name (e.g. Science Lab Microscopes)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <select value={assetDept} onChange={(e) => setAssetDept(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <input type="number" min={1} value={assetQty} onChange={(e) => setAssetQty(e.target.value)} placeholder="Quantity" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input value={assetLoc} onChange={(e) => setAssetLoc(e.target.value)} placeholder="Location / Block" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2 text-xs font-semibold text-white cursor-pointer">
              Add Asset
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">Institutional Assets ({inventoryAssets.length})</h2>
            <div className="divide-y divide-[#D8E6DC]">
              {inventoryAssets.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#0D2112]">{a.itemName}</p>
                    <p className="text-[#4E6554]">Location: {a.location} · Condition: {a.condition}</p>
                  </div>
                  <span className="font-mono font-bold text-[#0B4217]">{a.quantity} units</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
