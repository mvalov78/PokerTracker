/**
 * Границы:
 * - неизвестный tool: ошибка
 * - чужие строки отфильтровываются даже если БД их вернула
 * - limit 24 возвращает 24 записи, больше 50 обрезается, меньше 1 поднимается до 1
 * - position 999 отдаётся как null
 * - статистика считает profit/ROI только по своим турнирам
 * - статистика фильтруется по name_contains и tournament_type
 * - банкролл без транзакций считается по прибыли турниров
 * - банкролл с транзакциями суммирует signed amounts
 * - нет admin client: ошибка базы
 */

import { createAdminClient } from "@/lib/supabase";
import { executePokerQueryTool } from "@/services/pokerQueryTools";

jest.mock("@/lib/supabase", () => ({
  createAdminClient: jest.fn(),
}));

const mockCreateAdminClient = createAdminClient as jest.Mock;

function createQueryResult(result: { data: unknown; error: unknown }) {
  const builder = Promise.resolve(result) as Promise<typeof result> & {
    select: jest.Mock;
    eq: jest.Mock;
    order: jest.Mock;
    ilike: jest.Mock;
    gte: jest.Mock;
    lte: jest.Mock;
  };
  builder.select = jest.fn(() => builder);
  builder.eq = jest.fn(() => builder);
  builder.order = jest.fn(() => builder);
  builder.ilike = jest.fn(() => builder);
  builder.gte = jest.fn(() => builder);
  builder.lte = jest.fn(() => builder);
  return builder;
}

describe("executePokerQueryTool", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects unknown tools", async () => {
    await expect(
      executePokerQueryTool("user-1", "drop_table", {}),
    ).rejects.toThrow("Unknown tool");
  });

  it("throws when database client is missing", async () => {
    mockCreateAdminClient.mockReturnValue(null);
    await expect(
      executePokerQueryTool("user-1", "list_tournaments", { limit: 10 }),
    ).rejects.toThrow("База данных недоступна");
  });

  it("returns only current user tournaments and hides unknown place", async () => {
    const builder = createQueryResult({
      data: [
        {
          id: "t1",
          user_id: "user-1",
          name: "Sunday Special",
          date: "2026-12-01T18:00:00.000Z",
          venue: "Aria",
          buyin: 100,
          tournament_type: "freezeout",
          tournament_results: [
            { position: 999, payout: 250, profit: 150, roi: 150 },
          ],
        },
        {
          id: "t2",
          user_id: "other-user",
          name: "Secret Event",
          date: "2026-12-02T18:00:00.000Z",
          venue: "Aria",
          buyin: 500,
          tournament_type: "freezeout",
          tournament_results: [],
        },
      ],
      error: null,
    });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    const result = (await executePokerQueryTool("user-1", "list_tournaments", {
      limit: 50,
      venue: null,
      name_contains: null,
      date_from: null,
      date_to: null,
      result_status: "all",
    })) as {
      tournaments: Array<{ name: string; result: { position: number | null } }>;
    };

    expect(builder.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(result.tournaments).toHaveLength(1);
    expect(result.tournaments[0].name).toBe("Sunday Special");
    expect(result.tournaments[0].result.position).toBeNull();
  });

  it("returns 24 tournaments when the user asks for 24", async () => {
    const rows = Array.from({ length: 30 }, (_, index) => ({
      id: `t${index + 1}`,
      user_id: "user-1",
      name: `Tournament ${index + 1}`,
      date: `2026-12-${String((index % 28) + 1).padStart(2, "0")}T18:00:00.000Z`,
      venue: "Aria",
      buyin: 100,
      tournament_type: "freezeout",
      tournament_results: [],
    }));
    const builder = createQueryResult({ data: rows, error: null });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    const result = (await executePokerQueryTool("user-1", "list_tournaments", {
      limit: 24,
      venue: null,
      name_contains: null,
      date_from: null,
      date_to: null,
      result_status: "all",
    })) as { total_matched: number; tournaments: Array<{ name: string }> };

    expect(result.total_matched).toBe(30);
    expect(result.tournaments).toHaveLength(24);
    expect(result.tournaments[0].name).toBe("Tournament 1");
    expect(result.tournaments[23].name).toBe("Tournament 24");
  });

  it("uses default 10 tournaments when limit is null", async () => {
    const rows = Array.from({ length: 15 }, (_, index) => ({
      id: `t${index + 1}`,
      user_id: "user-1",
      name: `Tournament ${index + 1}`,
      date: "2026-12-01T18:00:00.000Z",
      venue: "Aria",
      buyin: 100,
      tournament_type: "freezeout",
      tournament_results: [],
    }));
    const builder = createQueryResult({ data: rows, error: null });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    const result = (await executePokerQueryTool("user-1", "list_tournaments", {
      limit: null,
      venue: null,
      name_contains: null,
      date_from: null,
      date_to: null,
      result_status: "all",
    })) as { tournaments: unknown[] };

    expect(result.tournaments).toHaveLength(10);
  });

  it("clamps list limit above 50 down to 50", async () => {
    const rows = Array.from({ length: 60 }, (_, index) => ({
      id: `t${index + 1}`,
      user_id: "user-1",
      name: `Tournament ${index + 1}`,
      date: "2026-12-01T18:00:00.000Z",
      venue: "Aria",
      buyin: 100,
      tournament_type: "freezeout",
      tournament_results: [],
    }));
    const builder = createQueryResult({ data: rows, error: null });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    const result = (await executePokerQueryTool("user-1", "list_tournaments", {
      limit: 80,
      venue: null,
      name_contains: null,
      date_from: null,
      date_to: null,
      result_status: "all",
    })) as { tournaments: unknown[] };

    expect(result.tournaments).toHaveLength(50);
  });

  it("calculates stats for the current user", async () => {
    const builder = createQueryResult({
      data: [
        {
          id: "t1",
          user_id: "user-1",
          name: "A",
          date: "2026-12-01T18:00:00.000Z",
          venue: "Aria",
          buyin: 100,
          tournament_results: [
            { position: 1, payout: 300, profit: 200, roi: 200 },
          ],
        },
        {
          id: "t2",
          user_id: "user-1",
          name: "B",
          date: "2026-11-01T18:00:00.000Z",
          venue: "Aria",
          buyin: 100,
          tournament_results: null,
        },
      ],
      error: null,
    });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    const stats = (await executePokerQueryTool(
      "user-1",
      "get_tournament_stats",
      {
        venue: null,
        date_from: null,
        date_to: null,
      },
    )) as { profit: number; roi: number; best_position: number };

    expect(stats.profit).toBe(100);
    expect(stats.roi).toBe(50);
    expect(stats.best_position).toBe(1);
  });

  it("filters stats by tournament name and type", async () => {
    const builder = createQueryResult({
      data: [
        {
          id: "t1",
          user_id: "user-1",
          name: "sat hr",
          date: "2026-12-01T18:00:00.000Z",
          venue: "PokerStars",
          buyin: 50,
          tournament_type: "satellite",
          tournament_results: [
            { position: 1, payout: 200, profit: 150, roi: 300 },
          ],
        },
      ],
      error: null,
    });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    await executePokerQueryTool("user-1", "get_tournament_stats", {
      venue: null,
      date_from: null,
      date_to: null,
      name_contains: "sat",
      tournament_type: "satellite",
    });

    expect(builder.ilike).toHaveBeenCalledWith("name", "%sat%");
    expect(builder.eq).toHaveBeenCalledWith("tournament_type", "satellite");
  });

  it("falls back to tournament profit when bankroll is empty", async () => {
    const from = jest.fn((table: string) => {
      if (table === "bankroll_transactions") {
        return createQueryResult({ data: [], error: null });
      }
      return createQueryResult({
        data: [
          {
            id: "t1",
            user_id: "user-1",
            name: "A",
            date: "2026-12-01T18:00:00.000Z",
            venue: "Aria",
            buyin: 100,
            tournament_results: [
              { position: 3, payout: 40, profit: -60, roi: -60 },
            ],
          },
        ],
        error: null,
      });
    });
    mockCreateAdminClient.mockReturnValue({ from });

    const summary = (await executePokerQueryTool(
      "user-1",
      "get_bankroll_summary",
      {},
    )) as { source: string; current_balance: number };

    expect(summary.source).toBe("tournaments");
    expect(summary.current_balance).toBe(-60);
  });

  it("summarizes signed bankroll transactions", async () => {
    const builder = createQueryResult({
      data: [
        {
          id: "tx1",
          user_id: "user-1",
          type: "deposit",
          amount: 1000,
          description: "start",
          created_at: "2026-12-01T00:00:00.000Z",
        },
        {
          id: "tx2",
          user_id: "user-1",
          type: "tournament_buyin",
          amount: 200,
          description: "buyin",
          created_at: "2026-12-02T00:00:00.000Z",
        },
        {
          id: "tx3",
          user_id: "other",
          type: "deposit",
          amount: 9999,
          description: "foreign",
          created_at: "2026-12-02T00:00:00.000Z",
        },
      ],
      error: null,
    });
    mockCreateAdminClient.mockReturnValue({ from: jest.fn(() => builder) });

    const summary = (await executePokerQueryTool(
      "user-1",
      "get_bankroll_summary",
      {},
    )) as { source: string; current_balance: number };

    expect(summary.source).toBe("bankroll_transactions");
    expect(summary.current_balance).toBe(800);
  });
});
