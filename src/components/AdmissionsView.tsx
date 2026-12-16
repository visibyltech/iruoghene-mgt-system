import React, { useState } from 'react';
import { FileCheck2, UserPlus, CheckCircle2, XCircle, GraduationCap } from 'lucide-react';
import type { AdmissionApplication, SchoolClass, SchoolSettings, Student } from '../types/smis';
import { useAuth } from '../context/AuthContext';
import { createDocumentWithId, updateDocumentFields } from '../services/smisData';

interface AdmissionsViewProps {
  admissions: AdmissionApplication[];
  classes: SchoolClass[];
  students: Student[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const AdmissionsView: React.FC<AdmissionsViewProps> = ({
  admissions,
  classes,
  students,
  settings,
  onRefresh,
}) => {
  const { staffProfile, logAudit } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [applicantName, setApplicantName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Female');
  const [dob, setDob] = useState('2016-04-10');
  const [targetClassId, setTargetClassId] = useState(classes[0]?.id || '');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [interviewScore, setInterviewScore] = useState('78');

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === targetClassId) || classes[0];
    if (!cls || !applicantName.trim()) return;
    setBusy(true);
    try {
      const appNo = `IDS/APP/2026/${String(admissions.length + 1).padStart(4, '0')}`;
      const id = `adm_${Date.now()}`;
      await createDocumentWithId('admissions', id, {
        applicationNo: appNo,
        applicantName: applicantName.trim(),
        gender,
        dateOfBirth: dob,
        section: cls.section,
        targetClassId: cls.id,
        targetClassName: `${cls.name} ${cls.arm}`,
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
        parentEmail: parentEmail.trim().toLowerCase(),
        documentsSubmitted: ['Birth Certificate', 'Passport Photograph'],
        interviewScore: Number(interviewScore) || 0,
        status: 'pending',
        reviewedByName: staffProfile?.fullName || 'Admissions Registrar',
      });
      await logAudit('CREATED_ADMISSION_APP', 'admissions', id, `Registered applicant ${applicantName} (${appNo})`);
      setApplicantName('');
      setParentName('');
      setParentPhone('');
      setParentEmail('');
      setNotice(`Application ${appNo} submitted for ${applicantName}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (app: AdmissionApplication, status: 'reviewed' | 'approved' | 'rejected') => {
    setBusy(true);
    try {
      const admissionNumber =
        status === 'approved'
          ? app.admissionNumber || `IDS/ADM/2026/${String(students.length + admissions.length + 1).padStart(4, '0')}`
          : app.admissionNumber || '';
      await updateDocumentFields('admissions', app.id, {
        status,
        admissionNumber,
        reviewedByName: staffProfile?.fullName || 'Admissions Officer',
      });
      await logAudit(`ADMISSION_${status.toUpperCase()}`, 'admissions', app.id, `${app.applicantName} -> ${status}`);
      setNotice(`${app.applicantName} marked as ${status}${admissionNumber ? ` (${admissionNumber})` : ''}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollIntoStudents = async (app: AdmissionApplication) => {
    if (app.enrolledStudentId) return;
    setBusy(true);
    try {
      const cls = classes.find((c) => c.id === app.targetClassId) || classes[0];
      const studentIdNumber = `IDS/2026/${String(students.length + 1).padStart(4, '0')}`;
      const studentDocId = `stu_${Date.now()}`;
      const admNo = app.admissionNumber || `IDS/ADM/2026/${String(students.length + 1).padStart(4, '0')}`;
      const feeDefault = app.section === 'nursery' ? 115000 : app.section === 'primary' ? 150000 : 200000;

      await createDocumentWithId('students', studentDocId, {
        studentIdNumber,
        fullName: app.applicantName,
        section: app.section,
        classId: cls?.id || app.targetClassId || 'pri_1a',
        className: app.targetClassName,
        gender: app.gender,
        dateOfBirth: app.dateOfBirth || '2016-01-01',
        address: 'Nigeria',
        parentName: app.parentName,
        parentPhone: app.parentPhone,
        parentEmail: app.parentEmail || '',
        emergencyContact: `${app.parentName} (${app.parentPhone})`,
        medicalInfo: 'Cleared at admission',
        admissionNumber: admNo,
        classHistory: [`${settings?.activeSession || '2026/2027'}: ${app.targetClassName}`],
        feeBilled: feeDefault,
        feePaid: 0,
        scholarshipDiscount: 0,
        status: 'active',
        lastModifiedBy: staffProfile?.fullName || 'Admissions Sync',
      });

      await updateDocumentFields('admissions', app.id, {
        status: 'enrolled',
        admissionNumber: admNo,
        enrolledStudentId: studentDocId,
      });

      await logAudit(
        'ENROLLED_APPLICANT',
        'admissions',
        app.id,
        `Enrolled ${app.applicantName} into ${app.targetClassName} as ${studentIdNumber}`
      );
      setNotice(`Enrolled ${app.applicantName} into student master registry (${studentIdNumber}).`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0D2112]">Admissions & Enrolment Department</h1>
          <p className="text-xs text-[#4E6554] mt-1">
            Review applicants, verify documents, generate admission numbers, and synchronise approved candidates into student records
          </p>
        </div>
        <FileCheck2 className="w-5 h-5 text-[#118A27]" />
      </div>

      {notice && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217]">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleCreateApplication} className="lg:col-span-4 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#118A27]" />
            <span>Log New Applicant</span>
          </h2>
          <input required value={applicantName} onChange={(e) => setApplicantName(e.target.value)} placeholder="Applicant Full Name" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
          <div className="grid gap-3 grid-cols-2">
            <select value={gender} onChange={(e) => setGender(e.target.value as 'Male' | 'Female')} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              <option value="Female">Female</option>
              <option value="Male">Male</option>
            </select>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
          </div>
          <select value={targetClassId} onChange={(e) => setTargetClassId(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.arm} ({c.section})</option>
            ))}
          </select>
          <input required value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Parent / Guardian Name" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
          <input required value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="Parent Phone" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
          <input type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="Parent Email" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
          <input type="number" min={0} max={100} value={interviewScore} onChange={(e) => setInterviewScore(e.target.value)} placeholder="Assessment Score /100" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer">
            Submit Application
          </button>
        </form>

        <div className="lg:col-span-8 rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D8E6DC]">
            <h2 className="text-base font-semibold text-[#0D2112]">Applicant Review Queue ({admissions.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Applicant</th>
                  <th className="px-4 py-3 font-semibold">Target Class</th>
                  <th className="px-4 py-3 font-semibold text-right">Score</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E6DC]">
                {admissions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#4E6554]">
                      No admission applications recorded yet.
                    </td>
                  </tr>
                ) : (
                  admissions.map((app) => (
                    <tr key={app.id} className="hover:bg-[#F6FAF7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0D2112]">{app.applicantName}</p>
                        <p className="font-mono text-[11px] text-[#4E6554]">
                          {app.applicationNo} {app.admissionNumber ? `· ${app.admissionNumber}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">{app.targetClassName}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{app.interviewScore}%</td>
                      <td className="px-4 py-3 capitalize font-semibold text-[#0B4217]">{app.status}</td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {(app.status === 'pending' || app.status === 'reviewed') && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(app, 'approved')}
                              className="inline-flex items-center gap-1 rounded bg-[#118A27] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDecision(app, 'rejected')}
                              className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {app.status === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleEnrollIntoStudents(app)}
                            className="inline-flex items-center gap-1 rounded bg-[#0B4217] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            <GraduationCap className="w-3 h-3" />
                            <span>Enrol Student</span>
                          </button>
                        )}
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
