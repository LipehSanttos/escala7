"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export interface LoggedUser {
  id: string;
  auth_user_id?: string;
  name: string;
  phone: string;
  email?: string;
  system_role?: "member" | "leader" | "admin";
  is_leader: boolean;
  is_general_admin?: boolean;
  led_department_ids?: string[];
  led_department_names?: string[];
  is_author?: boolean;
  authored_schedules_count?: number;
  roles: { id: string; name: string; department_name: string; department_id: string }[];
  dependent_ids?: string[];
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
}

interface AuthContextType {
  user: LoggedUser | null;
  loading: boolean;
  login: (
    email: string,
    password?: string
  ) => Promise<{ success: boolean; error?: string; data?: LoggedUser }>;
  register: (
    payload: RegisterPayload
  ) => Promise<{
    success: boolean;
    requiresEmailConfirmation?: boolean;
    error?: string;
    message?: string;
    data?: LoggedUser | null;
  }>;
  loginWithGoogle: (nextPath?: string) => Promise<{ success: boolean; error?: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  canManageDepartment: (departmentId: string) => boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => ({ success: false }),
  register: async () => ({ success: false }),
  loginWithGoogle: async () => ({ success: false }),
  changePassword: async () => ({ success: false }),
  logout: async () => {},
  refreshUser: async () => {},
  canManageDepartment: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<LoggedUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (data.success && data.data) {
        setUser(data.data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Limpa qualquer sessão legada insegura do localStorage
    try {
      localStorage.removeItem("iasd_user_session");
    } catch {
      // ignora em contextos sem localStorage
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        });
        const data = await res.json();
        if (!active) return;
        setUser(data.success && data.data ? data.data : null);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password?: string) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password: password || "" }),
      });
      const data = await res.json();

      if (data.success && data.data) {
        setUser(data.data);
        return { success: true, data: data.data };
      }
      return { success: false, error: data.error || "E-mail ou senha inválidos." };
    } catch {
      return { success: false, error: "Erro de conexão ao autenticar." };
    }
  };

  const register = async (payload: RegisterPayload) => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.success) {
        if (data.data) {
          setUser(data.data);
        }
        return {
          success: true,
          requiresEmailConfirmation: Boolean(data.requiresEmailConfirmation),
          message: data.message,
          data: data.data || null,
        };
      }
      return { success: false, error: data.error || "Erro ao criar conta." };
    } catch {
      return { success: false, error: "Erro de conexão ao realizar cadastro." };
    }
  };

  const loginWithGoogle = async (nextPath = "/") => {
    try {
      const supabase = createSupabaseBrowserClient();
      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        safeNext
      )}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        return { success: false, error: "Não foi possível iniciar o login com Google." };
      }
      return { success: true };
    } catch {
      return {
        success: false,
        error: "Configuração do Supabase/Google OAuth indisponível no navegador.",
      };
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!user) return { success: false, error: "Usuário deslogado." };
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      return await res.json();
    } catch {
      return { success: false, error: "Erro ao conectar com o servidor para alterar senha." };
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // mesmo em erro de rede, limpa estado local
    } finally {
      setUser(null);
    }
  };

  const canManageDepartment = (departmentId: string) => {
    if (!user) return false;
    if (user.is_general_admin) return true;
    if (!user.is_leader) return false;
    return (user.led_department_ids || []).includes(departmentId);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        loginWithGoogle,
        changePassword,
        logout,
        refreshUser,
        canManageDepartment,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);