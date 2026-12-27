/**
 * Границы:
 * - после подтверждения сессии callback ведёт на главную
 * - без сессии callback возвращает на страницу входа
 */

import { render, waitFor } from "@testing-library/react";
import AuthCallbackPage from "@/app/auth/callback/page";

const replace = jest.fn();
const getSession = jest.fn();
const exchangeCodeForSession = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    replace,
  }),
}));

jest.mock("@/lib/supabase", () => ({
  createClientComponentClient: jest.fn(() => ({
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      exchangeCodeForSession: (...args: unknown[]) =>
        exchangeCodeForSession(...args),
    },
  })),
}));

describe("Auth callback page", () => {
  beforeEach(() => {
    replace.mockReset();
    getSession.mockReset();
    exchangeCodeForSession.mockReset();
    exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    window.history.replaceState({}, "", "/auth/callback");
  });

  it("redirects home after a confirmed session", async () => {
    getSession.mockResolvedValue({
      data: { session: { user: { id: "u1" } } },
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/");
    });
  });

  it("exchanges a confirmation code before checking the session", async () => {
    window.history.replaceState({}, "", "/auth/callback?code=confirm-code");
    exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: "u1" } } },
      error: null,
    });
    getSession.mockResolvedValue({
      data: { session: { user: { id: "u1" } } },
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(exchangeCodeForSession).toHaveBeenCalledWith("confirm-code");
      expect(replace).toHaveBeenCalledWith("/");
    });
  });

  it("returns to login when confirmation did not create a session", async () => {
    getSession.mockResolvedValue({ data: { session: null } });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/auth");
    });
  });
});
