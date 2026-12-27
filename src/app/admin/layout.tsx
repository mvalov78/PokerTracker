"use client";

/**
 * Layout для админ панели
 */

import type { ReactNode } from "react";
import { ProtectedRoute } from "@/hooks/useAuth";

interface AdminLayoutProps {
  children: ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <ProtectedRoute requireAdmin>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">{children}</div>
    </ProtectedRoute>
  );
}
