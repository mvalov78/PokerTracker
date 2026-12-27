/**
 * Границы:
 * - регистрация передаёт emailRedirectTo на прод
 * - localhost в redirect не используется
 * - ошибка signUp возвращается вызывающему коду
 */

import { act, render, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { AUTH_EMAIL_REDIRECT_URL } from "@/lib/publicApp";

const signUp = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    refresh: jest.fn(),
  }),
}));

jest.mock("@/lib/supabase", () => ({
  createClientComponentClient: jest.fn(() => ({
    auth: {
      getUser: jest
        .fn()
        .mockResolvedValue({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: jest.fn() } },
      }),
      signInWithPassword: jest.fn(),
      signUp: (...args: unknown[]) => signUp(...args),
      signInWithOAuth: jest.fn(),
      signOut: jest.fn(),
    },
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    })),
  })),
}));

function Probe({
  onReady,
}: {
  onReady: (signUpFn: ReturnType<typeof useAuth>["signUp"]) => void;
}) {
  const { signUp: signUpFn, isLoading } = useAuth();
  if (!isLoading) {
    onReady(signUpFn);
  }
  return <div>{isLoading ? "loading" : "ready"}</div>;
}

describe("AuthProvider signUp redirect", () => {
  beforeEach(() => {
    signUp.mockReset();
    signUp.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  });

  it("sends confirmation emails to the production callback", async () => {
    let signUpFn: ReturnType<typeof useAuth>["signUp"] | undefined;
    render(
      <AuthProvider>
        <Probe
          onReady={(fn) => {
            signUpFn = fn;
          }}
        />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(signUpFn).toBeDefined();
    });

    await act(async () => {
      await signUpFn?.("player@example.com", "secret1", "player");
    });

    expect(signUp).toHaveBeenCalledWith({
      email: "player@example.com",
      password: "secret1",
      options: {
        emailRedirectTo: AUTH_EMAIL_REDIRECT_URL,
        data: { username: "player" },
      },
    });
    expect(AUTH_EMAIL_REDIRECT_URL).toBe(
      "https://poker-tracker-ashy.vercel.app/auth/callback",
    );
    expect(AUTH_EMAIL_REDIRECT_URL).not.toContain("localhost");
  });

  it("returns the signup error message", async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: { message: "User already registered" },
    });

    let signUpFn: ReturnType<typeof useAuth>["signUp"] | undefined;
    render(
      <AuthProvider>
        <Probe
          onReady={(fn) => {
            signUpFn = fn;
          }}
        />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(signUpFn).toBeDefined();
    });

    let result: Awaited<ReturnType<NonNullable<typeof signUpFn>>> | undefined;
    await act(async () => {
      result = await signUpFn?.("player@example.com", "secret1", "player");
    });
    expect(result).toEqual({
      success: false,
      error: "User already registered",
    });
  });
});
