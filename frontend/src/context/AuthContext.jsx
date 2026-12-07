import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

const TOKEN_STORAGE_KEY = "auth_token";
const USER_STORAGE_KEY = "auth_user";

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(() => readStoredUser());
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY))
  );

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      if (!token) {
        if (active) setCheckingSession(false);
        return;
      }

      try {
        const res = await api.get("/auth/me");
        if (active && res.data?.user) {
          setUser(res.data.user);
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.data.user));
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    }

    verifySession();
    return () => {
      active = false;
    };
  }, [token, clearSession]);

  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    persistSession(res.data.token, res.data.user);
    return res.data;
  };

  const register = async ({ name, email, password, confirmPassword }) => {
    const endpoint = "/auth/register";
    if (import.meta.env.DEV) {
      console.log("[FRONTEND 03] Registration API URL", `${api.defaults.baseURL}${endpoint}`);
      console.log("[FRONTEND 04] Sending registration request", { hasName: Boolean(name), hasEmail: Boolean(email) });
    }
    const res = await api.post(endpoint, {
      name,
      email,
      password,
      confirmPassword,
    });
    if (import.meta.env.DEV) {
      console.log("[FRONTEND 05] API response status", res.status);
      console.log("[FRONTEND 06] Sanitized API response", {
        message: res.data?.message || null,
        resendAfterSeconds: res.data?.resendAfterSeconds ?? null,
      });
    }
    return res.data;
  };

  const verifyOtp = async ({ email, otp }) => {
    const res = await api.post("/auth/verify-otp", { email, otp });
    if (res.data?.token && res.data?.user) {
      persistSession(res.data.token, res.data.user);
    }
    return res.data;
  };

  const resendOtp = async (email) => {
    const res = await api.post("/auth/resend-otp", { email });
    return res.data;
  };

  const googleLogin = async (credential) => {
    const res = await api.post("/auth/google", { token: credential });
    persistSession(res.data.token, res.data.user);
    return res.data;
  };

  const forgotPassword = async (email) => {
    const res = await api.post("/auth/forgot-password", { email });
    return res.data;
  };

  const verifyResetOtp = async ({ email, otp }) => {
    const res = await api.post("/auth/verify-reset-otp", { email, otp });
    return res.data;
  };

  const resetPassword = async ({ email, resetToken, newPassword, confirmPassword }) => {
    const res = await api.post("/auth/reset-password", {
      email,
      resetToken,
      newPassword,
      confirmPassword,
    });
    return res.data;
  };

  const logout = async () => {
    try {
      if (token) {
        await api.post("/auth/logout");
      }
    } catch {
      // Clear local session even if network request fails
    } finally {
      clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        checkingSession,
        login,
        register,
        verifyOtp,
        resendOtp,
        googleLogin,
        forgotPassword,
        verifyResetOtp,
        resetPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
