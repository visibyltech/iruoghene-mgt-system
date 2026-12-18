import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  ArrowUpRight,
  Printer,
  GraduationCap,
  X,
} from 'lucide-react';
import {
  formatNaira,
  type Assessment,
  type AttendanceRecord,
  type DisciplineRecord,
  type FinancialTransaction,
  type SchoolClass,
  type SchoolSection,
  type SchoolSettings,
  type Student,
  SCHOOL_LOGO_URL,
  SCHOOL_MOTTO,
  SCHOOL_NAME,
} from '../types/smis';
import { useAuth } from '../context/AuthContext';
import { createDocumentWithId, updateDocumentFields } from '../services/smisData';

interface StudentManagementViewProps {
  students: Student[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  assessments: Assessment[];
  discipline: DisciplineRecord[];
  transactions: FinancialTransaction[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const StudentManagementView: React.FC<StudentManagementViewProps> = ({
  students,
  classes,
  attendance,
  assessments,
  discipline,
  transactions,
  settings,
  onRefresh,
}) => {
  const { staffProfile, logAudit } = useAuth();
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<'all' | SchoolSection>('all');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [promoteTargetClassId, setPromoteTargetClassId] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // New student fields
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [dob, setDob] = useState('2015-05-12');
  const [classId, setClassId] = useState(classes[0]?.id || '');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [medicalInfo, setMedicalInfo] = useState('No allergies');
  const [address, setAddress] = useState('');
  const [scholarshipDiscount, setScholarshipDiscount] = useState('0');

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesSection = sectionFilter === 'all' || s.section === sectionFilter;
      const q = search.toLowerCase();
      const matchesQuery =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.studentIdNumber.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q);
      return matchesSection && matchesQuery;
    });
  }, [students, sectionFilter, search]);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === classId) || classes[0];
    if (!cls || !fullName.trim()) return;
    setBusy(true);
    try {
      const year = new Date().getFullYear();
      const studentIdNumber = `IDS/${year}/${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
      const idx = students.length + 1;
      const id = `stu_${Date.now()}`;
      const defaultFee = cls.section === 'nursery' ? 115000 : cls.section === 'primary' ? 150000 : 200000;

      await createDocumentWithId('students', id, {
        studentIdNumber,
        fullName: fullName.trim(),
        section: cls.section,
        classId: cls.id,
        className: `${cls.name} ${cls.arm}`,
        gender,
        dateOfBirth: dob,
        address: address.trim() || 'Nigeria',
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
        parentEmail: parentEmail.trim().toLowerCase(),
        emergencyContact: emergencyContact.trim() || `${parentName.trim()} (${parentPhone.trim()})`,
        medicalInfo: medicalInfo.trim() || 'Normal',
        admissionNumber: `IDS/ADM/${String(idx).padStart(4, '0')}`,
        classHistory: [`${settings?.activeSession || '2026/2027'}: ${cls.name} ${cls.arm}`],
        feeBilled: defaultFee,
        feePaid: 0,
        scholarshipDiscount: Number(scholarshipDiscount) || 0,
        status: 'active',
        lastModifiedBy: staffProfile?.fullName || 'Staff',
      });
      await logAudit('CREATED_STUDENT', 'students', id, `Registered student ${fullName} (${studentIdNumber})`);
      setFullName('');
      setParentName('');
      setParentPhone('');
      setParentEmail('');
      setShowNewForm(false);
      setFeedback(`Student ${fullName} registered with ID ${studentIdNumber}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteStudent = async () => {
    if (!selectedStudent || !promoteTargetClassId) return;
    const nextClass = classes.find((c) => c.id === promoteTargetClassId);
    if (!nextClass) return;
    setBusy(true);
    try {
      const historyEntry = `${settings?.activeSession || '2026/2027'} Promoted -> ${nextClass.name} ${nextClass.arm}`;
      const updatedHistory = [...(selectedStudent.classHistory || []), historyEntry].slice(-20);
      await updateDocumentFields('students', selectedStudent.id, {
        section: nextClass.section,
        classId: nextClass.id,
        className: `${nextClass.name} ${nextClass.arm}`,
        classHistory: updatedHistory,
        lastModifiedBy: staffProfile?.fullName || 'Admin',
      });
      await logAudit(
        'PROMOTED_STUDENT',
        'students',
        selectedStudent.id,
        `Promoted ${selectedStudent.fullName} from ${selectedStudent.className} to ${nextClass.name} ${nextClass.arm}`
      );
      setFeedback(`Promoted ${selectedStudent.fullName} to ${nextClass.name} ${nextClass.arm}.`);
      setSelectedStudent(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0D2112]">Student Master Registry</h1>
          <p className="text-xs text-[#4E6554] mt-1">
            Unique student IDs, biodata, parent & emergency contacts, medical history, promotions & dossiers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#4E6554] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, parent..."
              className="rounded-lg border border-[#D8E6DC] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value as 'all' | SchoolSection)}
            className="rounded-lg border border-[#D8E6DC] bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Sections</option>
            <option value="nursery">Nursery</option>
            <option value="primary">Primary</option>
            <option value="secondary">Secondary</option>
          </select>
          <button
            type="button"
            onClick={() => setShowNewForm(!showNewForm)}
            className="flex items-center gap-1.5 rounded-lg bg-[#0B4217] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register Student</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={handleCreateStudent}
          className="rounded-xl border border-[#118A27] bg-white p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0D2112]">New Student Enrolment Record</h2>
            <button type="button" onClick={() => setShowNewForm(false)} className="text-xs text-[#4E6554] cursor-pointer">
              Close
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Student Full Name" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name} {c.arm} ({c.section})</option>
              ))}
            </select>
            <select value={gender} onChange={(e) => setGender(e.target.value as 'Male' | 'Female')} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              <option value="Female">Female</option>
              <option value="Male">Male</option>
            </select>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input required value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Parent / Guardian Full Name" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input required value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="Parent SMS Phone (080...)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="Parent Email (for Public Website Portal)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Emergency Contact & Phone" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={medicalInfo} onChange={(e) => setMedicalInfo(e.target.value)} placeholder="Medical Notes / Allergies" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Residential Address" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs sm:col-span-2" />
            <input type="number" value={scholarshipDiscount} onChange={(e) => setScholarshipDiscount(e.target.value)} placeholder="Scholarship Discount (₦)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
          </div>
          <button type="submit" disabled={busy} className="rounded-lg bg-[#0B4217] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer">
            Save Student Profile
          </button>
        </form>
      )}

      {/* Class directory stays visible in the Full Student Register, including empty classes. */}
      <section className="rounded-xl border border-[#D8E6DC] bg-white p-5">
        <div className="mb-4"><h2 className="text-lg font-bold text-[#0D2112]">Classes & student directory</h2><p className="mt-1 text-xs text-[#4E6554]">Every configured class is listed below, including classes with no enrolled students yet.</p></div>
        {classes.length === 0 ? <p className="rounded-lg bg-[#F6FAF7] p-4 text-sm text-[#4E6554]">No class records are available. Use School Setup → Classes to add them.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{classes.map((cls) => { const count = students.filter((stu) => stu.classId === cls.id && stu.status !== 'withdrawn').length; return <div key={cls.id} className="rounded-xl border border-[#D8E6DC] bg-[#F8FBF9] p-4"><div className="flex items-start justify-between gap-2"><GraduationCap className="h-5 w-5 text-emerald-700"/><span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-emerald-800">{count} students</span></div><p className="mt-3 font-bold text-[#0D2112]">{cls.name} {cls.arm}</p><p className="mt-1 text-[11px] capitalize text-[#64816C]">{cls.section} section</p></div>;})}</div>}
      </section>

      {/* Registry Table */}
      <div className="rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
              <tr>
                <th className="px-4 py-3 font-semibold">Student ID & Name</th>
                <th className="px-4 py-3 font-semibold">Section & Class</th>
                <th className="px-4 py-3 font-semibold">Parent & SMS Contact</th>
                <th className="px-4 py-3 font-semibold text-right">Fee Balance</th>
                <th className="px-4 py-3 font-semibold text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8E6DC]">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#4E6554]">
                    No students match your search filter.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => {
                  const netBilled = Math.max(0, (stu.feeBilled || 0) - (stu.scholarshipDiscount || 0));
                  const balance = Math.max(0, netBilled - (stu.feePaid || 0));
                  return (
                    <tr key={stu.id} className="hover:bg-[#F6FAF7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0D2112]">{stu.fullName}</p>
                        <p className="font-mono text-[11px] text-[#118A27]">
                          {stu.studentIdNumber} · {stu.gender}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0D2112]">{stu.className}</p>
                        <p className="text-[11px] capitalize text-[#4E6554]">{stu.section}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[#0D2112]">{stu.parentName}</p>
                        <p className="font-mono text-[11px] text-[#4E6554]">{stu.parentPhone}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        <span className={balance > 0 ? 'text-amber-700' : 'text-[#118A27]'}>
                          {formatNaira(balance)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudent(stu);
                            setPromoteTargetClassId(classes.find((c) => c.id !== stu.classId)?.id || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D8E6DC] px-2.5 py-1.5 text-xs font-semibold text-[#0B4217] hover:bg-[#EDF5EF] cursor-pointer"
                        >
                          <span>Open Dossier</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Student Dossier Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl border border-[#D8E6DC] bg-white p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#D8E6DC] pb-4">
              <div className="flex items-center gap-4">
                <img
                  src={SCHOOL_LOGO_URL}
                  alt={SCHOOL_NAME}
                  className="h-12 w-12 rounded-full object-contain border border-[#D8E6DC]"
                />
                <div>
                  <p className="text-xs font-semibold text-[#118A27]">
                    {SCHOOL_NAME} · {SCHOOL_MOTTO}
                  </p>
                  <h2 className="text-xl font-bold text-[#0D2112]">{selectedStudent.fullName}</h2>
                  <p className="text-xs font-mono text-[#4E6554]">
                    {selectedStudent.studentIdNumber} · {selectedStudent.className} · Admission {selectedStudent.admissionNumber}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-semibold text-[#0B4217] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="rounded-lg p-1.5 text-[#4E6554] hover:bg-[#F6FAF7] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-xl bg-[#F6FAF7] p-4 space-y-1.5">
                <p className="font-semibold text-[#0B4217]">Biodata & Medical Information</p>
                <p>Gender: {selectedStudent.gender} · DOB: {selectedStudent.dateOfBirth}</p>
                <p>Address: {selectedStudent.address}</p>
                <p>Medical: {selectedStudent.medicalInfo}</p>
                <p>Last Modified By: {selectedStudent.lastModifiedBy}</p>
              </div>
              <div className="rounded-xl bg-[#F6FAF7] p-4 space-y-1.5">
                <p className="font-semibold text-[#0B4217]">Parent & Emergency Contacts</p>
                <p>Guardian: {selectedStudent.parentName}</p>
                <p className="font-mono">Phone: {selectedStudent.parentPhone}</p>
                <p>Email: {selectedStudent.parentEmail || 'Not linked'}</p>
                <p>Emergency: {selectedStudent.emergencyContact}</p>
              </div>
            </div>

            {/* Class History & Promotion */}
            <div className="rounded-xl border border-[#D8E6DC] p-4 space-y-3 no-print">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0D2112]">
                <GraduationCap className="w-4 h-4 text-[#118A27]" />
                <span>Class Promotion & Academic Session History</span>
              </div>
              <p className="text-xs text-[#4E6554]">
                History: {(selectedStudent.classHistory || []).join(' → ') || selectedStudent.className}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={promoteTargetClassId}
                  onChange={(e) => setPromoteTargetClassId(e.target.value)}
                  className="rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} {c.arm} ({c.section})</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !promoteTargetClassId}
                  onClick={handlePromoteStudent}
                  className="rounded-lg bg-[#0B4217] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
                >
                  Promote to Selected Class
                </button>
              </div>
            </div>

            {/* Academic, Attendance, Discipline & Fee Summaries */}
            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-[#D8E6DC] p-4">
                <p className="font-semibold text-[#0D2112] mb-2">
                  Assessment Records ({assessments.filter((a) => a.studentId === selectedStudent.id).length})
                </p>
                {assessments
                  .filter((a) => a.studentId === selectedStudent.id)
                  .slice(0, 6)
                  .map((a) => (
                    <div key={a.id} className="flex justify-between py-1 border-b border-[#D8E6DC]/60">
                      <span>{a.subject} ({a.status})</span>
                      <span className="font-mono font-semibold">{a.total}/100 ({a.grade})</span>
                    </div>
                  ))}
              </div>

              <div className="rounded-xl border border-[#D8E6DC] p-4">
                <p className="font-semibold text-[#0D2112] mb-2">
                  Payment & Attendance Summary
                </p>
                <p className="text-[#4E6554] mb-2">
                  Attendance logs: {attendance.filter((a) => a.studentId === selectedStudent.id).length} ·
                  Discipline logs: {discipline.filter((d) => d.studentId === selectedStudent.id).length}
                </p>
                {transactions
                  .filter((t) => t.studentId === selectedStudent.id)
                  .slice(0, 5)
                  .map((t) => (
                    <div key={t.id} className="flex justify-between py-1 border-b border-[#D8E6DC]/60">
                      <span className="font-mono">{t.reference}</span>
                      <span className="font-mono font-semibold">{formatNaira(t.amount)} ({t.status})</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
