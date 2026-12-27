/**
 * Builds Excel and PDF reports from already loaded poker data.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

export type ReportFormat = "xlsx" | "pdf";

export interface ReportTable {
  title: string;
  headers: string[];
  rows: Array<Array<string | number | null>>;
}

export interface ReportFile {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}

const FONT_PATH = path.join(
  process.cwd(),
  "src/assets/fonts/NotoSans-Regular.ttf",
);

export function normalizeReportFormat(value: unknown): ReportFormat | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (["xlsx", "xls", "excel", "таблица"].includes(normalized)) {
    return "xlsx";
  }
  if (normalized === "pdf") {
    return "pdf";
  }
  return null;
}

export function buildReportFilename(
  report: string,
  format: ReportFormat,
  requestedName?: string | null,
): string {
  const fallback = `pokertracker-${report}-${new Date().toISOString().slice(0, 10)}`;
  const raw = (requestedName || fallback).replace(/\.(xlsx|xls|pdf)$/i, "");
  const safe = raw.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${safe || fallback}.${format}`;
}

export async function buildReportFile(
  table: ReportTable,
  format: ReportFormat,
  filename: string,
): Promise<ReportFile> {
  if (format === "xlsx") {
    return {
      filename,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: await buildXlsxBuffer(table),
    };
  }

  return {
    filename,
    mimeType: "application/pdf",
    buffer: await buildPdfBuffer(table),
  };
}

async function buildXlsxBuffer(table: ReportTable): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sanitizeSheetName(table.title));
  sheet.addRow(table.headers);
  sheet.getRow(1).font = { bold: true };
  for (const row of table.rows) {
    sheet.addRow(row.map((cell) => (cell == null ? "" : cell)));
  }
  sheet.columns.forEach((column) => {
    column.width = 18;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function buildPdfBuffer(table: ReportTable): Promise<Buffer> {
  if (!existsSync(FONT_PATH)) {
    throw new Error("REPORT_FONT_MISSING");
  }

  const { default: PDFDocument } = await import("pdfkit");
  const doc = new PDFDocument({ margin: 36, size: "A4" });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.registerFont("NotoSans", FONT_PATH);
  doc.font("NotoSans").fontSize(16).text(table.title);
  doc.moveDown(0.6);
  doc.fontSize(9);

  writePdfRow(doc, table.headers, true);
  if (table.rows.length === 0) {
    doc.moveDown(0.4);
    doc.text("Нет данных для выгрузки.");
  } else {
    for (const row of table.rows) {
      if (doc.y > doc.page.height - 48) {
        doc.addPage();
        doc.font("NotoSans").fontSize(9);
        writePdfRow(doc, table.headers, true);
      }
      writePdfRow(
        doc,
        row.map((cell) => (cell == null ? "" : String(cell))),
        false,
      );
    }
  }

  doc.end();
  return done;
}

function writePdfRow(
  doc: PDFKit.PDFDocument,
  cells: Array<string | number>,
  bold: boolean,
) {
  const usableWidth =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const columnWidth = usableWidth / Math.max(cells.length, 1);
  const startX = doc.page.margins.left;
  const startY = doc.y;
  let maxHeight = 12;

  cells.forEach((cell, index) => {
    const text = String(cell);
    const height = doc.heightOfString(text, { width: columnWidth - 6 });
    maxHeight = Math.max(maxHeight, height);
    doc.text(text, startX + index * columnWidth, startY, {
      width: columnWidth - 6,
      continued: false,
    });
  });

  doc.y = startY + maxHeight + (bold ? 6 : 4);
}

function sanitizeSheetName(title: string): string {
  const cleaned = title.replace(/[*?:\\/[\]]/g, " ").trim();
  return (cleaned || "Report").slice(0, 31);
}
