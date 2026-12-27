"use client";

import { useAuth } from "@/hooks/useAuth";

export default function HomeAdminLinks() {
  const { isAdmin, isLoading } = useAuth();

  if (isLoading || !isAdmin) {
    return null;
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold mb-4">🤖 Telegram Bot</h2>
      <p className="text-gray-600 mb-4">Управление ботом</p>
      <div className="space-y-2">
        <a
          href="/admin/bot"
          className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 inline-block w-full text-center"
        >
          Админ панель
        </a>
        <a
          href="/admin/bot-setup"
          className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 inline-block w-full text-center"
        >
          Настройка
        </a>
      </div>
    </div>
  );
}
