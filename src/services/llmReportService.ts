/**
 * Loads the current user's poker data and turns it into an Excel or PDF file.
 * The model only chooses the report; the server builds the file.
 */

import {
  buildReportFile,
  buildReportFilename,
  normalizeReportFormat,
  type ReportFile,
  type ReportTable,
} from "@/services/llmReportExport";
import {
  asOptionalString,
  asRecord,
  getResult,
  loadUserBankrollTransactions,
  loadUserTournaments,
  POSITION_UNKNOWN,
  roundMoney,
  serializeTournament,
  toSignedAmount,
} from "@/services/pokerQueryData";
import { executePokerQueryTool } from "@/services/pokerQueryTools";

const MAX_EXPORT_ROWS = 200;

export interface LlmExportResult {
  summary: {
    exported: true;
    filename: string;
    format: string;
    report: string;
    rows: number;
  };
  file: ReportFile;
}

export async function executeLlmExport(
  userId: string,
  rawArgs: unknown,
): Promise<LlmExportResult> {
  const args = asRecord(rawArgs);
  const format = normalizeReportFormat(args.format);
  const report = asOptionalString(args.report);
  if (!format || !report) {
    throw new Error("Нужно указать format xlsx/pdf и тип отчёта");
  }

  const table = await buildReportTable(userId, report, args);
  const filename = buildReportFilename(
    report,
    format,
    asOptionalString(args.filename),
  );
  const file = await buildReportFile(table, format, filename);

  return {
    summary: {
      exported: true,
      filename,
      format,
      report,
      rows: table.rows.length,
    },
    file,
  };
}

async function buildReportTable(
  userId: string,
  report: string,
  args: Record<string, unknown>,
): Promise<ReportTable> {
  switch (report) {
    case "tournaments":
      return buildTournamentsTable(userId, args);
    case "stats":
      return buildStatsTable(userId, args);
    case "bankroll":
      return buildBankrollTable(userId);
    case "transactions":
      return buildTransactionsTable(userId, args);
    default:
      throw new Error(`Неизвестный тип отчёта: ${report}`);
  }
}

async function buildTournamentsTable(
  userId: string,
  args: Record<string, unknown>,
): Promise<ReportTable> {
  const tournaments = await loadUserTournaments(userId, args);
  const resultStatus = asOptionalString(args.result_status) || "all";
  const filtered = tournaments.filter((tournament) => {
    const hasResult = Boolean(getResult(tournament));
    if (resultStatus === "with_result") {
      return hasResult;
    }
    if (resultStatus === "without_result") {
      return !hasResult;
    }
    return true;
  });
  const limit = clampExportLimit(args.limit);
  const rows = filtered.slice(0, limit).map((tournament) => {
    const item = serializeTournament(tournament);
    return [
      item.name,
      formatDate(item.date),
      item.venue || "",
      item.buyin,
      item.type || "",
      item.result?.position ?? "",
      item.result?.payout ?? "",
      item.result?.profit ?? "",
      item.result?.roi ?? "",
    ];
  });

  return {
    title: "Турниры",
    headers: [
      "Турнир",
      "Дата",
      "Площадка",
      "Бай-ин",
      "Тип",
      "Место",
      "Выигрыш",
      "Профит",
      "ROI",
    ],
    rows,
  };
}

async function buildStatsTable(
  userId: string,
  args: Record<string, unknown>,
): Promise<ReportTable> {
  const stats = (await executePokerQueryTool(
    userId,
    "get_tournament_stats",
    args,
  )) as Record<string, unknown>;

  return {
    title: "Статистика турниров",
    headers: ["Показатель", "Значение"],
    rows: [
      ["Турниров", numberOrEmpty(stats.total_tournaments)],
      ["Завершено", numberOrEmpty(stats.completed_tournaments)],
      ["Бай-ины", numberOrEmpty(stats.total_buyin)],
      ["Выигрыши", numberOrEmpty(stats.total_winnings)],
      ["Профит", numberOrEmpty(stats.profit)],
      ["ROI", numberOrEmpty(stats.roi)],
      ["ITM %", numberOrEmpty(stats.itm_rate)],
      [
        "Лучшее место",
        stats.best_position === POSITION_UNKNOWN
          ? ""
          : numberOrEmpty(stats.best_position),
      ],
      ["Лучший выигрыш", numberOrEmpty(stats.best_payout)],
    ],
  };
}

async function buildBankrollTable(userId: string): Promise<ReportTable> {
  const summary = (await executePokerQueryTool(
    userId,
    "get_bankroll_summary",
    {},
  )) as Record<string, unknown>;

  return {
    title: "Банкролл",
    headers: ["Показатель", "Значение"],
    rows: Object.entries(summary).map(([key, value]) => [
      key,
      value == null ? "" : String(value),
    ]),
  };
}

async function buildTransactionsTable(
  userId: string,
  args: Record<string, unknown>,
): Promise<ReportTable> {
  const typeFilter = asOptionalString(args.type);
  const limit = clampExportLimit(args.limit);
  const transactions = (await loadUserBankrollTransactions(userId))
    .filter((transaction) => !typeFilter || transaction.type === typeFilter)
    .slice(0, limit)
    .map((transaction) => [
      formatDate(transaction.created_at),
      transaction.type,
      roundMoney(toSignedAmount(transaction.type, transaction.amount)),
      transaction.description || "",
    ]);

  return {
    title: "Транзакции банкролла",
    headers: ["Дата", "Тип", "Сумма", "Описание"],
    rows: transactions,
  };
}

function clampExportLimit(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return MAX_EXPORT_ROWS;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return MAX_EXPORT_ROWS;
  }
  return Math.min(MAX_EXPORT_ROWS, Math.max(1, Math.trunc(parsed)));
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString("ru-RU");
}

function numberOrEmpty(value: unknown): string | number {
  return typeof value === "number" ? value : "";
}
