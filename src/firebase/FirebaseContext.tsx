import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from './client';
import {
  computeEffectivePlanTier,
  computeEffectiveRole,
  DEFAULT_SUBSCRIPTION_PLANS,
  ensureUserWorkspace,
  getEntitlementsForTier,
  loadSubscriptionPlans,
  loadUserProfile,
  type PlanTier,
  type PlanUsageLimits,
  type SubscriptionPlanRecord,
  type UserRole,
  type UserWorkspaceProfile,
} from './cloudSync';

interface FirebaseContextValue {
  user: User | null;
  profile: UserWorkspaceProfile | null;
  effectiveRole: UserRole;
  effectivePlanTier: PlanTier;
  entitlements: PlanUsageLimits;
  subscriptionPlans: SubscriptionPlanRecord[];
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  refreshPlans: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function friendlyAuthError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : fallback;
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication -> Sign-in method). Use Google Sign-In below or enable Email/Password in Firebase Console.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Invalid email or password.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters.';
  }
  return msg;
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserWorkspaceProfile | null>(null);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlanRecord[]>(
    DEFAULT_SUBSCRIPTION_PLANS
  );
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshPlans = useCallback(async () => {
    try {
      const loaded = await loadSubscriptionPlans();
      if (loaded.length > 0) setSubscriptionPlans(loaded);
    } catch {
      // Keep default catalog if offline
    }
  }, []);

  const syncProfileForUser = useCallback(async (nextUser: User | null) => {
    if (!nextUser) {
      setProfile(null);
      return;
    }
    if (!nextUser.emailVerified) {
      setProfile(null);
      return;
    }
    try {
      const ensured = await ensureUserWorkspace(nextUser);
      setProfile(ensured ?? (await loadUserProfile(nextUser)));
    } catch (err) {
      console.error('Workspace sync skipped:', err);
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    void refreshPlans();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void syncProfileForUser(nextUser);
    });
    return unsubscribe;
  }, [syncProfileForUser, refreshPlans]);

  const signInWithGoogle = async (): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await syncProfileForUser(credential.user);
      return credential.user;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!message.includes('auth/popup-closed-by-user')) {
        setAuthError(message);
      }
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(credential.user, { displayName: displayName.trim().slice(0, 120) });
      }
      await sendEmailVerification(credential.user);
      return credential.user;
    } catch (err) {
      setAuthError(friendlyAuthError(err, 'Registration failed.'));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      await credential.user.reload();
      await syncProfileForUser(credential.user);
      return credential.user;
    } catch (err) {
      setAuthError(friendlyAuthError(err, 'Email Sign-In failed.'));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const resendVerificationEmail = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(friendlyAuthError(err, 'Could not resend verification email.'));
      return false;
    }
  };

  const refreshProfile = async (): Promise<void> => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    await syncProfileForUser(auth.currentUser);
    await refreshPlans();
  };

  const signOutUser = async (): Promise<void> => {
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const effectiveRole = useMemo(() => computeEffectiveRole(profile, user), [profile, user]);
  const effectivePlanTier = useMemo(() => computeEffectivePlanTier(profile, user), [profile, user]);
  const entitlements = useMemo(
    () =>
      getEntitlementsForTier(
        effectivePlanTier,
        subscriptionPlans,
        effectiveRole === 'super_admin'
      ),
    [effectivePlanTier, subscriptionPlans, effectiveRole]
  );

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      profile,
      effectiveRole,
      effectivePlanTier,
      entitlements,
      subscriptionPlans,
      authReady,
      isSigningIn,
      authError,
      signInWithGoogle,
      signUpWithEmail,
      signInWithEmail,
      resendVerificationEmail,
      refreshProfile,
      refreshPlans,
      signOutUser,
      clearAuthError: () => setAuthError(null),
    }),
    [
      user,
      profile,
      effectiveRole,
      effectivePlanTier,
      entitlements,
      subscriptionPlans,
      authReady,
      isSigningIn,
      authError,
      refreshPlans,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider.');
  }
  return ctx;
}
