import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { upsertUserProfile } from '../services/firestoreService';

export interface UserProfile {
  uid: string;
  username: string;
  email: string;
  bio: string;
  role: 'user' | 'admin';
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    username: string,
    email: string,
    password: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateProfileInfo: (params: {
    username: string;
    bio: string;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function getAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Geçerli bir e-posta adresi girin.';
    case 'auth/user-disabled':
      return 'Bu hesap devre dışı bırakılmış.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-posta veya şifre hatalı.';
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresi zaten kayıtlı.';
    case 'auth/weak-password':
      return 'Şifre en az 6 karakter olmalıdır.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyin.';
    case 'auth/network-request-failed':
      return 'İnternet bağlantısı kurulamadı.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'İşlem tamamlanamadı. Tekrar deneyin.';
  }
}

async function fetchUserProfile(firebaseUser: User): Promise<UserProfile> {
  const fallbackName =
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'Kullanıcı';

  try {
    const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: firebaseUser.uid,
        username: String(data.username || fallbackName),
        email: String(data.email || firebaseUser.email || ''),
        bio: String(data.bio || ''),
        role: data.role === 'admin' ? 'admin' : 'user',
      };
    }
  } catch {
    // Firestore geçici olarak erişilemezse Auth bilgilerine düşülür
  }

  return {
    uid: firebaseUser.uid,
    username: fallbackName,
    email: firebaseUser.email || '',
    bio: '',
    role: 'user',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async firebaseUser => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const loaded = await fetchUserProfile(firebaseUser);
        setProfile(loaded);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(
      auth,
      email.trim(),
      password,
    );
    const loaded = await fetchUserProfile(cred.user);
    setProfile(loaded);
  }, []);

  const register = useCallback(
    async (username: string, email: string, password: string) => {
      const cleanName = username.trim();
      const cleanEmail = email.trim();
      const cred = await createUserWithEmailAndPassword(
        auth,
        cleanEmail,
        password,
      );
      await updateProfile(cred.user, { displayName: cleanName });
      await upsertUserProfile({
        uid: cred.user.uid,
        username: cleanName,
        email: cleanEmail,
        bio: '',
        role: 'user',
      });
      setProfile({
        uid: cred.user.uid,
        username: cleanName,
        email: cleanEmail,
        bio: '',
        role: 'user',
      });
    },
    [],
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const updateProfileInfo = useCallback(
    async ({ username, bio }: { username: string; bio: string }) => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Oturum bulunamadı.');
      }

      const cleanName = username.trim();
      const cleanBio = bio.trim();

      if (cleanName && currentUser.displayName !== cleanName) {
        await updateProfile(currentUser, { displayName: cleanName });
      }

      await upsertUserProfile({
        uid: currentUser.uid,
        username: cleanName,
        email: currentUser.email || '',
        bio: cleanBio,
      });

      setProfile(prev =>
        prev
          ? { ...prev, username: cleanName, bio: cleanBio }
          : {
              uid: currentUser.uid,
              username: cleanName,
              email: currentUser.email || '',
              bio: cleanBio,
              role: 'user',
            },
      );
    },
    [],
  );

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    const loaded = await fetchUserProfile(auth.currentUser);
    setProfile(loaded);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      isAdmin: profile?.role === 'admin',
      loading,
      login,
      register,
      logout,
      resetPassword,
      updateProfileInfo,
      refreshProfile,
    }),
    [
      user,
      profile,
      loading,
      login,
      register,
      logout,
      resetPassword,
      updateProfileInfo,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth yalnızca AuthProvider içinde kullanılabilir.');
  }
  return ctx;
}
