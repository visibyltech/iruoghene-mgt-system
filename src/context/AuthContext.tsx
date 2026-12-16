import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ROLE_PERMISSION_PRESETS,
  type StaffInvite,
  type StaffProfile,
  SUPER_ADMIN_EMAIL,
} from '../types/smis';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  staffProfile: StaffProfile | null;
  isSuperAdmin: boolean;
  accessDeniedEmail: string | null;
  authError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logAudit: (
    action: string,
    targetCollection: string,
    targetId: string,
    details: string
  ) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [accessDeniedEmail, setAccessDeniedEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const resolveStaffIdentity = useCallback(async (firebaseUser: User) => {
    const email = (firebaseUser.email || '').toLowerCase();
    const uid = firebaseUser.uid;
    setAccessDeniedEmail(null);
    setAuthError(null);

    try {
      // 1. Check Super Admin marker or bootstrapped owner email
      const adminDocSnap = await getDoc(doc(db, 'admins', uid));
      const isOwner = email === SUPER_ADMIN_EMAIL.toLowerCase();
      const superAdminFlag = isOwner || adminDocSnap.exists();

      if (isOwner && !adminDocSnap.exists()) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          grantedBy: 'system_bootstrap',
          createdAt: serverTimestamp(),
        });
      }

      // 2. Check existing staff/{uid} profile
      const staffRef = doc(db, 'staff', uid);
      const staffSnap = await getDoc(staffRef);

      if (staffSnap.exists()) {
        const data = staffSnap.data() as Omit<StaffProfile, 'id'>;
        if (data.status !== 'active' && !superAdminFlag) {
          setStaffProfile(null);
          setIsSuperAdmin(false);
          setAccessDeniedEmail(email);
          return;
        }
        setStaffProfile({ id: staffSnap.id, ...data });
        setIsSuperAdmin(superAdminFlag || data.role === 'super_admin');
        return;
      }

      // 3. If bootstrapped Super Admin has no staff doc yet, create their executive profile
      if (superAdminFlag) {
        const executiveProfile: Omit<StaffProfile, 'id'> & {
          createdAt: unknown;
          updatedAt: unknown;
        } = {
          uid,
          email,
          fullName: firebaseUser.displayName || 'School Proprietor (Super Admin)',
          staffNumber: 'IDS/OWN/001',
          phone: firebaseUser.phoneNumber || '+2348000000001',
          photoUrl: firebaseUser.photoURL || '',
          departmentId: 'dept_secretariat',
          role: 'super_admin',
          assignedSection: 'all',
          assignedClasses: [],
          assignedSubjects: [],
          permissions: ROLE_PERMISSION_PRESETS.super_admin,
          salaryBasic: 0,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(staffRef, executiveProfile);
        setStaffProfile({
          id: uid,
          ...executiveProfile,
        });
        setIsSuperAdmin(true);
        return;
      }

      // 4. Check staff_invites/{email} for pre-authorized staff onboarding
      if (email) {
        const inviteRef = doc(db, 'staff_invites', email);
        const inviteSnap = await getDoc(inviteRef);
        if (inviteSnap.exists()) {
          const invite = inviteSnap.data() as Omit<StaffInvite, 'id'>;
          if (invite.status === 'pending') {
            const newStaff: Omit<StaffProfile, 'id'> & {
              createdAt: unknown;
              updatedAt: unknown;
            } = {
              uid,
              email,
              fullName: invite.fullName,
              staffNumber: invite.staffNumber,
              phone: invite.phone || '',
              photoUrl: firebaseUser.photoURL || '',
              departmentId: invite.departmentId,
              role: invite.role,
              assignedSection: invite.assignedSection,
              assignedClasses: invite.assignedClasses || [],
              assignedSubjects: invite.assignedSubjects || [],
              permissions: invite.permissions,
              salaryBasic: invite.salaryBasic || 0,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(staffRef, newStaff);
            await updateDoc(inviteRef, { status: 'claimed' });
            setStaffProfile({ id: uid, ...newStaff });
            setIsSuperAdmin(invite.role === 'super_admin');
            return;
          }
        }
      }

      // 5. Not authorised
      setStaffProfile(null);
      setIsSuperAdmin(false);
      setAccessDeniedEmail(email || 'unknown');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify staff account.');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await resolveStaffIdentity(firebaseUser);
      } else {
        setStaffProfile(null);
        setIsSuperAdmin(false);
        setAccessDeniedEmail(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [resolveStaffIdentity]);

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Email/password sign-in failed.');
    }
  };

  const logout = async () => {
    await signOut(auth);
    setStaffProfile(null);
    setIsSuperAdmin(false);
    setAccessDeniedEmail(null);
  };

  const logAudit = useCallback(
    async (action: string, targetCollection: string, targetId: string, details: string) => {
      if (!auth.currentUser) return;
      try {
        await addDoc(collection(db, 'audit_logs'), {
          actorUid: auth.currentUser.uid,
          actorEmail: (auth.currentUser.email || '').toLowerCase(),
          actorName: staffProfile?.fullName || auth.currentUser.displayName || 'Staff User',
          action: action.slice(0, 120),
          targetCollection: targetCollection.slice(0, 64),
          targetId: targetId.slice(0, 128),
          details: details.slice(0, 500),
          timestamp: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'audit_logs');
      }
    },
    [staffProfile?.fullName]
  );

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await resolveStaffIdentity(auth.currentUser);
    }
  }, [resolveStaffIdentity]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        staffProfile,
        isSuperAdmin,
        accessDeniedEmail,
        authError,
        signInWithEmail,
        logout,
        logAudit,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
