/**
 * Границы:
 * - гайд и HTML-источник PDF называют подтверждённого бота
 * - старые имена TestPokerTrackerBot и YourPokerTrackerBot отсутствуют
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TELEGRAM_BOT_USERNAME } from "@/lib/publicApp";

const readDoc = (name: string) =>
  readFileSync(join(process.cwd(), "docs", name), "utf8");

describe("user-facing guides", () => {
  it.each([
    "NEW_USER_GUIDE.md",
    "instrukciya-dlya-druzej.html",
  ])("%s names the live bot and omits old bot names", (fileName) => {
    const source = readDoc(fileName);

    expect(source).toContain(`@${TELEGRAM_BOT_USERNAME}`);
    expect(source).toContain(`https://t.me/${TELEGRAM_BOT_USERNAME}`);
    expect(source).not.toContain("TestPokerTrackerBot");
    expect(source).not.toContain("YourPokerTrackerBot");
  });
});
