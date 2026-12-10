import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_COURSE_SETTINGS,
  INITIAL_LESSON_METADATA,
  SANSKRIT_22_LESSONS,
} from '../data/sanskritCurriculum';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  clampText,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  SCHEMA_LIMITS,
  type CourseSettings,
  type LessonMetadata,
  type UserAccount,
  type UserPrivateInfo,
} from '../types/course';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserAccount | null;
  privateInfo: UserPrivateInfo | null;
  lessons: LessonMetadata[];
  courseSettings: CourseSettings;
  isAdmin: boolean;
  isInstructor: boolean;
  hasCourseAccess: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  reloadCurriculum: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccount | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [lessons, setLessons] = useState<LessonMetadata[]>(INITIAL_LESSON_METADATA);
  const [courseSettings, setCourseSettings] = useState<CourseSettings>(DEFAULT_COURSE_SETTINGS);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const reloadCurriculum = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    try {
      const settingsSnap = await getDoc(doc(db, 'courseSettings', 'main'));
      if (settingsSnap.exists()) {
        setCourseSettings(settingsSnap.data() as CourseSettings);
      }
      const lessonsQuery = query(
        collection(db, 'lessons'),
        orderBy('order', 'asc'),
        limit(25),
      );
      const lessonsSnap = await getDocs(lessonsQuery);
      if (!lessonsSnap.empty) {
        const loaded = lessonsSnap.docs.map((d) => ({
          ...(d.data() as Omit<LessonMetadata, 'id'>),
          id: d.id,
        }));
        setLessons(loaded);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('offline') || msg.includes('unavailable')) {
        console.warn('Curriculum offline fallback active:', msg);
      } else {
        console.error('Curriculum load notice:', error);
      }
    }
  }, []);

  const seedInitialCourseIfNeeded = useCallback(async () => {
    const settingsRef = doc(db, 'courseSettings', 'main');
    try {
      const settingsSnap = await getDoc(settingsRef);
      if (settingsSnap.exists()) {
        return;
      }
      const batch = writeBatch(db);
      batch.set(settingsRef, {
        ...DEFAULT_COURSE_SETTINGS,
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      for (const lesson of SANSKRIT_22_LESSONS) {
        const lessonRef = doc(db, 'lessons', lesson.id);
        const mediaRef = doc(db, 'lessonMedia', lesson.id);
        batch.set(lessonRef, {
          order: lesson.order,
          moduleTitle: lesson.moduleTitle,
          title: lesson.title,
          sanskritTitle: lesson.sanskritTitle,
          description: lesson.description,
          durationMinutes: lesson.durationMinutes,
          keyVocabulary: lesson.keyVocabulary,
          isFreePreview: lesson.isFreePreview,
          updatedAt: serverTimestamp(),
        });
        batch.set(mediaRef, {
          order: lesson.order,
          videoUrl: lesson.videoUrl,
          studyNotes: lesson.studyNotes,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await reloadCurriculum();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'courseSettings/main');
    }
  }, [reloadCurriculum]);

  const ensureUserProvisioned = useCallback(
    async (user: User) => {
      const uid = user.uid;
      const isBootstrapped =
        Boolean(user.emailVerified) && user.email === BOOTSTRAPPED_ADMIN_EMAIL;
      const userRef = doc(db, 'users', uid);
      const privateRef = doc(db, 'users', uid, 'private', 'info');

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const batch = writeBatch(db);
          batch.set(userRef, {
            uid,
            displayName: clampText(user.displayName || 'संस्कृत विद्यार्थी', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
            photoURL: clampText(user.photoURL || '', SCHEMA_LIMITS.PHOTO_URL_MAX),
            role: isBootstrapped ? 'admin' : 'student',
            accessStatus: isBootstrapped ? 'approved' : 'none',
            completedLessonIds: [],
            lastLessonOrder: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(privateRef, {
            uid,
            email: clampText(user.email || 'unknown@example.com', SCHEMA_LIMITS.EMAIL_MAX),
            phone: '',
            updatedAt: serverTimestamp(),
          });
          if (isBootstrapped && user.email) {
            batch.set(doc(db, 'admins', uid), {
              uid,
              email: clampText(user.email, SCHEMA_LIMITS.EMAIL_MAX),
              addedBy: 'system-bootstrap',
              createdAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } else if (isBootstrapped) {
          const existing = snap.data() as UserAccount;
          const adminSnap = await getDoc(doc(db, 'admins', uid));
          if (!adminSnap.exists() || existing.role !== 'admin' || existing.accessStatus !== 'approved') {
            const batch = writeBatch(db);
            if (!adminSnap.exists() && user.email) {
              batch.set(doc(db, 'admins', uid), {
                uid,
                email: clampText(user.email, SCHEMA_LIMITS.EMAIL_MAX),
                addedBy: 'system-bootstrap',
                createdAt: serverTimestamp(),
              });
            }
            if (existing.role !== 'admin' || existing.accessStatus !== 'approved') {
              batch.update(userRef, {
                role: 'admin',
                accessStatus: 'approved',
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
        }

        const privSnap = await getDoc(privateRef);
        if (privSnap.exists()) {
          setPrivateInfo(privSnap.data() as UserPrivateInfo);
        } else {
          setPrivateInfo({
            uid,
            email: user.email || '',
            phone: '',
          });
        }

        if (isBootstrapped) {
          await seedInitialCourseIfNeeded();
        } else {
          const refreshed = await getDoc(userRef);
          if (refreshed.exists() && (refreshed.data() as UserAccount).role === 'admin') {
            await seedInitialCourseIfNeeded();
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }
    },
    [seedInitialCourseIfNeeded],
  );

  useEffect(() => {
    void reloadCurriculum();
    const handleOnline = () => {
      void reloadCurriculum();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [reloadCurriculum]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await ensureUserProvisioned(user);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'प्रोफाइल लोड गर्न समस्या भयो।');
        }
      } else {
        setUserProfile(null);
        setPrivateInfo(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureUserProvisioned]);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid) return;
    const path = `users/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setUserProfile(snapshot.data() as UserAccount);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsubscribe;
  }, [authReady, firebaseUser?.uid]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'लगइन सफल हुन सकेन।');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setUserProfile(null);
      setPrivateInfo(null);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const isAdmin =
    Boolean(firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL) ||
    userProfile?.role === 'admin';
  const isInstructor = userProfile?.role === 'instructor';
  const hasCourseAccess = isAdmin || isInstructor || userProfile?.accessStatus === 'approved';

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        privateInfo,
        lessons,
        courseSettings,
        isAdmin,
        isInstructor,
        hasCourseAccess,
        authBusy,
        authError,
        signInWithGoogle,
        signOutUser,
        reloadCurriculum,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
