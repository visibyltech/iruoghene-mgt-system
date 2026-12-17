import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Globe, Printer, Send } from 'lucide-react';
import {
  type Assessment,
  type SchoolClass,
  type SchoolSettings,
  type Student,
  SCHOOL_LOGO_URL,
  SCHOOL_MOTTO,
  SCHOOL_NAME,
} from '../types/smis';
import { useAuth } from '../context/AuthContext';
import { callSecuredApi, createDocumentWithId, updateDocumentFields } from '../services/smisData';

const publicResultId = (studentIdNumber: string) => studentIdNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');

async function syncPublishedStudentResult(student: Student, allRows: Assessment[], publishingRows: Assessment[]) {
  if (!student.studentIdNumber) throw new Error(`Student ${student.fullName} has no unique Student ID.`);
  const publishedIds = new Set(publishingRows.map(row => row.id));
  const rows = allRows.filter(row => row.studentId === student.id && (row.status === 'published' || publishedIds.has(row.id)));
  const resultGroups = new Map<string, Assessment[]>();
  rows.forEach(row => {
    const key = `${row.session}__${row.term}`;
    resultGroups.set(key, [...(resultGroups.get(key) || []), row]);
  });
  const results = Array.from(resultGroups.entries()).map(([key, group]) => {
    const [session, term] = key.split('__');
    return {
      session,
      term,
      subjects: group.map(row => ({
        subject: row.subject, ca1: row.ca1, ca2: row.ca2, exam: row.exam,
        total: row.total, grade: row.grade, remark: row.remark || row.teacherComment || '',
      })),
    };
  });
  await createDocumentWithId('public_results', publicResultId(student.studentIdNumber), {
    published: true,
    studentIdNumber: student.studentIdNumber,
    studentName: student.fullName,
    className: student.className,
    results,
    updatedByUid: '',
  }, false);
}

interface ExaminationsViewProps {
  assessments: Assessment[];
  students: Student[];
  classes: SchoolClass[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const ExaminationsView: React.FC<ExaminationsViewProps> = ({
  assessments,
  students,
  classes,
  settings,
  onRefresh,
}) => {
  const { staffProfile, isSuperAdmin, logAudit } = useAuth();
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | Assessment['status']>('all');
  const [reportStudentId, setReportStudentId] = useState(students[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const canApprove = isSuperAdmin || Boolean(staffProfile?.permissions?.approve);
  const canPublish = isSuperAdmin || Boolean(staffProfile?.permissions?.publish);

  const filtered = useMemo(() => {
    return assessments.filter((a) => {
      const matchClass = selectedClassId === 'all' || a.classId === selectedClassId;
      const matchStatus = statusFilter === 'all' || a.status === statusFilter;
      return matchClass && matchStatus;
    });
  }, [assessments, selectedClassId, statusFilter]);

  const classAverage = useMemo(() => {
    if (filtered.length === 0) return 0;
    return Math.round(
      filtered.reduce((sum, a) => sum + (a.total || 0), 0) / filtered.length
    );
  }, [filtered]);

  const passMark = settings?.promotionPassMark ?? 50;

  const updateAssessmentStatus = async (
    assessment: Assessment,
    newStatus: 'approved' | 'published'
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      await updateDocumentFields('assessments', assessment.id, {
        status: newStatus,
        approvedByUid: staffProfile?.uid || '',
      });
      if (newStatus === 'published') {
        const student = students.find((s) => s.id === assessment.studentId);
        if (student) await syncPublishedStudentResult(student, assessments, [assessment]);
      }

      await logAudit(
        newStatus === 'approved' ? 'APPROVED_RESULT' : 'PUBLISHED_RESULT',
        'assessments',
        assessment.id,
        `${newStatus.toUpperCase()} ${assessment.studentName} (${assessment.subject}: ${assessment.total})`
      );

      if (newStatus === 'published' && settings?.smsAutoResults) {
        const stu = students.find((s) => s.id === assessment.studentId);
        if (stu?.parentPhone) {
          const msg = `Iruoghene Demonstration School: ${stu.fullName}'s ${assessment.term} ${assessment.subject} result is now published on the parent portal. In God We Grow.`;
          const dedupKey = `res_${assessment.term}_${assessment.id}`;
          const smsRes = await callSecuredApi<{ provider?: string; costNaira?: number }>('/api/sms/send', {
            method: 'POST',
            body: JSON.stringify({ to: stu.parentPhone, message: msg, dedupKey }),
          });
          await createDocumentWithId(
            'sms_logs',
            `sms_${Date.now()}_${stu.id.slice(0, 5)}`,
            {
              recipientPhone: stu.parentPhone,
              recipientName: stu.parentName,
              studentId: stu.id,
              eventType: 'results_published',
              message: msg,
              provider: smsRes.data.provider || settings.smsProvider,
              status: smsRes.ok ? 'sent' : 'unconfigured',
              costNaira: smsRes.data.costNaira || 0,
              dedupKey,
              sentByUid: staffProfile?.uid || '',
            },
            false
          );
        }
      }

      setNotice(`Assessment marked as ${newStatus}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleBulkPublishApproved = async () => {
    const approvedRows = filtered.filter((a) => a.status === 'approved');
    if (approvedRows.length === 0) return;
    setBusy(true);
    try {
      for (const row of approvedRows) {
        await updateDocumentFields('assessments', row.id, {
          status: 'published',
          approvedByUid: staffProfile?.uid || '',
        });
      }
      const studentIds = Array.from(new Set(approvedRows.map(row => row.studentId)));
      for (const studentId of studentIds) {
        const student = students.find(s => s.id === studentId);
        if (student) await syncPublishedStudentResult(student, assessments, approvedRows.filter(row => row.studentId === studentId));
      }
      await logAudit(
        'BULK_PUBLISHED_RESULTS',
        'assessments',
        selectedClassId,
        `Published ${approvedRows.length} approved results to Parent Portal`
      );
      setNotice(`Published ${approvedRows.length} approved results to the Public Website Parent Portal.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const reportStudent = students.find((s) => s.id === reportStudentId) || students[0] || null;
  const studentReportRows = reportStudent
    ? assessments.filter((a) => a.studentId === reportStudent.id)
    : [];
  const studentAvg =
    studentReportRows.length > 0
      ? Math.round(
          studentReportRows.reduce((s, r) => s + r.total, 0) / studentReportRows.length
        )
      : 0;

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0D2112]">
            Examinations, Moderation & Result Publication
          </h1>
          <p className="text-xs text-[#4E6554] mt-1">
            Review teacher-submitted scores across Nursery, Primary & Secondary · Parents only see published results
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-lg border border-[#D8E6DC] bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.arm}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | Assessment['status'])}
            className="rounded-lg border border-[#D8E6DC] bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted for Review</option>
            <option value="approved">Approved</option>
            <option value="published">Published to Parents</option>
          </select>

          {canPublish && (
            <button
              type="button"
              disabled={busy}
              onClick={handleBulkPublishApproved}
              className="flex items-center gap-1.5 rounded-lg bg-[#0B4217] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Publish Approved Results</span>
            </button>
          )}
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

      {/* Grading Scale & Class Average Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#D8E6DC] bg-white p-4">
          <p className="text-xs text-[#4E6554]">Filtered Class Average</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0B4217]">
            {classAverage}%
          </p>
        </div>
        <div className="rounded-xl border border-[#D8E6DC] bg-white p-4">
          <p className="text-xs text-[#4E6554]">Promotion Pass Threshold</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0D2112]">
            {passMark}%
          </p>
        </div>
        <div className="rounded-xl border border-[#D8E6DC] bg-white p-4">
          <p className="text-xs text-[#4E6554]">Section Grading Structures</p>
          <p className="mt-1 text-xs font-medium text-[#0D2112]">
            Nursery: E/M/D/N · Primary: A–F · Secondary: A1–F9
          </p>
        </div>
      </div>

      {/* Results Moderation Table */}
      <div className="rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
              <tr>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Subject · Term</th>
                <th className="px-4 py-3 font-semibold text-right">CA1 / CA2 / Exam</th>
                <th className="px-4 py-3 font-semibold text-right">Total & Grade</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Exam Dept Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8E6DC]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#4E6554]">
                    No assessment records match this filter. Teachers can enter scores in the Teacher & Class Portal.
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F6FAF7]">
                    <td className="px-4 py-3 font-semibold text-[#0D2112]">{a.studentName}</td>
                    <td className="px-4 py-3 text-[#4E6554]">
                      {a.subject} · {a.term}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {a.ca1} / {a.ca2} / {a.exam}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#0B4217]">
                      {a.total} ({a.grade})
                    </td>
                    <td className="px-4 py-3 capitalize font-semibold">
                      <span
                        className={
                          a.status === 'published'
                            ? 'text-[#118A27]'
                            : a.status === 'approved'
                              ? 'text-[#0B4217]'
                              : 'text-amber-700'
                        }
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {canApprove && a.status === 'submitted' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateAssessmentStatus(a, 'approved')}
                          className="inline-flex items-center gap-1 rounded border border-[#118A27] px-2.5 py-1 text-xs font-semibold text-[#118A27] hover:bg-[#EDF5EF] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      )}
                      {canPublish && a.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateAssessmentStatus(a, 'published')}
                          className="inline-flex items-center gap-1 rounded bg-[#0B4217] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Publish</span>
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

      {/* Official Report Card Generator */}
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#118A27]" />
            <h2 className="text-base font-semibold text-[#0D2112]">
              Official Terminal Report Card & Transcript Preview
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reportStudent?.id || ''}
              onChange={(e) => setReportStudentId(e.target.value)}
              className="rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs bg-white"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-[#0B4217] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report Card</span>
            </button>
          </div>
        </div>

        {reportStudent && (
          <div className="rounded-xl border border-[#D8E6DC] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D8E6DC] pb-4">
              <div className="flex items-center gap-4">
                <img
                  src={SCHOOL_LOGO_URL}
                  alt={SCHOOL_NAME}
                  className="h-14 w-14 rounded-full object-contain border border-[#D8E6DC]"
                />
                <div>
                  <h3 className="text-lg font-bold text-[#0B4217]">{SCHOOL_NAME}, NIGERIA</h3>
                  <p className="text-xs font-semibold text-[#118A27]">{SCHOOL_MOTTO}</p>
                  <p className="text-xs text-[#4E6554]">
                    {settings?.activeSession || '2026/2027'} Academic Session · {settings?.activeTerm || 'First Term'} Report Card
                  </p>
                </div>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold text-[#0D2112]">{reportStudent.fullName}</p>
                <p className="font-mono text-[#4E6554]">{reportStudent.studentIdNumber}</p>
                <p className="text-[#4E6554]">{reportStudent.className} · Average: <strong className="text-[#0B4217]">{studentAvg}%</strong></p>
              </div>
            </div>

            {studentReportRows.length === 0 ? (
              <p className="text-xs text-[#4E6554]">No subject assessments recorded for {reportStudent.fullName} yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8E6DC] text-[#4E6554]">
                    <th className="py-2">Subject</th>
                    <th className="py-2 text-right">CA1 (20)</th>
                    <th className="py-2 text-right">CA2 (20)</th>
                    <th className="py-2 text-right">Exam (60)</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2 text-right">Grade</th>
                    <th className="py-2 pl-4">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E6DC]">
                  {studentReportRows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 font-medium text-[#0D2112]">{r.subject}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{r.ca1}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{r.ca2}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{r.exam}</td>
                      <td className="py-2 text-right font-mono font-bold tabular-nums">{r.total}</td>
                      <td className="py-2 text-right font-mono font-semibold text-[#0B4217]">{r.grade}</td>
                      <td className="py-2 pl-4 text-[#4E6554]">{r.teacherComment || r.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div className="border-t border-[#D8E6DC] pt-3 flex items-center justify-between text-xs text-[#4E6554]">
              <span>
                Promotion Status:{' '}
                <strong className={studentAvg >= passMark ? 'text-[#118A27]' : 'text-amber-700'}>
                  {studentAvg >= passMark ? 'PROMOTED / GOOD STANDING' : 'ACADEMIC SUPPORT ADVISED'}
                </strong>
              </span>
              <span>Authorised by Examinations Department</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
