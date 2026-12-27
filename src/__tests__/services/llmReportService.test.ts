/**
 * @jest-environment node
 *
 * Границы:
 * - нет format/report: ошибка
 * - неизвестный тип отчёта: ошибка
 * - экспорт турниров берёт только данные текущего пользователя
 * - limit 5 оставляет 5 строк
 * - чужие турниры не попадают в файл
 */

import ExcelJS from "exceljs";
import { createAdminClient } from "@/lib/supabase";
import { executeLlmExport } from "@/services/llmReportService";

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

describe("executeLlmExport", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects a request without format and report", async () => {
    await expect(executeLlmExport("user-1", {})).rejects.toThrow(
      "Нужно указать format",
    );
  });

  it("rejects an unknown report type", async () => {
    await expect(
      executeLlmExport("user-1", { format: "xlsx", report: "secrets" }),
    ).rejects.toThrow("Неизвестный тип отчёта");
  });

  it("exports only the current user's tournaments", async () => {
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
            { position: 3, payout: 250, profit: 150, roi: 150 },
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

    const result = await executeLlmExport("user-1", {
      format: "xlsx",
      report: "tournaments",
      limit: 10,
    });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(result.file.buffer);
    const sheet = workbook.getWorksheet("Турниры");
    expect(result.summary.rows).toBe(1);
    expect(sheet?.getRow(1).getCell(3).value).toBe("Серия");
    expect(sheet?.getRow(2).getCell(1).value).toBe("Sunday Special");
    expect(sheet?.getRow(3).getCell(1).value).toBeFalsy();
  });

  it("respects the requested export limit", async () => {
    const rows = Array.from({ length: 8 }, (_, index) => ({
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

    const result = await executeLlmExport("user-1", {
      format: "pdf",
      report: "tournaments",
      limit: 5,
    });

    expect(result.summary.rows).toBe(5);
    expect(result.file.filename.endsWith(".pdf")).toBe(true);
    expect(result.file.buffer.subarray(0, 4).toString()).toBe("%PDF");
  });
});
