/**
 * @jest-environment node
 *
 * Границы:
 * - xls/excel нормализуются в xlsx
 * - неизвестный формат отклоняется
 * - имя файла очищается и получает расширение
 * - xlsx содержит заголовки и строки
 * - pdf начинается с %PDF и поддерживает кириллицу через встроенный шрифт
 * - пустая таблица всё равно создаёт файл
 */

import ExcelJS from "exceljs";
import {
  buildReportFile,
  buildReportFilename,
  normalizeReportFormat,
} from "@/services/llmReportExport";

describe("llmReportExport", () => {
  it("normalizes spreadsheet aliases to xlsx", () => {
    expect(normalizeReportFormat("xls")).toBe("xlsx");
    expect(normalizeReportFormat("Excel")).toBe("xlsx");
    expect(normalizeReportFormat("pdf")).toBe("pdf");
    expect(normalizeReportFormat("csv")).toBeNull();
  });

  it("builds a safe filename with the chosen extension", () => {
    expect(buildReportFilename("tournaments", "xlsx", "мои турниры.xlsx")).toBe(
      "pokertracker-tournaments-" +
        new Date().toISOString().slice(0, 10) +
        ".xlsx",
    );
    expect(buildReportFilename("stats", "pdf", "roi-report")).toBe(
      "roi-report.pdf",
    );
  });

  it("writes tournament rows into an xlsx workbook", async () => {
    const file = await buildReportFile(
      {
        title: "Турниры",
        headers: ["Турнир", "Бай-ин"],
        rows: [["Sunday Special", 100]],
      },
      "xlsx",
      "tournaments.xlsx",
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    const sheet = workbook.getWorksheet("Турниры");
    expect(file.filename).toBe("tournaments.xlsx");
    expect(sheet?.getRow(1).getCell(1).value).toBe("Турнир");
    expect(sheet?.getRow(2).getCell(1).value).toBe("Sunday Special");
    expect(sheet?.getRow(2).getCell(2).value).toBe(100);
  });

  it("writes a PDF that starts with the PDF header", async () => {
    const file = await buildReportFile(
      {
        title: "Статистика",
        headers: ["Показатель", "Значение"],
        rows: [["ROI", 12]],
      },
      "pdf",
      "stats.pdf",
    );

    expect(file.buffer.subarray(0, 4).toString()).toBe("%PDF");
    expect(file.mimeType).toBe("application/pdf");
  });

  it("creates an empty report file when there are no rows", async () => {
    const file = await buildReportFile(
      {
        title: "Турниры",
        headers: ["Турнир"],
        rows: [],
      },
      "xlsx",
      "empty.xlsx",
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    expect(workbook.getWorksheet("Турниры")?.rowCount).toBe(1);
  });
});
