/**
 * Границы clampLimit:
 * - null/undefined/пустая строка/нечисло: default 10
 * - 24 остаётся 24
 * - 50 остаётся 50
 * - больше 50 обрезается до 50
 * - 0 и отрицательные поднимаются до 1
 * - дробное 24.9 усекается до 24
 */

import { clampLimit, MAX_LIST_LIMIT } from "@/services/pokerQueryData";

describe("clampLimit", () => {
  it("uses default 10 for missing or non-numeric values", () => {
    expect(clampLimit(null)).toBe(10);
    expect(clampLimit(undefined)).toBe(10);
    expect(clampLimit("")).toBe(10);
    expect(clampLimit("abc")).toBe(10);
  });

  it("keeps an explicit request for 24 tournaments", () => {
    expect(clampLimit(24)).toBe(24);
  });

  it("allows the maximum list size", () => {
    expect(clampLimit(MAX_LIST_LIMIT)).toBe(50);
  });

  it("clamps values above the maximum", () => {
    expect(clampLimit(80)).toBe(50);
  });

  it("raises values below 1 up to 1", () => {
    expect(clampLimit(0)).toBe(1);
    expect(clampLimit(-5)).toBe(1);
  });

  it("truncates fractional limits", () => {
    expect(clampLimit(24.9)).toBe(24);
  });
});
