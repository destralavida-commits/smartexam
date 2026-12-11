import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { AccessRequestStatus } from '../types/models';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminChecked: boolean;
  accessStatus: AccessRequestStatus;
  refreshAccessStatus: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);
  const [accessStatus, setAccessStatus] = useState<AccessRequestStatus>('none');

  const verifyUserAdminAccess = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setIsAdmin(false);
      setAccessStatus('none');
      setAdminChecked(true);
      return;
    }

    setAdminChecked(false);
    try {
      const isBootstrapped =
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
        firebaseUser.emailVerified;

      const userRef = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(userRef);

      if (snap.exists() && snap.data()?.role === 'admin') {
        setIsAdmin(true);
        setAccessStatus('approved');
        return;
      }

      if (isBootstrapped) {
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          email: firebaseUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
          displayName: firebaseUser.displayName || 'Admin Sekolah',
          role: 'admin',
          createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setIsAdmin(true);
        setAccessStatus('approved');
        return;
      }

      setIsAdmin(false);

      // Check or create pending approval request for verified Google accounts
      const reqRef = doc(db, 'accessRequests', firebaseUser.uid);
      const reqSnap = await getDoc(reqRef);

      if (reqSnap.exists()) {
        const status = reqSnap.data()?.status;
        if (status === 'pending' || status === 'approved' || status === 'rejected') {
          setAccessStatus(status);
        } else {
          setAccessStatus('pending');
        }
      } else if (firebaseUser.emailVerified && firebaseUser.email) {
        await setDoc(reqRef, {
          uid: firebaseUser.uid,
          email: firebaseUser.email.slice(0, 160),
          displayName: (firebaseUser.displayName || firebaseUser.email).slice(0, 120),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setAccessStatus('pending');
      } else {
        setAccessStatus('none');
      }
    } catch (error) {
      console.error('Admin verification check error:', error);
      setIsAdmin(false);
    } finally {
      setAdminChecked(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void verifyUserAdminAccess(firebaseUser);
    });

    return unsubscribe;
  }, [verifyUserAdminAccess]);

  const refreshAccessStatus = async () => {
    await verifyUserAdminAccess(auth.currentUser);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const loginWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'auth/signOut');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        adminChecked,
        accessStatus,
        refreshAccessStatus,
        loginWithEmail,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
