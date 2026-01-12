import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '@/services/api';
import { workSessionService } from '@/services/work-session';
import { backgroundTimerService } from '@/services/background-timer';
import { syncService } from '@/services/sync';
import { User, Worker } from '@/types';

interface AuthState {
  user: User | null;
  worker: Worker | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    worker: null,
    isLoading: true,
    isAuthenticated: false,
  });

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const token = await api.loadToken();
      if (token) {
        // Token exists, fetch user data by making a plans request
        // If token is invalid, the interceptor will clear it
        await api.getPlans();
        setState((prev) => ({
          ...prev,
          isLoading: false,
          isAuthenticated: true,
        }));
      } else {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          isAuthenticated: false,
        }));
      }
    } catch {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isAuthenticated: false,
      }));
    }
  };

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.login(email, password);

    // Initialize database (creates fresh if it was deleted on logout)
    try {
      await workSessionService.initialize();
    } catch {
      // Ignore - will be created on first use
    }

    setState({
      user: response.user,
      worker: response.worker,
      isLoading: false,
      isAuthenticated: true,
    });
  }, []);

  const logout = useCallback(async () => {
    // Stop any active work session notifications
    await backgroundTimerService.stopNotification();

    // Stop sync service
    syncService.stopListening();

    // Delete database entirely for clean slate on next login
    try {
      await workSessionService.deleteDatabase();
    } catch (error) {
      console.warn('Failed to delete database:', error);
    }

    // Logout from API and clear token
    await api.logout();

    setState({
      user: null,
      worker: null,
      isLoading: false,
      isAuthenticated: false,
    });
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
