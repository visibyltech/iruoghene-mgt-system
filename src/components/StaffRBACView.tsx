import React, { useState } from 'react';
import { Shield, UserPlus, Building2, Check, Save, Trash2 } from 'lucide-react';
import {
  ROLE_PERMISSION_PRESETS,
  type Department,
  type PermissionSet,
  type SchoolClass,
  type SchoolSection,
  type StaffInvite,
  type TeacherSignupRequest,
  type StaffProfile,
  type StaffRole,
} from '../types/smis';
import { INITIAL_CLASSES } from '../services/smisData';
import {
  createDocumentWithId,
  deleteDocumentById,
  updateDocumentFields,
  upsertDocument,
} from '../services/smisData';
import { useAuth } from '../context/AuthContext';

interface StaffRBACViewProps {
  departments: Department[];
  staffList: StaffProfile[];
  staffInvites: StaffInvite[];
  staffInviteLoadError?: string | null;
  teacherRequests: TeacherSignupRequest[];
  classes: SchoolClass[];
  onRefresh: () => Promise<void>;
}

const PERMISSION_KEYS: (keyof PermissionSet)[] = [
  'view',
  'create',
  'edit',
  'approve',
  'publish',
  'export',
  'delete',
];

const ROLE_OPTIONS: { value: StaffRole; label: string }[] = [
  { value: 'admin', label: 'School Administrator' },
  { value: 'teacher', label: 'Classroom / Subject Teacher' },
  { value: 'bursar', label: 'Finance & Bursar Officer' },
  { value: 'exam_officer', label: 'Examinations Officer' },
  { value: 'admissions_officer', label: 'Admissions Registrar' },
  { value: 'hr_officer', label: 'HR & Payroll Officer' },
  { value: 'welfare_officer', label: 'Student Affairs & Welfare' },
  { value: 'librarian', label: 'School Librarian' },
  { value: 'transport_officer', label: 'Transport Coordinator' },
  { value: 'operations_officer', label: 'Inventory & Operations' },
  { value: 'super_admin', label: 'Co-Super Admin' },
];

export const StaffRBACView: React.FC<StaffRBACViewProps> = ({
  departments,
  staffList,
  staffInvites,
  staffInviteLoadError,
  teacherRequests,
  classes,
  onRefresh,
}) => {
  const { isSuperAdmin, logAudit, staffProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'staff' | 'requests' | 'invites' | 'departments'>('staff');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [onboardingLink, setOnboardingLink] = useState<string | null>(null);
  const [requestClassSelections, setRequestClassSelections] = useState<Record<string, string[]>>({});

  // New Staff Invite Form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteStaffNo, setInviteStaffNo] = useState(`IDS/STF/${String(staffList.length + staffInvites.length + 1).padStart(3, '0')}`);
  const [inviteDept, setInviteDept] = useState(departments[0]?.id || 'dept_academic');
  const [inviteRole, setInviteRole] = useState<StaffRole>('teacher');
  const [inviteSection, setInviteSection] = useState<'all' | SchoolSection>('primary');
  const [inviteClasses, setInviteClasses] = useState<string[]>([]);
  const [classDrawerOpen, setClassDrawerOpen] = useState(false);
  const availableClasses = classes.length ? classes : INITIAL_CLASSES as SchoolClass[];
  const [inviteSubjects, setInviteSubjects] = useState('Mathematics, English Language');
  const [inviteSalary, setInviteSalary] = useState('120000');
  const [invitePerms, setInvitePerms] = useState<PermissionSet>(ROLE_PERMISSION_PRESETS.teacher);

  // New Department Form
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptHead, setDeptHead] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  // Editing existing staff
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);

  const handleRoleChange = (role: StaffRole) => {
    setInviteRole(role);
    setInvitePerms({ ...ROLE_PERMISSION_PRESETS[role] });
  };

  const handleTeacherRequestReview = async (request: TeacherSignupRequest, decision: 'approved' | 'rejected') => {
    if (!isSuperAdmin || !staffProfile) return;
    setBusy(true); setFeedback(null);
    try {
      if (decision === 'approved') {
        const assignedClasses = requestClassSelections[request.uid] || [];
        if (assignedClasses.length === 0) { setFeedback('Select at least one class before approving this teacher.'); return; }
        const chosen = classes.filter(cls => assignedClasses.includes(cls.id));
        const section = chosen.length && chosen.every(cls => cls.section === chosen[0].section) ? chosen[0].section : 'all';
        const subjects = Array.from(new Set(chosen.flatMap(cls => cls.subjects || [])));
        const staffNumber = `IDS/STF/${String(staffList.length + 1).padStart(3, '0')}`;
        await createDocumentWithId('staff', request.uid, {
          uid: request.uid, email: request.email.toLowerCase(), fullName: request.fullName,
          staffNumber, phone: request.phone, photoUrl: '', departmentId: departments.find(d => /academic/i.test(d.name))?.id || 'dept_academic',
          role: 'teacher', assignedSection: section, assignedClasses, assignedSubjects: subjects,
          permissions: { ...ROLE_PERMISSION_PRESETS.teacher }, salaryBasic: 0, status: 'active',
        });
      }
      await updateDocumentFields('staff_requests', request.uid, { status: decision, reviewedByUid: staffProfile.uid });
      await logAudit(decision === 'approved' ? 'APPROVED_TEACHER_SIGNUP' : 'REJECTED_TEACHER_SIGNUP', 'staff_requests', request.uid, `${decision} teacher access request for ${request.fullName}`);
      setFeedback(decision === 'approved' ? `Approved ${request.fullName}; their staff profile and selected class access are active.` : `Rejected teacher registration for ${request.fullName}.`);
      await onRefresh();
    } finally { setBusy(false); }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailClean = inviteEmail.trim().toLowerCase();
    if (!emailClean || !inviteName.trim()) return;
    if (inviteRole === 'teacher' && inviteClasses.length !== 1) {
      setFeedback('For a classroom teacher, select exactly one specific class (for example JSS 1 A or JSS 1 B) before generating the sign-in link.');
      return;
    }
    const assignedClassLabel = availableClasses.filter(cls => inviteClasses.includes(cls.id)).map(cls => `${cls.name} ${cls.arm}`).join(', ');
    setBusy(true);
    setFeedback(null);
    try {
      await createDocumentWithId(
        'staff_invites',
        emailClean,
        {
          email: emailClean,
          fullName: inviteName.trim(),
          staffNumber: inviteStaffNo.trim(),
          phone: invitePhone.trim(),
          departmentId: inviteDept,
          role: inviteRole,
          assignedSection: inviteRole === 'teacher' && inviteClasses.length ? availableClasses.find(cls => cls.id === inviteClasses[0])?.section || inviteSection : inviteSection,
          assignedClasses: inviteClasses,
          assignedSubjects: inviteSubjects
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          permissions: invitePerms,
          salaryBasic: Number(inviteSalary) || 0,
          status: 'pending',
        },
        false
      );
      await logAudit(
        'AUTHORISED_STAFF_INVITE',
        'staff_invites',
        emailClean,
        `Authorised ${inviteName} (${inviteRole}) in ${inviteDept}`
      );
      setInviteEmail('');
      setInviteName('');
      setInvitePhone('');
      setInviteClasses([]);
      const link = `${window.location.origin}${window.location.pathname}?staffInvite=${encodeURIComponent(emailClean)}`;
      setOnboardingLink(link);
      setFeedback(`Staff profile created for ${inviteName.trim()} with ${assignedClassLabel || 'the selected staff permissions'}. Send the generated link below so they can create a password and sign in.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStaffEdit = async () => {
    if (!editingStaff) return;
    setBusy(true);
    setFeedback(null);
    try {
      await updateDocumentFields('staff', editingStaff.id, {
        fullName: editingStaff.fullName,
        departmentId: editingStaff.departmentId,
        role: editingStaff.role,
        assignedSection: editingStaff.assignedSection,
        assignedClasses: editingStaff.assignedClasses,
        assignedSubjects: editingStaff.assignedSubjects,
        permissions: editingStaff.permissions,
        salaryBasic: editingStaff.salaryBasic,
        status: editingStaff.status,
      });
      await logAudit(
        'UPDATED_STAFF_RBAC',
        'staff',
        editingStaff.id,
        `Updated role (${editingStaff.role}) & permissions for ${editingStaff.fullName}`
      );
      setFeedback(`Saved updated access controls for ${editingStaff.fullName}.`);
      setEditingStaff(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = deptCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!deptName.trim() || !code) return;
    setBusy(true);
    try {
      const id = `dept_${code.toLowerCase()}`;
      await upsertDocument('departments', id, {
        name: deptName.trim(),
        code,
        headName: deptHead.trim() || 'Assigned Officer',
        description: deptDesc.trim() || 'Institutional operational department',
        status: 'active',
      });
      await logAudit('CREATED_DEPARTMENT', 'departments', id, `Created department ${deptName} (${code})`);
      setDeptName('');
      setDeptCode('');
      setDeptHead('');
      setDeptDesc('');
      setFeedback(`Department "${deptName}" created.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvite = async (email: string) => {
    setBusy(true);
    try {
      await deleteDocumentById('staff_invites', email);
      await logAudit('REVOKED_STAFF_INVITE', 'staff_invites', email, `Removed staff invite ${email}`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#D8E6DC] bg-white p-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-[#0D2112]">
            Super Admin Governance, Departments & RBAC
          </h1>
          <p className="text-xs text-[#4E6554] mt-1">
            Create departments, onboard authorised staff accounts, assign classes, and configure granular permissions.
          </p>
          <button type="button" onClick={() => setActiveTab('invites')} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#0B4217] px-4 py-2.5 text-xs font-bold text-white shadow-sm">
            <UserPlus className="h-4 w-4" /> Create Teacher Profile & Generate Sign-In Link
          </button>
        </div>

        <div className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#EDF5EF] p-1 touch-pan-x">
          {[
            { id: 'staff', label: `Active Staff (${staffList.length})` },
            { id: 'requests', label: `Teacher Requests (${teacherRequests.filter(r => r.status === 'pending').length})` },
            { id: 'invites', label: `Authorised Onboarding (${staffInvites.length})` },
            { id: 'departments', label: `Departments (${departments.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-[#0B4217] shadow-xs'
                  : 'text-[#4E6554] hover:text-[#0D2112]'
              }`}
            >
              {tab.label}
            </button>
          ))}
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

      {onboardingLink && <section className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2"><h2 className="text-sm font-bold text-[#0B4217]">Generated staff sign-in / password setup link</h2><p className="text-xs text-[#4E6554]">Send this link to the staff member you just authorised. They must use the exact invited email address to create their password. Keep this link private.</p><input readOnly value={onboardingLink} className="w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs"/><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { void navigator.clipboard?.writeText(onboardingLink).then(() => setFeedback('Onboarding link copied. Send it to the invited staff member.')).catch(() => setFeedback('Select and copy the onboarding link from the field above.')); }} className="rounded-lg bg-[#0B4217] px-4 py-2 text-xs font-bold text-white">Copy link</button><a href={onboardingLink} className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-[#0B4217]">Open setup page</a></div></section>}

      {activeTab === 'staff' && (
        <div className="space-y-4">
          {staffInviteLoadError && <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800"><strong>Could not load invited staff records.</strong><p className="mt-1">{staffInviteLoadError}</p><p className="mt-1">This is a Firestore read/permission issue, not an empty staff list. Check the browser console and deployed Firestore rules.</p></div>}
          {staffInvites.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="text-sm font-bold text-amber-950">Authorised staff awaiting account activation ({staffInvites.length})</h2>
              <p className="mt-1 text-xs text-amber-800">Profile information is saved. These staff members will appear in the Active Staff table after they create their password through their invitation link.</p>
              <div className="mt-3 divide-y divide-amber-200">
                {staffInvites.map((inv) => (
                  <div key={inv.id} className="py-3">
                    <p className="text-sm font-semibold text-amber-950">{inv.fullName}</p>
                    <p className="text-xs text-amber-800">{inv.email} · {inv.staffNumber} · {inv.role.replace('_', ' ')} · Awaiting activation</p>
                    <p className="text-xs text-amber-800">Phone: {inv.phone || 'Not provided'} · Department: {departments.find(d => d.id === inv.departmentId)?.name || inv.departmentId}</p>
                    <p className="text-xs text-amber-800">Class: {inv.assignedClasses?.map(cid => classes.find(cls => cls.id === cid)?.name || cid).join(', ') || 'Not assigned'}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          <div className="rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Staff Member</th>
                    <th className="px-4 py-3 font-semibold">Department & Role</th>
                    <th className="px-4 py-3 font-semibold">Assigned Classes</th>
                    <th className="px-4 py-3 font-semibold">Granular Permissions</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E6DC]">
                  {staffList.map((staff) => {
                    const dept = departments.find((d) => d.id === staff.departmentId);
                    const activePerms = PERMISSION_KEYS.filter((k) => staff.permissions?.[k]);
                    return (
                      <tr key={staff.id} className="hover:bg-[#F6FAF7]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0D2112]">{staff.fullName}</p>
                          <p className="text-[11px] text-[#4E6554] font-mono">
                            {staff.staffNumber} · {staff.email}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#0D2112]">{dept?.name || staff.departmentId}</p>
                          <p className="text-[11px] text-[#118A27] capitalize">
                            {staff.role.replace('_', ' ')} · {staff.assignedSection}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[#4E6554]">
                          {staff.assignedClasses?.length
                            ? staff.assignedClasses
                                .map((cid) => classes.find((c) => c.id === cid)?.name || cid)
                                .join(', ')
                            : 'All / Institutional'}
                        </td>
                        <td className="px-4 py-3 text-[#4E6554]">
                          {activePerms.join(' · ')}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold capitalize ${
                              staff.status === 'active' ? 'text-[#118A27]' : 'text-amber-700'
                            }`}
                          >
                            {staff.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setEditingStaff({ ...staff })}
                              className="rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-semibold text-[#0B4217] hover:bg-[#EDF5EF] cursor-pointer"
                            >
                              Configure
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {staffInvites.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="text-sm font-bold text-amber-900">Staff profiles awaiting account setup ({staffInvites.length})</h2>
              <p className="mt-1 text-xs text-amber-800">These staff members have been authorised and their profile details saved. They will move into Active Staff after they complete password setup using their invitation link.</p>
              <div className="mt-3 divide-y divide-amber-200">
                {staffInvites.map((inv) => (
                  <div key={inv.id} className="py-3">
                    <p className="text-sm font-semibold text-amber-950">{inv.fullName}</p>
                    <p className="text-xs text-amber-800">{inv.email} · {inv.staffNumber} · {inv.role.replace('_', ' ')} · Awaiting account setup</p>
                    <p className="text-xs text-amber-800">Phone: {inv.phone || 'Not provided'} · Class: {inv.assignedClasses?.map((cid) => classes.find((cls) => cls.id === cid)?.name || cid).join(', ') || 'Not assigned'}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {editingStaff && (
            <div className="rounded-xl border border-[#118A27] bg-white p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#D8E6DC] pb-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#118A27]" />
                  <h3 className="text-base font-semibold text-[#0D2112]">
                    Configure Permissions — {editingStaff.fullName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="text-xs text-[#4E6554] hover:text-[#0D2112] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Department</label>
                  <select
                    value={editingStaff.departmentId}
                    onChange={(e) =>
                      setEditingStaff({ ...editingStaff, departmentId: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Role</label>
                  <select
                    value={editingStaff.role}
                    onChange={(e) => {
                      const role = e.target.value as StaffRole;
                      setEditingStaff({
                        ...editingStaff,
                        role,
                        permissions: { ...ROLE_PERMISSION_PRESETS[role] },
                      });
                    }}
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4E6554] mb-1">Account Status</label>
                  <select
                    value={editingStaff.status}
                    onChange={(e) =>
                      setEditingStaff({
                        ...editingStaff,
                        status: e.target.value as StaffProfile['status'],
                      })
                    }
                    className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#0D2112] mb-2">
                  Granular Capabilities
                </p>
                <div className="flex flex-wrap gap-3">
                  {PERMISSION_KEYS.map((perm) => (
                    <label
                      key={perm}
                      className="flex items-center gap-2 rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs cursor-pointer hover:bg-[#F6FAF7]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editingStaff.permissions?.[perm])}
                        onChange={(e) =>
                          setEditingStaff({
                            ...editingStaff,
                            permissions: {
                              ...editingStaff.permissions,
                              [perm]: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#118A27]"
                      />
                      <span className="capitalize font-medium text-[#0D2112]">{perm}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#0D2112] mb-2">
                  Assigned Classes (for Teacher Scoping)
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableClasses.map((cls) => {
                    const selected = editingStaff.assignedClasses?.includes(cls.id);
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          const current = editingStaff.assignedClasses || [];
                          setEditingStaff({
                            ...editingStaff,
                            assignedClasses: selected
                              ? current.filter((id) => id !== cls.id)
                              : [...current, cls.id],
                          });
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#118A27] bg-[#118A27] text-white'
                            : 'border-[#D8E6DC] bg-white text-[#4E6554]'
                        }`}
                      >
                        {cls.name} {cls.arm} · {cls.section.toUpperCase()} · {cls.section.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveStaffEdit}
                  disabled={busy}
                  className="flex items-center gap-2 rounded-lg bg-[#0B4217] px-4 py-2 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Permissions & Assignments</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'requests' && (
        <section className="space-y-4">
          <div className="rounded-xl border border-[#D8E6DC] bg-white p-5"><h2 className="text-lg font-bold">Teacher registration requests</h2><p className="mt-1 text-xs text-[#64816C]">Review each teacher, choose the class or classes they will teach, then approve. Approval activates their staff account with teacher permissions only.</p></div>
          {teacherRequests.filter(r => r.status === 'pending').map(request => <article key={request.uid} className="rounded-xl border border-[#D8E6DC] bg-white p-5 space-y-4"><div><h3 className="font-bold">{request.fullName}</h3><p className="text-xs text-[#64816C]">{request.email} · {request.phone} · Waiting for approval</p></div><div><p className="mb-2 text-xs font-semibold">Assign class(es) before approval</p><div className="flex flex-wrap gap-2">{classes.map(cls=>{const selected=(requestClassSelections[request.uid]||[]).includes(cls.id);return <button type="button" key={cls.id} onClick={()=>setRequestClassSelections(prev=>({...prev,[request.uid]:selected?(prev[request.uid]||[]).filter(id=>id!==cls.id):[...(prev[request.uid]||[]),cls.id]}))} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${selected?'border-[#118A27] bg-[#118A27] text-white':'border-[#D8E6DF] bg-[#F8FBF9] text-[#4E6554]'}`}>{cls.name} {cls.arm}</button>})}</div></div><div className="flex flex-wrap gap-2"><button disabled={busy||!isSuperAdmin} onClick={()=>handleTeacherRequestReview(request,'approved')} className="rounded-xl bg-[#0B5728] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">Approve & activate teacher</button><button disabled={busy||!isSuperAdmin} onClick={()=>handleTeacherRequestReview(request,'rejected')} className="rounded-xl border border-rose-200 px-4 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-50">Reject request</button></div></article>)}
          {teacherRequests.filter(r=>r.status==='pending').length===0&&<div className="rounded-xl border border-[#D8E6DF] bg-white p-8 text-center text-sm text-[#64816C]">No pending teacher registration requests.</div>}
        </section>
      )}

      {activeTab === 'invites' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateInvite}
            className="lg:col-span-6 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#118A27]" />
              <h2 className="text-base font-semibold text-[#0D2112]">
                Create Staff Profile & Onboarding Link
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Full Name</label>
                <input
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Mrs. Grace Okafor"
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Staff Email Address</label>
                <input
                  required
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="grace.okafor@gmail.com"
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Staff ID Number</label>
                <input
                  required
                  value={inviteStaffNo}
                  onChange={(e) => setInviteStaffNo(e.target.value)}
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Phone Number</label>
                <input
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  placeholder="08030000000"
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Department</label>
                <select
                  value={inviteDept}
                  onChange={(e) => setInviteDept(e.target.value)}
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => handleRoleChange(e.target.value as StaffRole)}
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Assigned Section</label>
                <select
                  value={inviteSection}
                  onChange={(e) => setInviteSection(e.target.value as 'all' | SchoolSection)}
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
                >
                  <option value="all">All Sections</option>
                  <option value="nursery">Nursery</option>
                  <option value="primary">Primary</option>
                  <option value="secondary">Secondary</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Monthly Basic Salary (₦)</label>
                <input
                  type="number"
                  value={inviteSalary}
                  onChange={(e) => setInviteSalary(e.target.value)}
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">
                Assigned Subjects (comma separated)
              </label>
              <input
                value={inviteSubjects}
                onChange={(e) => setInviteSubjects(e.target.value)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0D2112] mb-1.5">Assigned Classroom (required for teachers)</p>
              <p className="mb-2 text-[11px] text-[#64816C]">Choose the exact class this teacher is responsible for. A teacher will only see that classroom's students, register and attendance.</p>
              <button
                type="button"
                onClick={() => setClassDrawerOpen(true)}
                className="flex w-full items-center justify-between rounded-xl border border-[#D8E6DC] bg-[#F6FAF7] px-4 py-3 text-sm font-semibold text-[#0B4217]"
              >
                <span>{inviteClasses.length ? availableClasses.filter(cls => inviteClasses.includes(cls.id)).map(cls => `${cls.name} ${cls.arm}`).join(', ') : 'Select a specific classroom'}</span>
                <span className="ml-3 shrink-0">Choose class ▾</span>
              </button>
              {classDrawerOpen && (
                <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Select assigned classroom">
                  <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-[#D8E6DC] bg-white p-5 shadow-2xl sm:rounded-2xl">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-[#0D2112]">Choose assigned classroom</h3>
                        <p className="text-xs text-[#64816C]">Select one class for this teacher.</p>
                      </div>
                      <button type="button" onClick={() => setClassDrawerOpen(false)} className="rounded-lg border px-3 py-2 text-sm text-[#4E6554]">Close ✕</button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {availableClasses.map((cls) => {
                        const selected = inviteClasses.includes(cls.id);
                        return (
                          <button key={cls.id} type="button" onClick={() => {
                            setInviteClasses(inviteRole === 'teacher' ? [cls.id] : (selected ? inviteClasses.filter(id => id !== cls.id) : [...inviteClasses, cls.id]));
                            if (inviteRole === 'teacher') setClassDrawerOpen(false);
                          }} className={`rounded-lg border px-3 py-3 text-sm font-medium text-left ${selected ? 'border-[#118A27] bg-[#118A27] text-white' : 'border-[#D8E6DC] bg-white text-[#4E6554]'}`}>
                            {cls.name} {cls.arm} · {cls.section.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#4E6554] mb-1.5">Granular Permissions</p>
              <div className="flex flex-wrap gap-2">
                {PERMISSION_KEYS.map((perm) => (
                  <label key={perm} className="flex items-center gap-1.5 text-xs text-[#0D2112]">
                    <input
                      type="checkbox"
                      checked={invitePerms[perm]}
                      onChange={(e) =>
                        setInvitePerms({ ...invitePerms, [perm]: e.target.checked })
                      }
                      className="accent-[#118A27]"
                    />
                    <span className="capitalize">{perm}</span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || (inviteRole === 'teacher' && inviteClasses.length !== 1)}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Create Profile & Generate Sign-In Link</span>
            </button>
          </form>

          <div className="lg:col-span-6 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-3">
              Staff Onboarding Queue
            </h2>
            {staffInvites.length === 0 ? (
              <p className="text-xs text-[#4E6554]">
                No staff profiles or onboarding invitations yet. Create one on the left; a unique email-bound setup link will be generated for the staff member.
              </p>
            ) : (
              <div className="divide-y divide-[#D8E6DC]">
                {staffInvites.map((inv) => (
                  <div key={inv.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0D2112] truncate">{inv.fullName}</p>
                      <p className="text-[11px] text-[#4E6554] font-mono truncate">
                        {inv.email} · {inv.role.replace('_', ' ')} · {inv.status}
                      </p>
                    </div>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv.id)}
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        aria-label="Revoke invite"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'departments' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateDepartment}
            className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#118A27]" />
              <h2 className="text-base font-semibold text-[#0D2112]">Create Department</h2>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Department Name</label>
              <input
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="ICT & E-Learning Department"
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
              />
            </div>
            <div className="grid gap-3 grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Code</label>
                <input
                  required
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
                  placeholder="ICT"
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E6554] mb-1">Head of Dept</label>
                <input
                  value={deptHead}
                  onChange={(e) => setDeptHead(e.target.value)}
                  placeholder="Head Officer"
                  className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Mandate / Description</label>
              <textarea
                rows={2}
                value={deptDesc}
                onChange={(e) => setDeptDesc(e.target.value)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
            >
              Create Department
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">
              School Departments ({departments.length})
            </h2>
            <div className="divide-y divide-[#D8E6DC]">
              {departments.map((d) => (
                <div key={d.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#0D2112]">{d.name}</p>
                    <p className="text-xs text-[#4E6554] mt-0.5">{d.description}</p>
                    <p className="text-[11px] text-[#118A27] mt-1 font-mono">
                      Code: {d.code} · Head: {d.headName}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#118A27] capitalize shrink-0">
                    {d.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
