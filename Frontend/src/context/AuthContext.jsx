import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setStoredToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [latestFaceVerification, setLatestFaceVerification] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setProfile(data.profile || null);
      setLatestFaceVerification(data.latestFaceVerification || null);
      return data;
    } catch {
      setUser(null);
      setProfile(null);
      setLatestFaceVerification(null);
      setStoredToken(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/auth/me')
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        setProfile(data.profile || null);
        setLatestFaceVerification(data.latestFaceVerification || null);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setProfile(null);
        setLatestFaceVerification(null);
        setStoredToken(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
    });
    if (data.token) {
      setStoredToken(data.token);
    }
    setUser(data.user);
    setProfile(data.profile || null);
    return data;
  }, []);

  const signup = useCallback(async (formData, extraHeaders = {}) => {
    const data = await apiRequest('/auth/signup', {
      method: 'POST',
      body: formData,
      headers: extraHeaders,
    });
    if (data.token) {
      setStoredToken(data.token);
    }
    setUser(data.user);
    setProfile(data.profile || null);
    setLatestFaceVerification(data.faceVerification || null);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout request errors
    } finally {
      setStoredToken(null);
      setUser(null);
      setProfile(null);
      setLatestFaceVerification(null);
    }
  }, []);

  const value = {
    user,
    profile,
    latestFaceVerification,
    loading,
    isAuthenticated: Boolean(user),
    login,
    signup,
    logout,
    refreshMe,
    setUser,
    setProfile,
    setLatestFaceVerification,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
