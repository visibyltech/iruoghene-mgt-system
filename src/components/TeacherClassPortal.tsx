import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  BookOpen,
  UserPlus,
  Calendar,
  Send,
  History,
} from 'lucide-react';
import {
  computeNigerianGrade,
  type AttendanceRecord,
  type Assessment,
  type CalendarEvent,
  type HomeworkItem,
  type SchoolClass,
  type SchoolSettings,
  type Student,
} from '../types/smis';
import { useAuth } from '../context/AuthContext';
import {
  callSecuredApi,
  createDocumentWithId,
  upsertDocument,
} from '../services/smisData';

interface TeacherClassPortalProps {
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  assessments: Assessment[];
  homework: HomeworkItem[];
  calendarEvents: CalendarEvent[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const TeacherClassPortal: React.FC<TeacherClassPortalProps> = ({
  classes,
  students,
  attendance,
  assessments,
  homework,
  calendarEvents,
  settings,
  onRefresh,
}) => {
  const { staffProfile, isSuperAdmin, logAudit } = useAuth();

  const accessibleClasses = useMemo(() => {
    if (isSuperAdmin || !staffProfile || staffProfile.role !== 'teacher') return classes;
    // Teachers must never fall back to the whole school when their assignment is empty.
    return classes.filter((c) => (staffProfile.assignedClasses || []).includes(c.id));
  }, [classes, isSuperAdmin, staffProfile]);

  const [sectionFilter, setSectionFilter] = useState<'all' | 'nursery' | 'primary' | 'secondary'>('all');
  const filteredClasses = useMemo(
    () =>
      sectionFilter === 'all'
        ? accessibleClasses
        : accessibleClasses.filter((c) => c.section === sectionFilter),
    [accessibleClasses, sectionFilter]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>(
    filteredClasses[0]?.id || classes[0]?.id || ''
  );
  const currentClass =
    filteredClasses.find((c) => c.id === selectedClassId) || filteredClasses[0] || null;

  const [tab, setTab] = useState<
    'attendance' | 'history' | 'scores' | 'homework' | 'register' | 'calendar'
  >('attendance');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedSubject, setSelectedSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Score drafting local state
  const [scoreDrafts, setScoreDrafts] = useState<
    Record<string, { ca1: number; ca2: number; exam: number; comment: string }>
  >({});

  // Homework form
  const [hwSubject, setHwSubject] = useState('');
  const [hwTitle, setHwTitle] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwDue, setHwDue] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [hwPublish, setHwPublish] = useState(true);

  // Quick student register in class
  const [stuName, setStuName] = useState('');
  const [stuGender, setStuGender] = useState<'Male' | 'Female'>('Female');
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentPhone, setStuParentPhone] = useState('');
  const [stuParentEmail, setStuParentEmail] = useState('');

  const classStudents = useMemo(
    () => students.filter((s) => currentClass && s.classId === currentClass.id && s.status === 'active'),
    [students, currentClass]
  );

  const availableSubjects = useMemo(() => {
    if (!currentClass) return [];
    if (
      !isSuperAdmin &&
      staffProfile?.role === 'teacher' &&
      staffProfile.assignedSubjects.length > 0
    ) {
      const intersection = currentClass.subjects.filter((s) =>
        staffProfile.assignedSubjects.includes(s)
      );
      return intersection.length > 0 ? intersection : currentClass.subjects;
    }
    return currentClass.subjects;
  }, [currentClass, isSuperAdmin, staffProfile]);

  const activeSubject =
    selectedSubject && availableSubjects.includes(selectedSubject)
      ? selectedSubject
      : availableSubjects[0] || '';

  const markStudentAttendance = async (
    student: Student,
    status: AttendanceRecord['status'],
    notifySms = false
  ) => {
    if (!currentClass || !staffProfile) return;
    setBusy(true);
    setNotice(null);
    try {
      const docId = `${attDate}_${currentClass.id}_${student.id}`;
      let smsNotified = false;

      if (notifySms && student.parentPhone && (status === 'Present' || status === 'Absent' || status === 'Late')) {
        const msg = `Iruoghene Demonstration School: ${student.fullName} (${currentClass.name} ${currentClass.arm}) was marked ${status.toUpperCase()} on ${attDate}. In God We Grow.`;
        const dedupKey = `att_${attDate}_${student.id}_${status}`;
        const smsRes = await callSecuredApi<{ status?: string; provider?: string; costNaira?: number; error?: string }>('/api/sms/send', {
          method: 'POST',
          body: JSON.stringify({
            to: student.parentPhone,
            message: msg,
            dedupKey,
          }),
        });
        smsNotified = smsRes.ok;
        await createDocumentWithId(
          'sms_logs',
          `sms_${Date.now()}_${student.id.slice(0, 6)}`,
          {
            recipientPhone: student.parentPhone,
            recipientName: student.parentName,
            studentId: student.id,
            eventType: 'attendance',
            message: msg,
            provider: smsRes.data.provider || settings?.smsProvider || 'termii',
            status: smsRes.ok ? 'sent' : 'unconfigured',
            costNaira: smsRes.data.costNaira || 0,
            dedupKey,
            sentByUid: staffProfile.uid,
          },
          false
        );
      }

      await upsertDocument('attendance', docId, {
        date: attDate,
        classId: currentClass.id,
        section: currentClass.section,
        studentId: student.id,
        studentName: student.fullName,
        status,
        remark: status === 'Late' ? 'Arrived after assembly' : '',
        markedByUid: staffProfile.uid,
        markedByName: staffProfile.fullName,
        smsNotified,
      });

      await logAudit(
        'MARKED_ATTENDANCE',
        'attendance',
        docId,
        `${student.fullName} marked ${status} on ${attDate} by ${staffProfile.fullName}`
      );
      setNotice(`Marked ${student.fullName} as ${status}${smsNotified ? ' and dispatched parent SMS' : ''}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const saveScoreRow = async (student: Student, submitForReview: boolean) => {
    if (!currentClass || !staffProfile || !activeSubject) return;
    setBusy(true);
    setNotice(null);
    try {
      const term = settings?.activeTerm || 'First Term';
      const session = settings?.activeSession || '2026/2027';
      const existing = assessments.find(
        (a) =>
          a.studentId === student.id &&
          a.classId === currentClass.id &&
          a.subject === activeSubject &&
          a.term === term &&
          a.session === session
      );
      const draft = scoreDrafts[student.id] || {
        ca1: existing?.ca1 ?? 0,
        ca2: existing?.ca2 ?? 0,
        exam: existing?.exam ?? 0,
        comment: existing?.teacherComment ?? '',
      };

      const ca1 = Math.min(20, Math.max(0, Number(draft.ca1) || 0));
      const ca2 = Math.min(20, Math.max(0, Number(draft.ca2) || 0));
      const exam = Math.min(60, Math.max(0, Number(draft.exam) || 0));
      const total = ca1 + ca2 + exam;
      const { grade, remark } = computeNigerianGrade(currentClass.section, total);

      const safeSubj = activeSubject.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      const docId = existing?.id || `${session.replace('/', '_')}_${term.replace(/\s+/g, '')}_${currentClass.id}_${safeSubj}_${student.id}`;

      await upsertDocument('assessments', docId, {
        session,
        term,
        section: currentClass.section,
        classId: currentClass.id,
        subject: activeSubject,
        studentId: student.id,
        studentName: student.fullName,
        ca1,
        ca2,
        exam,
        total,
        grade,
        remark,
        teacherComment: draft.comment.trim() || remark,
        status: submitForReview ? 'submitted' : 'draft',
        enteredByUid: staffProfile.uid,
      });

      await logAudit(
        submitForReview ? 'SUBMITTED_SCORE' : 'SAVED_SCORE_DRAFT',
        'assessments',
        docId,
        `${student.fullName} · ${activeSubject}: ${total}/100 (${grade})`
      );
      setNotice(
        `${student.fullName}: ${total}/100 (${grade}) ${
          submitForReview ? 'submitted to Examinations Department' : 'saved as draft'
        }.`
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !staffProfile || !hwTitle.trim()) return;
    setBusy(true);
    try {
      const id = `hw_${Date.now()}`;
      await createDocumentWithId(
        'homework',
        id,
        {
          classId: currentClass.id,
          section: currentClass.section,
          subject: hwSubject || activeSubject || 'General',
          title: hwTitle.trim(),
          description: hwDesc.trim(),
          dueDate: hwDue,
          teacherUid: staffProfile.uid,
          teacherName: staffProfile.fullName,
          publishedToWebsite: hwPublish,
        },
        false
      );
      await logAudit('POSTED_HOMEWORK', 'homework', id, `Posted "${hwTitle}" for ${currentClass.name}`);
      setHwTitle('');
      setHwDesc('');
      setNotice('Assignment posted and synchronised.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleQuickRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !staffProfile || !stuName.trim()) return;
    setBusy(true);
    try {
      const uniqueSuffix = `${Date.now()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const studentIdNumber = `IDS/2026/${uniqueSuffix}`;
      const id = `stu_${uniqueSuffix}`;
      await createDocumentWithId('students', id, {
        studentIdNumber,
        fullName: stuName.trim(),
        section: currentClass.section,
        classId: currentClass.id,
        className: `${currentClass.name} ${currentClass.arm}`,
        gender: stuGender,
        dateOfBirth: '2016-01-01',
        address: 'Iruoghene School District, Nigeria',
        parentName: stuParentName.trim(),
        parentPhone: stuParentPhone.trim(),
        parentEmail: stuParentEmail.trim(),
        emergencyContact: `${stuParentName.trim()} (${stuParentPhone.trim()})`,
        medicalInfo: 'No known allergies recorded',
        admissionNumber: `IDS/ADM/${String(num).padStart(4, '0')}`,
        classHistory: [`${settings?.activeSession || '2026/2027'}: ${currentClass.name} ${currentClass.arm}`],
        feeBilled: currentClass.section === 'nursery' ? 115000 : currentClass.section === 'primary' ? 150000 : 200000,
        feePaid: 0,
        scholarshipDiscount: 0,
        status: 'active',
        lastModifiedBy: staffProfile.fullName,
      });
      await logAudit('REGISTERED_STUDENT_IN_CLASS', 'students', id, `Registered ${stuName} (${studentIdNumber}) into ${currentClass.name}`);
      setStuName('');
      setStuParentName('');
      setStuParentPhone('');
      setStuParentEmail('');
      setNotice(`Registered ${stuName} (${studentIdNumber}) into ${currentClass.name} ${currentClass.arm}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const classAttendanceToday = attendance.filter(
    (a) => currentClass && a.classId === currentClass.id && a.date === attDate
  );

  const classAttendanceHistory = attendance
    .filter((a) => currentClass && a.classId === currentClass.id)
    .slice(0, 40);

  const weekDays = useMemo(() => {
    const selected = new Date(attDate + 'T12:00:00');
    const mondayOffset = (selected.getDay() + 6) % 7;
    selected.setDate(selected.getDate() - mondayOffset);
    return Array.from({ length: 5 }, (_, index) => {
      const day = new Date(selected); day.setDate(selected.getDate() + index);
      const date = day.toLocaleDateString('en-CA');
      const records = attendance.filter(a => currentClass && a.classId === currentClass.id && a.date === date);
      return { date, label: day.toLocaleDateString('en-NG', { weekday: 'short' }), dayNumber: day.getDate(), records, isSelected: date === attDate };
    });
  }, [attDate, attendance, currentClass]);

  return (
    <div className="space-y-6 animate-settle">
      {/* Personalized teacher welcome */}
      {!isSuperAdmin && staffProfile?.role === 'teacher' && (
        <section className="rounded-2xl bg-gradient-to-br from-[#073B1B] via-[#0B5728] to-[#14763A] p-5 text-white shadow-md sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Iruoghene Demonstration School · Teacher Portal</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome back, \${staffProfile.fullName || 'Teacher'}! 👋</h1>
          <p className="mt-2 text-sm text-emerald-100">Your assigned classroom workspace is ready.</p>
          <p className="mt-3 inline-flex rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold">{accessibleClasses.length ? accessibleClasses.map((c) => \`\${c.name} \${c.arm}\`).join(', ') : 'No classroom assigned yet'}</p>
        </section>
      )}
      {/* Class Selector Header */}
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#0D2112]">
              Teacher & Class Management Portal
            </h1>
            <p className="text-xs text-[#4E6554] mt-1">
              Section-scoped classrooms for Nursery, Primary, and Secondary · Attendance, scores, homework & class register
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[#EDF5EF] p-1">
              {(['all', 'nursery', 'primary', 'secondary'] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSectionFilter(sec)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize cursor-pointer ${
                    sectionFilter === sec ? 'bg-white text-[#0B4217] shadow-xs' : 'text-[#4E6554]'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>

            <select
              value={currentClass?.id || ''}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-lg border border-[#D8E6DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B4217]"
            >
              {filteredClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.arm} ({c.section.toUpperCase()})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sub-portal Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-[#D8E6DC] pt-4">
          {[
            { id: 'attendance', label: 'Daily Attendance', icon: CheckCircle2 },
            { id: 'history', label: 'Attendance History', icon: History },
            { id: 'scores', label: 'Scores & Assessments', icon: ClipboardList },
            { id: 'homework', label: 'Homework & Assignments', icon: BookOpen },
            { id: 'register', label: 'Register Student', icon: UserPlus },
            { id: 'calendar', label: 'Academic Calendar', icon: Calendar },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-[#0B4217] text-white'
                    : 'bg-[#F6FAF7] text-[#4E6554] hover:text-[#0D2112]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {!currentClass ? (
        <div className="rounded-xl border border-[#D8E6DC] bg-white p-8 text-center text-sm text-[#4E6554]">
          No classes assigned or available yet. Super Admin can initialize classes or assign classes to your profile.
        </div>
      ) : (
        <>
          {tab === 'attendance' && (
            <>
            <section className="rounded-xl border border-[#D8E6DC] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-bold text-[#0D2112]">Weekly class register</h2><p className="mt-1 text-xs text-[#64816C]">Choose a weekday to open that day's roll call. Records remain linked to this class and date.</p></div><Calendar className="h-5 w-5 text-emerald-700"/></div>
              <div className="mt-4 grid grid-cols-5 gap-2">{weekDays.map(day=><button key={day.date} type="button" onClick={()=>setAttDate(day.date)} className={day.isSelected ? 'rounded-xl border border-[#0B5728] bg-[#EAF5ED] p-2 text-center text-[#0B5728] shadow-sm sm:p-3' : 'rounded-xl border border-[#DCE9DF] bg-[#F8FBF9] p-2 text-center text-[#64816C] hover:border-[#A9CDB4] sm:p-3'}><p className="text-[10px] font-bold uppercase">{day.label}</p><p className="mt-1 text-lg font-extrabold">{day.dayNumber}</p><p className="mt-1 text-[9px] sm:text-[10px]">{day.records.length}/{classStudents.length} marked</p></button>)}</div>
            </section>
            <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#0D2112]">
                    Roll Call — {currentClass.name} {currentClass.arm}
                  </h2>
                  <p className="text-xs text-[#4E6554]">
                    {classStudents.length} active students · Changes are logged with your staff identity
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-[#4E6554]">Date:</label>
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              {classStudents.length === 0 ? (
                <p className="text-sm text-[#4E6554] py-4">
                  No students enrolled in {currentClass.name} {currentClass.arm} yet. Use the Register Student tab to add students.
                </p>
              ) : (
                <div className="divide-y divide-[#D8E6DC]">
                  {classStudents.map((stu) => {
                    const rec = classAttendanceToday.find((r) => r.studentId === stu.id);
                    return (
                      <div
                        key={stu.id}
                        className="py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#0D2112]">{stu.fullName}</p>
                          <p className="text-xs text-[#4E6554] font-mono">
                            {stu.studentIdNumber} · Parent: {stu.parentName} ({stu.parentPhone})
                          </p>
                          {rec && (
                            <p className="text-[11px] text-[#118A27] mt-0.5">
                              Recorded: {rec.status} by {rec.markedByName}
                              {rec.smsNotified ? ' · Parent SMS sent' : ''}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['Present', 'Absent', 'Late', 'Excused'] as const).map((status) => (
                            <button
                              key={status}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                markStudentAttendance(
                                  stu,
                                  status,
                                  Boolean(settings?.smsAutoAttendance)
                                )
                              }
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                rec?.status === status
                                  ? status === 'Absent'
                                    ? 'border-red-600 bg-red-600 text-white'
                                    : status === 'Late'
                                      ? 'border-amber-600 bg-amber-600 text-white'
                                      : 'border-[#118A27] bg-[#118A27] text-white'
                                  : 'border-[#D8E6DC] bg-white text-[#4E6554] hover:bg-[#F6FAF7]'
                              }`}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </>
          )}

          {tab === 'history' && (
            <div className="rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-[#D8E6DC]">
                <h2 className="text-base font-semibold text-[#0D2112]">
                  Attendance Audit & History — {currentClass.name} {currentClass.arm}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Recorded / Changed By</th>
                      <th className="px-4 py-3 font-semibold">SMS Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8E6DC]">
                    {classAttendanceHistory.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-[#4E6554]">
                          No attendance history recorded for this class yet.
                        </td>
                      </tr>
                    ) : (
                      classAttendanceHistory.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F6FAF7]">
                          <td className="px-4 py-2.5 font-mono tabular-nums">{row.date}</td>
                          <td className="px-4 py-2.5 font-medium text-[#0D2112]">{row.studentName}</td>
                          <td className="px-4 py-2.5 font-semibold">{row.status}</td>
                          <td className="px-4 py-2.5 text-[#4E6554]">{row.markedByName}</td>
                          <td className="px-4 py-2.5 text-[#4E6554]">
                            {row.smsNotified ? 'Dispatched' : 'Not sent'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'scores' && (
            <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#0D2112]">
                    Continuous Assessment & Exam Scores — {currentClass.name} {currentClass.arm}
                  </h2>
                  <p className="text-xs text-[#4E6554]">
                    CA1 (20) + CA2 (20) + Exam (60) = 100 · Uses {currentClass.section.toUpperCase()} grading rubric
                  </p>
                </div>
                <select
                  value={activeSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="rounded-lg border border-[#D8E6DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B4217]"
                >
                  {availableSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Student</th>
                      <th className="px-3 py-2.5 font-semibold w-20">CA1 /20</th>
                      <th className="px-3 py-2.5 font-semibold w-20">CA2 /20</th>
                      <th className="px-3 py-2.5 font-semibold w-20">Exam /60</th>
                      <th className="px-3 py-2.5 font-semibold">Total / Grade</th>
                      <th className="px-3 py-2.5 font-semibold">Teacher Comment</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Workflow</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8E6DC]">
                    {classStudents.map((stu) => {
                      const existing = assessments.find(
                        (a) =>
                          a.studentId === stu.id &&
                          a.classId === currentClass.id &&
                          a.subject === activeSubject &&
                          a.term === (settings?.activeTerm || 'First Term')
                      );
                      const d = scoreDrafts[stu.id] || {
                        ca1: existing?.ca1 ?? 0,
                        ca2: existing?.ca2 ?? 0,
                        exam: existing?.exam ?? 0,
                        comment: existing?.teacherComment ?? '',
                      };
                      const total = (Number(d.ca1) || 0) + (Number(d.ca2) || 0) + (Number(d.exam) || 0);
                      const computed = computeNigerianGrade(currentClass.section, total);
                      const locked = existing?.status === 'approved' || existing?.status === 'published';

                      return (
                        <tr key={stu.id} className="hover:bg-[#F6FAF7]">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-[#0D2112]">{stu.fullName}</p>
                            <p className="text-[11px] text-[#4E6554] font-mono">
                              {existing?.status ? `Status: ${existing.status}` : 'New entry'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={0}
                              max={20}
                              disabled={locked}
                              value={d.ca1}
                              onChange={(e) =>
                                setScoreDrafts({
                                  ...scoreDrafts,
                                  [stu.id]: { ...d, ca1: Number(e.target.value) },
                                })
                              }
                              className="w-16 rounded border border-[#D8E6DC] px-2 py-1 font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={0}
                              max={20}
                              disabled={locked}
                              value={d.ca2}
                              onChange={(e) =>
                                setScoreDrafts({
                                  ...scoreDrafts,
                                  [stu.id]: { ...d, ca2: Number(e.target.value) },
                                })
                              }
                              className="w-16 rounded border border-[#D8E6DC] px-2 py-1 font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={0}
                              max={60}
                              disabled={locked}
                              value={d.exam}
                              onChange={(e) =>
                                setScoreDrafts({
                                  ...scoreDrafts,
                                  [stu.id]: { ...d, exam: Number(e.target.value) },
                                })
                              }
                              className="w-16 rounded border border-[#D8E6DC] px-2 py-1 font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            <span className="font-bold text-[#0B4217]">{total}</span> · {computed.grade}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              disabled={locked}
                              value={d.comment}
                              onChange={(e) =>
                                setScoreDrafts({
                                  ...scoreDrafts,
                                  [stu.id]: { ...d, comment: e.target.value },
                                })
                              }
                              placeholder={computed.remark}
                              className="w-full min-w-[140px] rounded border border-[#D8E6DC] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                            {locked ? (
                              <span className="text-[#118A27] font-semibold capitalize">
                                {existing?.status}
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => saveScoreRow(stu, false)}
                                  className="rounded border border-[#D8E6DC] px-2.5 py-1 text-xs font-medium text-[#0D2112] hover:bg-white cursor-pointer"
                                >
                                  Draft
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => saveScoreRow(stu, true)}
                                  className="rounded bg-[#0B4217] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
                                >
                                  Submit
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'homework' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleCreateHomework}
                className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4"
              >
                <h2 className="text-base font-semibold text-[#0D2112]">
                  Upload Homework — {currentClass.name} {currentClass.arm}
                </h2>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Subject</label>
                  <select
                    value={hwSubject || activeSubject}
                    onChange={(e) => setHwSubject(e.target.value)}
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                  >
                    {availableSubjects.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Assignment Title</label>
                  <input
                    required
                    value={hwTitle}
                    onChange={(e) => setHwTitle(e.target.value)}
                    placeholder="Fractions & Word Problems Worksheet"
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Instructions</label>
                  <textarea
                    required
                    rows={3}
                    value={hwDesc}
                    onChange={(e) => setHwDesc(e.target.value)}
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Submission Due Date</label>
                  <input
                    type="date"
                    value={hwDue}
                    onChange={(e) => setHwDue(e.target.value)}
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#0D2112]">
                  <input
                    type="checkbox"
                    checked={hwPublish}
                    onChange={(e) => setHwPublish(e.target.checked)}
                    className="accent-[#118A27]"
                  />
                  <span>Publish to Parent Portal on Public Website</span>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post Assignment</span>
                </button>
              </form>

              <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
                <h2 className="text-base font-semibold text-[#0D2112]">
                  Class Assignments ({homework.filter((h) => h.classId === currentClass.id).length})
                </h2>
                <div className="divide-y divide-[#D8E6DC]">
                  {homework
                    .filter((h) => h.classId === currentClass.id)
                    .map((h) => (
                      <div key={h.id} className="py-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-[#0D2112]">{h.title}</p>
                          <span className="text-xs font-mono text-[#118A27]">Due {h.dueDate}</span>
                        </div>
                        <p className="text-xs text-[#4E6554] mt-1">{h.description}</p>
                        <p className="text-[11px] text-[#4E6554] mt-1">
                          {h.subject} · {h.teacherName} · {h.publishedToWebsite ? 'Visible on Parent Portal' : 'Internal only'}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'register' && (
            <form
              onSubmit={handleQuickRegisterStudent}
              className="max-w-2xl rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-[#0D2112]">
                Register Student into {currentClass.name} {currentClass.arm}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Student Full Name</label>
                  <input
                    required
                    value={stuName}
                    onChange={(e) => setStuName(e.target.value)}
                    placeholder="Chisom Adeyemi"
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Gender</label>
                  <select
                    value={stuGender}
                    onChange={(e) => setStuGender(e.target.value as 'Male' | 'Female')}
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Parent / Guardian Name</label>
                  <input
                    required
                    value={stuParentName}
                    onChange={(e) => setStuParentName(e.target.value)}
                    placeholder="Mr. Tunde Adeyemi"
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Parent SMS Phone (Nigeria)</label>
                  <input
                    required
                    value={stuParentPhone}
                    onChange={(e) => setStuParentPhone(e.target.value)}
                    placeholder="08031234567"
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Parent Email (for Website Portal)</label>
                <input
                  type="email"
                  value={stuParentEmail}
                  onChange={(e) => setStuParentEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#0B4217] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
              >
                Register Student & Generate ID
              </button>
            </form>
          )}

          {tab === 'calendar' && (
            <div className="rounded-xl border border-[#D8E6DC] bg-white p-6">
              <h2 className="text-base font-semibold text-[#0D2112] mb-4">
                Institutional Academic Calendar ({settings?.activeSession || '2026/2027'})
              </h2>
              {calendarEvents.length === 0 ? (
                <p className="text-xs text-[#4E6554]">No academic calendar events scheduled yet.</p>
              ) : (
                <div className="divide-y divide-[#D8E6DC]">
                  {calendarEvents.map((ev) => (
                    <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#0D2112]">{ev.title}</p>
                        <p className="text-xs text-[#4E6554]">{ev.description}</p>
                      </div>
                      <span className="text-xs font-mono text-[#118A27] shrink-0">
                        {ev.startDate} · {ev.category}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
