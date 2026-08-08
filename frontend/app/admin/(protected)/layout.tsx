"use client";

import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { useRequireAuth } from "@/hooks/useAuth";

export default function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const { ready, logout } = useRequireAuth();

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper-50">
        <p className="text-sm text-ink-700/60">Checking your session…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-paper-50">
      <AdminSidebar onLogout={logout} />
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
