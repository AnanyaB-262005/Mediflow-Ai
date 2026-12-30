import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { clinicApi, getStoredToken, setStoredToken } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [patientProfile, setPatientProfile] = useState(null);
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const hydrateSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setPatientProfile(null);
      setDoctorProfile(null);
      setAuthLoading(false);
      return;
    }

    try {
      const data = await clinicApi.getMe();
      setUser(data.user || null);
      setPatientProfile(data.patient || null);
      setDoctorProfile(data.doctor || null);
    } catch {
      setStoredToken('');
      setUser(null);
      setPatientProfile(null);
      setDoctorProfile(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const loginAdmin = useCallback(async (email, password) => {
    const data = await clinicApi.adminLogin(email, password);
    setStoredToken(data.token);
    setUser(data.user);
    setPatientProfile(null);
    setDoctorProfile(null);
    return data.user;
  }, []);

  const loginPatient = useCallback(async (email, password) => {
    const data = await clinicApi.patientLogin(email, password);
    setStoredToken(data.token);
    setUser(data.user);
    setPatientProfile(data.patient || null);
    setDoctorProfile(null);
    return data;
  }, []);

  const loginDoctor = useCallback(async (email, password) => {
    const data = await clinicApi.doctorLogin(email, password);
    setStoredToken(data.token);
    setUser(data.user);
    setPatientProfile(null);
    setDoctorProfile(data.doctor || null);
    return data;
  }, []);

  const registerPatientAccount = useCallback(async (payload) => {
    const data = await clinicApi.patientRegister(payload);
    setStoredToken(data.token);
    setUser(data.user);
    setPatientProfile(data.patient || null);
    setDoctorProfile(null);
    return data;
  }, []);

  const logout = useCallback(() => {
    setStoredToken('');
    setUser(null);
    setPatientProfile(null);
    setDoctorProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        patientProfile,
        setPatientProfile,
        doctorProfile,
        setDoctorProfile,
        authLoading,
        isAuthenticated: Boolean(user),
        role: user?.role || null,
        loginAdmin,
        loginPatient,
        loginDoctor,
        registerPatientAccount,
        logout,
        hydrateSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
