export const SCHOOL_LOGO_URL = '/assets/aistudio/IMG-20261215-WA0012_c7a9d593.jpg';
export const SCHOOL_NAME = 'Iruoghene Demonstration School';
export const SCHOOL_MOTTO = 'IN GOD WE GROW';
export const SUPER_ADMIN_EMAIL = 'iruoghenedemonstrationschool@gmail.com';

export type SchoolSection = 'nursery' | 'primary' | 'secondary';
export type TermName = 'First Term' | 'Second Term' | 'Third Term';

export type StaffRole =
  | 'super_admin'
  | 'admin'
  | 'teacher'
  | 'bursar'
  | 'exam_officer'
  | 'admissions_officer'
  | 'hr_officer'
  | 'welfare_officer'
  | 'librarian'
  | 'transport_officer'
  | 'operations_officer';

export interface PermissionSet {
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  publish: boolean;
  export: boolean;
  delete: boolean;
}

export interface SchoolSettings {
  id: string;
  schoolName: string;
  motto: string;
  activeSession: string;
  activeTerm: TermName;
  promotionPassMark: number;
  smsProvider: 'termii' | 'africastalking' | 'smartsmssolutions';
  smsAutoAttendance: boolean;
  smsAutoFeeReminder: boolean;
  smsAutoResults: boolean;
  publicWebsiteUrl: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  headName: string;
  description: string;
  status: 'active' | 'inactive';
}

export interface StaffProfile {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  staffNumber: string;
  phone: string;
  photoUrl?: string;
  departmentId: string;
  role: StaffRole;
  assignedSection: 'all' | SchoolSection;
  assignedClasses: string[];
  assignedSubjects: string[];
  permissions: PermissionSet;
  salaryBasic: number;
  bankName?: string;
  accountNumber?: string;
  status: 'active' | 'suspended' | 'on_leave';
}

export interface TeacherSignupRequest {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  requestedRole: 'teacher';
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
}

export interface StaffInvite {
  id: string;
  email: string;
  fullName: string;
  staffNumber: string;
  phone: string;
  departmentId: string;
  role: StaffRole;
  assignedSection: 'all' | SchoolSection;
  assignedClasses: string[];
  assignedSubjects: string[];
  permissions: PermissionSet;
  salaryBasic: number;
  status: 'pending' | 'claimed' | 'revoked';
}

export interface SchoolClass {
  id: string;
  name: string;
  arm: string;
  section: SchoolSection;
  classTeacherUid?: string;
  classTeacherName?: string;
  capacity: number;
  subjects: string[];
}

export interface Student {
  id: string;
  studentIdNumber: string;
  fullName: string;
  section: SchoolSection;
  classId: string;
  className: string;
  gender: 'Male' | 'Female';
  dateOfBirth: string;
  photoUrl?: string;
  address: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  emergencyContact: string;
  medicalInfo: string;
  admissionNumber: string;
  classHistory: string[];
  feeBilled: number;
  feePaid: number;
  scholarshipDiscount: number;
  status: 'active' | 'graduated' | 'withdrawn';
  lastModifiedBy: string;
}

export interface AttendanceRecord {
  id: string;
  date: string;
  classId: string;
  section: SchoolSection;
  studentId: string;
  studentName: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  remark?: string;
  markedByUid: string;
  markedByName: string;
  smsNotified: boolean;
}

export interface Assessment {
  id: string;
  session: string;
  term: TermName;
  section: SchoolSection;
  classId: string;
  subject: string;
  studentId: string;
  studentName: string;
  ca1: number;
  ca2: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
  teacherComment: string;
  status: 'draft' | 'submitted' | 'approved' | 'published';
  enteredByUid: string;
  approvedByUid?: string;
}

export interface HomeworkItem {
  id: string;
  classId: string;
  section: SchoolSection;
  subject: string;
  title: string;
  description: string;
  dueDate: string;
  teacherUid: string;
  teacherName: string;
  publishedToWebsite: boolean;
}

export interface AdmissionApplication {
  id: string;
  applicationNo: string;
  applicantName: string;
  gender: 'Male' | 'Female';
  dateOfBirth: string;
  section: SchoolSection;
  targetClassId: string;
  targetClassName: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  documentsSubmitted: string[];
  interviewScore: number;
  status: 'pending' | 'reviewed' | 'approved' | 'rejected' | 'enrolled';
  admissionNumber?: string;
  enrolledStudentId?: string;
  reviewedByName?: string;
}

export interface FeeStructure {
  id: string;
  session: string;
  term: TermName;
  section: SchoolSection;
  className: string;
  tuition: number;
  developmentLevy: number;
  examFee: number;
  otherCharges: number;
  totalFee: number;
}

export interface FinancialTransaction {
  id: string;
  reference: string;
  studentId: string;
  studentName: string;
  className: string;
  session: string;
  term: TermName;
  amount: number;
  discount: number;
  channel: 'paystack' | 'bank_transfer' | 'cash';
  receiptRef?: string;
  status: 'pending_verification' | 'verified' | 'rejected';
  paystackVerified: boolean;
  verifiedByName?: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  departmentId: string;
  category: string;
  amount: number;
  vendor: string;
  expenseDate: string;
  status: 'pending' | 'approved' | 'paid';
  recordedByUid: string;
}

export interface SmsLogRecord {
  id: string;
  recipientPhone: string;
  recipientName: string;
  studentId?: string;
  eventType: 'attendance' | 'fee_due' | 'results_published' | 'announcement' | 'custom';
  message: string;
  provider: string;
  status: 'sent' | 'delivered' | 'failed' | 'unconfigured';
  costNaira: number;
  dedupKey: string;
  sentByUid: string;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'On Leave';
  leaveReason?: string;
  leaveStatus: 'none' | 'pending' | 'approved' | 'rejected';
}

export interface PayrollRecord {
  id: string;
  staffId: string;
  staffName: string;
  departmentId: string;
  month: string;
  basicSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'draft' | 'approved' | 'paid';
}

export interface TimetableSlot {
  id: string;
  classId: string;
  className: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  timeRange: string;
  subject: string;
  teacherName: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  category: 'academic' | 'exam' | 'holiday' | 'pta' | 'activity';
  startDate: string;
  endDate?: string;
  section: 'all' | SchoolSection;
  description: string;
  publishedToWebsite: boolean;
}

export interface DisciplineRecord {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  type: 'commendation' | 'warning' | 'welfare_note' | 'suspension';
  description: string;
  actionTaken: string;
  recordedByName: string;
  parentVisible: boolean;
  status: 'draft' | 'authorised';
}

export interface LibraryBook {
  id: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  copiesTotal: number;
  copiesAvailable: number;
  borrowerStudentId?: string;
  borrowerName?: string;
  dueDate?: string;
}

export interface TransportRoute {
  id: string;
  busCode: string;
  routeName: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  assignedCount: number;
  assignedStudentNames: string[];
  status: 'active' | 'maintenance';
}

export interface InventoryAsset {
  id: string;
  itemName: string;
  departmentId: string;
  category: string;
  quantity: number;
  condition: 'good' | 'needs_repair' | 'retired';
  location: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'nursery' | 'primary' | 'secondary' | 'staff_only';
  publishedToWebsite: boolean;
  authorUid: string;
  authorName: string;
}

export interface ParentPortalAccount {
  id: string;
  parentUid?: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  linkedStudentIds: string[];
  portalStatus: 'active' | 'suspended';
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  timestamp?: unknown;
}

export type PortalRoute =
  | 'overview'
  | 'secretariat'
  | 'academic'
  | 'teachers'
  | 'staff_reports'
  | 'students'
  | 'examinations'
  | 'admissions'
  | 'finance'
  | 'hr_payroll'
  | 'welfare'
  | 'library'
  | 'transport'
  | 'inventory'
  | 'sms'
  | 'website_sync'
  | 'staff_rbac'
  | 'audit_logs'
  | 'class_detail';

export function formatNaira(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function computeNigerianGrade(
  section: SchoolSection,
  total: number
): { grade: string; remark: string } {
  if (section === 'nursery') {
    if (total >= 80) return { grade: 'E', remark: 'Exceeding Expectations' };
    if (total >= 65) return { grade: 'M', remark: 'Meeting Expectations' };
    if (total >= 50) return { grade: 'D', remark: 'Developing Steadily' };
    return { grade: 'N', remark: 'Needs Guided Support' };
  }
  if (section === 'primary') {
    if (total >= 75) return { grade: 'A', remark: 'Distinction' };
    if (total >= 65) return { grade: 'B', remark: 'Very Good' };
    if (total >= 55) return { grade: 'C', remark: 'Credit' };
    if (total >= 45) return { grade: 'D', remark: 'Pass' };
    return { grade: 'F', remark: 'Needs Improvement' };
  }
  // Secondary (WAEC/NECO 9-point scale)
  if (total >= 75) return { grade: 'A1', remark: 'Excellent' };
  if (total >= 70) return { grade: 'B2', remark: 'Very Good' };
  if (total >= 65) return { grade: 'B3', remark: 'Good' };
  if (total >= 60) return { grade: 'C4', remark: 'Credit' };
  if (total >= 55) return { grade: 'C5', remark: 'Credit' };
  if (total >= 50) return { grade: 'C6', remark: 'Credit' };
  if (total >= 45) return { grade: 'D7', remark: 'Pass' };
  if (total >= 40) return { grade: 'E8', remark: 'Pass' };
  return { grade: 'F9', remark: 'Fail' };
}

export const ROLE_PERMISSION_PRESETS: Record<StaffRole, PermissionSet> = {
  super_admin: { view: true, create: true, edit: true, approve: true, publish: true, export: true, delete: true },
  admin: { view: true, create: true, edit: true, approve: true, publish: true, export: true, delete: false },
  teacher: { view: true, create: true, edit: true, approve: false, publish: false, export: false, delete: false },
  bursar: { view: true, create: true, edit: true, approve: true, publish: false, export: true, delete: false },
  exam_officer: { view: true, create: true, edit: true, approve: true, publish: true, export: true, delete: false },
  admissions_officer: { view: true, create: true, edit: true, approve: true, publish: false, export: true, delete: false },
  hr_officer: { view: true, create: true, edit: true, approve: true, publish: false, export: true, delete: false },
  welfare_officer: { view: true, create: true, edit: true, approve: true, publish: false, export: false, delete: false },
  librarian: { view: true, create: true, edit: true, approve: false, publish: false, export: false, delete: false },
  transport_officer: { view: true, create: true, edit: true, approve: false, publish: false, export: false, delete: false },
  operations_officer: { view: true, create: true, edit: true, approve: false, publish: false, export: false, delete: false },
};
