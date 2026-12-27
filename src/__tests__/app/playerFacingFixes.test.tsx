/**
 * Границы:
 * - настройки показывают блок связки Telegram
 * - страница входа не показывает демо email и пароль
 * - главная не показывает банкролл и админ-ссылки обычному игроку
 * - админ видит ссылки на админку
 * - layout админки закрыт без роли admin
 * - /bankroll не показывает тестовые транзакции
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import AdminLayout from "@/app/admin/layout";
import AuthPage from "@/app/auth/page";
import HomePage from "@/app/page";
import SettingsPage from "@/app/settings/page";
import HomeAdminLinks from "@/components/HomeAdminLinks";
import Navigation from "@/components/ui/Navigation";
import { ToastProvider } from "@/components/ui/Toast";

const mockUseAuth = jest.fn();

jest.mock("@/hooks/useAuth", () => {
  const actual = jest.requireActual("@/hooks/useAuth");
  return {
    ...actual,
    useAuth: () => mockUseAuth(),
    ProtectedRoute: ({
      children,
      requireAdmin = false,
    }: {
      children: React.ReactNode;
      requireAdmin?: boolean;
    }) => {
      const auth = mockUseAuth();
      if (!auth.isAuthenticated) {
        return <div>Требуется авторизация</div>;
      }
      if (requireAdmin && !auth.isAdmin) {
        return <div>Доступ запрещен</div>;
      }
      return <>{children}</>;
    },
  };
});

jest.mock("@/components/TelegramIntegration", () => ({
  __esModule: true,
  default: () => <div>Telegram Интеграция</div>,
}));

function playerAuth() {
  return {
    user: { id: "player-1", email: "player@example.com" },
    profile: { username: "player", role: "player" },
    isAuthenticated: true,
    isAdmin: false,
    isLoading: false,
    signOut: jest.fn(),
  };
}

function adminAuth() {
  return {
    ...playerAuth(),
    profile: { username: "admin", role: "admin" },
    isAdmin: true,
  };
}

describe("player-facing fixes", () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue(playerAuth());
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, telegram: null }),
    });
  });

  it("mounts Telegram linking on the settings page", () => {
    render(
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>,
    );

    expect(screen.getByText("Telegram Интеграция")).toBeInTheDocument();
  });

  it("does not show demo credentials on the login page", () => {
    mockUseAuth.mockReturnValue({
      ...playerAuth(),
      user: null,
      isAuthenticated: false,
      signIn: jest.fn(),
      signUp: jest.fn(),
    });

    render(
      <ToastProvider>
        <AuthPage />
      </ToastProvider>,
    );

    expect(screen.queryByText(/Демо данные для входа/)).not.toBeInTheDocument();
    expect(screen.queryByText(/player@example.com/)).not.toBeInTheDocument();
    expect(screen.queryByText(/password123/)).not.toBeInTheDocument();
  });

  it("hides admin links from ordinary players on the home page", () => {
    render(<HomePage />);

    expect(screen.queryByText("Админ панель")).not.toBeInTheDocument();
    expect(screen.queryByText("Настройка")).not.toBeInTheDocument();
    expect(screen.queryByText("Банкролл")).not.toBeInTheDocument();
  });

  it("shows admin links to administrators", () => {
    mockUseAuth.mockReturnValue(adminAuth());
    render(<HomeAdminLinks />);

    expect(screen.getByText("Админ панель")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Админ панель" })).toHaveAttribute(
      "href",
      "/admin/bot",
    );
  });

  it("blocks admin pages without an admin role", () => {
    render(
      <AdminLayout>
        <div>Секретная админка</div>
      </AdminLayout>,
    );

    expect(screen.getByText("Доступ запрещен")).toBeInTheDocument();
    expect(screen.queryByText("Секретная админка")).not.toBeInTheDocument();
  });

  it("lets an admin open admin pages", () => {
    mockUseAuth.mockReturnValue(adminAuth());
    render(
      <AdminLayout>
        <div>Секретная админка</div>
      </AdminLayout>,
    );

    expect(screen.getByText("Секретная админка")).toBeInTheDocument();
  });

  it("hides the bankroll section from navigation", () => {
    render(
      <ToastProvider>
        <Navigation />
      </ToastProvider>,
    );

    expect(screen.queryByText("Банкролл")).not.toBeInTheDocument();
  });

  it("does not keep hardcoded bankroll transactions on the bankroll page", () => {
    const source = readFileSync(
      join(process.cwd(), "src/app/bankroll/page.tsx"),
      "utf8",
    );

    expect(source).toContain('redirect("/")');
    expect(source).not.toContain("Первоначальный депозит");
    expect(source).not.toContain("Sunday Million");
  });
});
