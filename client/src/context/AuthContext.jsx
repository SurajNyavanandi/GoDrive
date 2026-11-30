import { useState, useEffect } from 'react';
import api, { clearAuthSession } from '../api/apiClient';
import { AuthContext } from './authContextInstance';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('vt_auth_token'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuthSession();
      setToken(null);
      setUser(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);

    const initAuth = async () => {
      const storedToken = localStorage.getItem('vt_auth_token');
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');
        if (response.data?.data?.user) {
          setUser(response.data.data.user);
        }
      } catch {
        clearAuthSession();
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const login = async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    const { token: newToken, refreshToken: newRefreshToken, user: userData } = response.data.data;
    localStorage.setItem('vt_auth_token', newToken);
    if (newRefreshToken) {
      localStorage.setItem('vt_refresh_token', newRefreshToken);
    }
    setToken(newToken);
    setUser(userData);
    return userData;
  };

  const register = async (name, email, password) => {
    const response = await api.post('/auth/register', { name, email, password });
    const { token: newToken, refreshToken: newRefreshToken, user: userData } = response.data.data;
    localStorage.setItem('vt_auth_token', newToken);
    if (newRefreshToken) {
      localStorage.setItem('vt_refresh_token', newRefreshToken);
    }
    setToken(newToken);
    setUser(userData);
    return userData;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local session regardless of network outcome
    }
    clearAuthSession();
    setToken(null);
    setUser(null);
  };

  const value = {
    user,
    token,
    isAuthenticated: !!user && !!token,
    isLoading,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
