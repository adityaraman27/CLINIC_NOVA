import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getClinicSocket, setInMemoryToken } from '../services/api';
import { Doctor, User, UserRole } from '../types';

export type AppLanguage = 'en' | 'hi';

interface AuthContextValue {
  user: User | null;
  doctorProfile: Doctor | null;
  loading: boolean;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  login: (email: string, password: string) => Promise<User>;
  demoLogin: (role: UserRole) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    mobile: string;
    age: number | string;
    gender: string;
    password: string;
    confirmPassword: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getRoleHomeRoute(role: UserRole): string {
  switch (role) {
    case 'PATIENT':
      return '/patient/dashboard';
    case 'DOCTOR':
      return '/doctor/workspace';
    case 'RECEPTIONIST':
      return '/receptionist/queue';
    case 'ADMIN':
      return '/admin/analytics';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [doctorProfile, setDoctorProfile] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState<AppLanguage>('en');

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.get<{ user: User; doctorProfile: Doctor | null }>('/auth/me');
      setUser(res.data.user);
      setDoctorProfile(res.data.doctorProfile);
    } catch {
      setUser(null);
      setDoctorProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await api.post<{ token: string; user: User; doctorProfile: Doctor | null }>('/auth/login', {
      email,
      password,
    });
    setInMemoryToken(res.data.token);
    setUser(res.data.user);
    setDoctorProfile(res.data.doctorProfile);
    getClinicSocket();
    return res.data.user;
  }, []);

  const demoLogin = useCallback(async (role: UserRole): Promise<User> => {
    const res = await api.post<{ token: string; user: User; doctorProfile: Doctor | null }>('/auth/demo-login', {
      role,
    });
    setInMemoryToken(res.data.token);
    setUser(res.data.user);
    setDoctorProfile(res.data.doctorProfile);
    getClinicSocket();
    return res.data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      mobile: string;
      age: number | string;
      gender: string;
      password: string;
      confirmPassword: string;
    }): Promise<User> => {
      const res = await api.post<{ token: string; user: User }>('/auth/register', payload);
      setInMemoryToken(res.data.token);
      setUser(res.data.user);
      setDoctorProfile(null);
      getClinicSocket();
      return res.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setUser(null);
    setDoctorProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        doctorProfile,
        loading,
        language,
        setLanguage,
        login,
        demoLogin,
        register,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
