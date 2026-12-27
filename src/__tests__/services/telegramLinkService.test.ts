/**
 * Границы:
 * - неверный, просроченный или уже использованный код отклоняется
 * - веб-аккаунт уже привязан к другому Telegram: отказ
 * - Telegram уже привязан к обычному чужому профилю: отказ
 * - Telegram уже есть у автосозданного бот-профиля: турниры переносятся на веб-аккаунт
 * - свободный Telegram привязывается к целевому профилю
 */

import { telegramProfileEmail } from "@/lib/telegramProfile";
import { linkTelegramAccount } from "@/services/telegramLinkService";

const mockFrom = jest.fn();
const mockGetUserById = jest.fn();

jest.mock("@/lib/supabase", () => ({
  createAdminClient: () => ({
    from: (...args: unknown[]) => mockFrom(...args),
    auth: {
      admin: {
        getUserById: (...args: unknown[]) => mockGetUserById(...args),
      },
    },
  }),
}));

function chain(result: { data?: unknown; error?: unknown }) {
  const api: any = {
    select: jest.fn(() => api),
    insert: jest.fn(() => api),
    update: jest.fn(() => api),
    delete: jest.fn(() => api),
    eq: jest.fn(() => api),
    single: jest.fn(async () => result),
    maybeSingle: jest.fn(async () => result),
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve(result).then(resolve),
  };
  return api;
}

describe("linkTelegramAccount", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects an unknown linking code", async () => {
    mockFrom.mockReturnValueOnce(chain({ data: null, error: { message: "no" } }));

    const result = await linkTelegramAccount(1001, "BADCODE");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Invalid linking code");
  });

  it("rejects an expired linking code", async () => {
    mockFrom.mockReturnValueOnce(
      chain({
        data: {
          user_id: "web-user",
          expires_at: "2020-01-01T00:00:00.000Z",
          is_used: false,
        },
      }),
    );

    const result = await linkTelegramAccount(1001, "OLDCODE");
    expect(result.error).toBe("Linking code has expired");
  });

  it("refuses to overwrite a web account that already has another Telegram", async () => {
    mockFrom
      .mockReturnValueOnce(
        chain({
          data: {
            user_id: "web-user",
            expires_at: "2099-01-01T00:00:00.000Z",
            is_used: false,
          },
        }),
      )
      .mockReturnValueOnce(
        chain({
          data: { id: "web-user", username: "web", telegram_id: 2002 },
        }),
      );

    const result = await linkTelegramAccount(1001, "CODE1234");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/already linked to another Telegram/);
  });

  it("refuses to steal a Telegram account from a real user", async () => {
    mockFrom
      .mockReturnValueOnce(
        chain({
          data: {
            user_id: "web-user",
            expires_at: "2099-01-01T00:00:00.000Z",
            is_used: false,
          },
        }),
      )
      .mockReturnValueOnce(
        chain({
          data: { id: "web-user", username: "web", telegram_id: null },
        }),
      )
      .mockReturnValueOnce(chain({ data: { id: "other-web-user" } }));
    mockGetUserById.mockResolvedValue({
      data: { user: { email: "friend@example.com" } },
      error: null,
    });

    const result = await linkTelegramAccount(1001, "CODE1234");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/already linked to another user/);
  });

  it("moves tournaments from an auto-created Telegram profile", async () => {
    const tournamentUpdate = chain({ data: null, error: null });
    const bankrollUpdate = chain({ data: null, error: null });
    const sourcePrefs = chain({ data: { preferences: {} } });
    const targetPrefs = chain({ data: { preferences: {} } });
    const clearTelegram = chain({ data: null, error: null });
    const setTelegram = chain({ data: null, error: null });
    const markUsed = chain({ data: null, error: null });

    mockFrom
      .mockReturnValueOnce(
        chain({
          data: {
            user_id: "web-user",
            expires_at: "2099-01-01T00:00:00.000Z",
            is_used: false,
          },
        }),
      )
      .mockReturnValueOnce(
        chain({
          data: { id: "web-user", username: "web", telegram_id: null },
        }),
      )
      .mockReturnValueOnce(chain({ data: { id: "auto-user" } }))
      .mockReturnValueOnce(tournamentUpdate)
      .mockReturnValueOnce(bankrollUpdate)
      .mockReturnValueOnce(sourcePrefs)
      .mockReturnValueOnce(targetPrefs)
      .mockReturnValueOnce(clearTelegram)
      .mockReturnValueOnce(setTelegram)
      .mockReturnValueOnce(markUsed);

    mockGetUserById.mockResolvedValue({
      data: { user: { email: telegramProfileEmail(1001) } },
      error: null,
    });

    const result = await linkTelegramAccount(1001, "CODE1234");
    expect(result.ok).toBe(true);
    expect(tournamentUpdate.update).toHaveBeenCalledWith({ user_id: "web-user" });
    expect(tournamentUpdate.eq).toHaveBeenCalledWith("user_id", "auto-user");
    expect(setTelegram.update).toHaveBeenCalledWith({ telegram_id: 1001 });
  });
});
