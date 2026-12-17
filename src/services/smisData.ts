import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { SCHOOL_MOTTO, SCHOOL_NAME } from '../types/smis';

export async function fetchCollection<T>(
  collectionName: string,
  maxRows = 100,
  constraints: ReturnType<typeof where>[] = []
): Promise<T[]> {
  try {
    const colRef = collection(db, collectionName);
    const q = constraints.length
      ? query(colRef, ...constraints, limit(maxRows))
      : query(colRef, limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

export async function fetchOrderedCollection<T>(
  collectionName: string,
  orderField: string,
  direction: 'asc' | 'desc' = 'desc',
  maxRows = 100
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      orderBy(orderField, direction),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

export async function upsertDocument(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  withCreatedAt = false
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      ...data,
      updatedAt: serverTimestamp(),
    };
    if (withCreatedAt) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(doc(db, collectionName, docId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${collectionName}/${docId}`);
  }
}

export async function createDocumentWithId(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  includeUpdatedAt = true
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      ...data,
      createdAt: serverTimestamp(),
    };
    if (includeUpdatedAt) {
      payload.updatedAt = serverTimestamp();
    }
    await setDoc(doc(db, collectionName, docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${collectionName}/${docId}`);
  }
}

export async function updateDocumentFields(
  collectionName: string,
  docId: string,
  fields: Record<string, unknown>,
  includeUpdatedAt = true
): Promise<void> {
  try {
    const payload: Record<string, unknown> = includeUpdatedAt
      ? { ...fields, updatedAt: serverTimestamp() }
      : { ...fields };
    await updateDoc(doc(db, collectionName, docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${docId}`);
  }
}

export async function deleteDocumentById(
  collectionName: string,
  docId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export async function callSecuredApi<T>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const token = await auth.currentUser?.getIdToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(url, { ...options, headers });
  const data = (await resp.json().catch(() => ({}))) as T;
  return { ok: resp.ok, status: resp.status, data };
}

export const INITIAL_DEPARTMENTS = [
  { id: 'dept_secretariat', name: 'School Administration & Secretariat', code: 'SEC', headName: 'School Administrator', description: 'Central administration, governance, circulars, and parent-school secretariat.' },
  { id: 'dept_academic', name: 'Academic Department', code: 'ACD', headName: 'Director of Studies', description: 'Curriculum planning, Nursery/Primary/Secondary timetables, and academic calendars.' },
  { id: 'dept_admissions', name: 'Admissions Department', code: 'ADM', headName: 'Admissions Registrar', description: 'Applicant intake, document verification, entrance assessments, and enrolment.' },
  { id: 'dept_finance', name: 'Finance & Accounts', code: 'FIN', headName: 'School Bursar', description: 'Fee schedules, Paystack verification, bank transfer auditing, and expenses.' },
  { id: 'dept_exams', name: 'Examinations Department', code: 'EXM', headName: 'Chief Examination Officer', description: 'CA & exam moderation, section grading structures, report cards, and publication.' },
  { id: 'dept_hr', name: 'Human Resources & Payroll', code: 'HRP', headName: 'HR & Payroll Manager', description: 'Staff directory, attendance, leave approvals, and monthly salary schedules.' },
  { id: 'dept_welfare', name: 'Student Affairs & Welfare', code: 'SAW', headName: 'Dean of Student Affairs', description: 'Discipline logs, commendations, pastoral care, and medical welfare.' },
  { id: 'dept_library', name: 'Library', code: 'LIB', headName: 'Chief Librarian', description: 'Book cataloguing, ISBN tracking, and student borrowing returns.' },
  { id: 'dept_transport', name: 'Transport', code: 'TRN', headName: 'Transport Coordinator', description: 'School bus routes, drivers, and student route allocation.' },
  { id: 'dept_inventory', name: 'Inventory & School Operations', code: 'OPS', headName: 'Operations Manager', description: 'Classroom furniture, laboratory assets, ICT equipment, and maintenance.' },
];

export const INITIAL_CLASSES = [
  { id: 'nur_1a', name: 'Nursery 1', arm: 'A', section: 'nursery', capacity: 25, subjects: ['Literacy & Phonics', 'Numeracy', 'Rhymes & Rhythm', 'Social Habits', 'Health Habits', 'Creative Arts'] },
  { id: 'nur_2a', name: 'Nursery 2', arm: 'A', section: 'nursery', capacity: 25, subjects: ['Literacy & Phonics', 'Numeracy', 'Basic Science', 'Social Habits', 'Handwriting', 'Christian Religious Knowledge'] },
  { id: 'pri_1a', name: 'Primary 1', arm: 'A', section: 'primary', capacity: 30, subjects: ['English Language', 'Mathematics', 'Basic Science & Tech', 'Civic Education', 'Quantitative Reasoning', 'Verbal Reasoning', 'CRS'] },
  { id: 'pri_3a', name: 'Primary 3', arm: 'A', section: 'primary', capacity: 32, subjects: ['English Language', 'Mathematics', 'Basic Science & Tech', 'Social Studies', 'Agricultural Science', 'Computer Studies', 'CRS'] },
  { id: 'pri_5a', name: 'Primary 5', arm: 'A', section: 'primary', capacity: 35, subjects: ['English Language', 'Mathematics', 'Basic Science & Tech', 'Civic Education', 'Home Economics', 'Computer Studies', 'CRS'] },
  { id: 'jss_1a', name: 'JSS 1', arm: 'A', section: 'secondary', capacity: 35, subjects: ['English Studies', 'Mathematics', 'Basic Science', 'Basic Technology', 'Business Studies', 'Civic Education', 'Computer Studies', 'CRS'] },
  { id: 'jss_2a', name: 'JSS 2', arm: 'A', section: 'secondary', capacity: 35, subjects: ['English Studies', 'Mathematics', 'Basic Science', 'Basic Technology', 'Social Studies', 'Agricultural Science', 'French'] },
  { id: 'ss_1s', name: 'SS 1', arm: 'Science', section: 'secondary', capacity: 35, subjects: ['English Language', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Civic Education', 'Data Processing', 'Further Mathematics'] },
  { id: 'ss_2a', name: 'SS 2', arm: 'Arts', section: 'secondary', capacity: 35, subjects: ['English Language', 'Mathematics', 'Literature in English', 'Government', 'Economics', 'CRS', 'Civic Education'] },
];

export const INITIAL_FEE_STRUCTURES = [
  { id: 'fee_nur_t1', session: '2026/2027', term: 'First Term', section: 'nursery', className: 'All Nursery Arms', tuition: 85000, developmentLevy: 15000, examFee: 5000, otherCharges: 10000, totalFee: 115000 },
  { id: 'fee_pri_t1', session: '2026/2027', term: 'First Term', section: 'primary', className: 'Primary 1 - 6', tuition: 110000, developmentLevy: 20000, examFee: 7500, otherCharges: 12500, totalFee: 150000 },
  { id: 'fee_sec_t1', session: '2026/2027', term: 'First Term', section: 'secondary', className: 'JSS 1 - SS 3', tuition: 145000, developmentLevy: 25000, examFee: 12000, otherCharges: 18000, totalFee: 200000 },
];

export async function initializeSchoolBaseline(): Promise<void> {
  // Write documents one at a time so Firestore reports the exact collection/document
  // whose security rule rejected setup. These merge writes are safe to retry.
  const writeBaselineDoc = async (collectionName: string, documentId: string, data: Record<string, unknown>) => {
    try {
      // Replace the baseline document completely: an earlier failed setup may have left
      // forbidden legacy fields (for example `id`) in the document. Merge would retain them.
      await setDoc(doc(db, collectionName, documentId), data);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Firestore denied setup write at ${collectionName}/${documentId}: ${reason}`);
    }
  };

  await writeBaselineDoc('school_settings', 'main', {
    schoolName: SCHOOL_NAME,
    motto: SCHOOL_MOTTO,
    activeSession: '2026/2027',
    activeTerm: 'First Term',
    promotionPassMark: 50,
    smsProvider: 'termii',
    smsAutoAttendance: true,
    smsAutoFeeReminder: true,
    smsAutoResults: true,
    publicWebsiteUrl: 'https://iruogheneschool.com.ng',
    updatedAt: serverTimestamp(),
  });

  for (const dept of INITIAL_DEPARTMENTS) {
    await writeBaselineDoc('departments', dept.id, {
      name: dept.name,
      code: dept.code,
      headName: dept.headName,
      description: dept.description,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  }

  for (const cls of INITIAL_CLASSES) {
    await writeBaselineDoc('classes', cls.id, {
      name: cls.name,
      arm: cls.arm,
      section: cls.section,
      classTeacherName: 'Unassigned',
      capacity: cls.capacity,
      subjects: cls.subjects,
      updatedAt: serverTimestamp(),
    });
  }

  for (const fee of INITIAL_FEE_STRUCTURES) {
    // The document ID belongs in the Firestore path, not inside the document data.
    // Firestore rules intentionally reject unexpected fields such as `id`.
    const { id, ...feeData } = fee;
    await writeBaselineDoc('fee_structures', id, {
      ...feeData,
      updatedAt: serverTimestamp(),
    });
  }
}