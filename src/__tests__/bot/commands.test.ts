/**
 * Tests for bot commands
 */

import { BotCommands } from "@/bot/commands";
import { createMockBotContext } from "../mocks/telegraf";
import { mockFetch, resetFetchMock } from "../utils/testHelpers";

// Mock user settings service
jest.mock("@/services/userSettingsService", () => ({
  UserSettingsService: {
    getCurrentVenue: jest.fn(),
    updateCurrentVenue: jest.fn(),
  },
}));

jest.mock("@/services/llmSessionTaskService", () => {
  const actual = jest.requireActual("@/services/llmSessionTaskService");
  return {
    ...actual,
    interpretTournamentEdit: jest.fn(),
    interpretTournamentResult: jest.fn(),
  };
});

import {
  interpretTournamentEdit,
  interpretTournamentResult,
} from "@/services/llmSessionTaskService";
import { UserSettingsService } from "@/services/userSettingsService";

const mockInterpretTournamentEdit = interpretTournamentEdit as jest.Mock;
const mockInterpretTournamentResult = interpretTournamentResult as jest.Mock;

const mockGetCurrentVenue =
  UserSettingsService.getCurrentVenue as jest.MockedFunction<
    typeof UserSettingsService.getCurrentVenue
  >;
const mockUpdateCurrentVenue =
  UserSettingsService.updateCurrentVenue as jest.MockedFunction<
    typeof UserSettingsService.updateCurrentVenue
  >;

describe("BotCommands", () => {
  let commands: BotCommands;

  beforeEach(() => {
    commands = new BotCommands();
    jest.clearAllMocks();
    resetFetchMock();
  });

  afterEach(() => {
    resetFetchMock();
  });

  describe("start command", () => {
    it("should send welcome message", async () => {
      const ctx = createMockBotContext();

      await commands.start(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Добро пожаловать"),
        expect.objectContaining({ parse_mode: "Markdown" }),
      );
    });

    it("should include basic commands", async () => {
      const ctx = createMockBotContext();

      await commands.start(ctx as any);

      const callArgs = (ctx.reply as jest.Mock).mock.calls[0][0];
      expect(callArgs).toContain("/link");
      expect(callArgs).toContain("/register");
      expect(callArgs).toContain("/result");
      expect(callArgs).toContain("/tournaments");
      expect(callArgs).toContain("/stats");
      expect(callArgs).toContain("/venue - Текущая серия");
      expect(callArgs).toContain("/setvenue <название> - Установить серию");
    });
  });

  describe("link command", () => {
    it("should show help when no code provided", async () => {
      const ctx = createMockBotContext({
        message: {
          ...createMockBotContext().message!,
          text: "/link",
        },
      });

      await commands.link(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Связывание с веб-аккаунтом"),
        expect.objectContaining({ parse_mode: "Markdown" }),
      );
    });

    it("should process linking code", async () => {
      const ctx = createMockBotContext({
        message: {
          ...createMockBotContext().message!,
          text: "/link ABC123",
        },
      });

      mockFetch({
        success: true,
        message: "Linked successfully",
        user: {
          id: "user123",
          username: "testuser",
        },
      });

      await commands.link(ctx as any);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/telegram/link"),
        expect.any(Object),
      );
    });

    it("should handle missing telegram ID", async () => {
      const ctx = createMockBotContext({
        from: undefined,
        message: {
          ...createMockBotContext().message!,
          text: "/link ABC123",
        },
      });

      await commands.link(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Не удалось получить ваш Telegram ID"),
      );
    });

    it("should handle linking errors", async () => {
      const ctx = createMockBotContext({
        message: {
          ...createMockBotContext().message!,
          text: "/link ABC123",
        },
      });

      mockFetch({ success: false, error: "Invalid code" }, 400);

      await commands.link(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Ошибка"),
        expect.any(Object),
      );
    });
  });

  describe("showCurrentVenue command", () => {
    it("should show current venue", async () => {
      const ctx = createMockBotContext();

      mockGetCurrentVenue.mockResolvedValue("Royal Casino");

      await commands.showCurrentVenue(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Текущая серия:** Royal Casino"),
        expect.any(Object),
      );
    });

    it("should show message when no venue set", async () => {
      const ctx = createMockBotContext();

      mockGetCurrentVenue.mockResolvedValue(null);

      await commands.showCurrentVenue(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Текущая серия не установлена"),
        expect.any(Object),
      );
    });
  });

  describe("setCurrentVenue command", () => {
    it("should set venue successfully", async () => {
      const ctx = createMockBotContext({
        message: {
          ...createMockBotContext().message!,
          text: "/setvenue Royal Casino",
        },
      });

      mockUpdateCurrentVenue.mockResolvedValue({} as any);

      await commands.setCurrentVenue(ctx as any);

      expect(mockUpdateCurrentVenue).toHaveBeenCalled();
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Серия установлена"),
        expect.any(Object),
      );
    });

    it("should handle setting errors", async () => {
      const ctx = createMockBotContext({
        message: {
          ...createMockBotContext().message!,
          text: "/setvenue Test Casino",
        },
      });

      mockUpdateCurrentVenue.mockRejectedValue(new Error("Update failed"));

      await commands.setCurrentVenue(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Ошибка при установке серии"),
      );
    });
  });

  describe("settings command", () => {
    it("should show settings menu", async () => {
      const ctx = createMockBotContext();

      await commands.settings(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Настройки"),
        expect.objectContaining({
          parse_mode: "Markdown",
          reply_markup: expect.any(Object),
        }),
      );
    });

    it("should include notification settings", async () => {
      const ctx = createMockBotContext();

      await commands.settings(ctx as any);

      const callArgs = (ctx.reply as jest.Mock).mock.calls[0];
      expect(callArgs[0]).toContain("уведомлен");
    });
  });

  describe("help command", () => {
    it("should show help message", async () => {
      const ctx = createMockBotContext();

      await commands.help(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Справка"),
        expect.objectContaining({ parse_mode: "Markdown" }),
      );
    });

    it("should list available commands", async () => {
      const ctx = createMockBotContext();

      await commands.help(ctx as any);

      const callArgs = (ctx.reply as jest.Mock).mock.calls[0][0];
      expect(callArgs).toContain("/start");
      expect(callArgs).toContain("/register");
      expect(callArgs).toContain("/stats");
      expect(callArgs).toContain("Управление сериями");
      expect(callArgs).toContain("/venue - Показать текущую серию");
    });
  });

  describe("registerTournament command", () => {
    it("should start registration process", async () => {
      const ctx = createMockBotContext();

      await commands.registerTournament(ctx as any);

      expect(ctx.session.currentAction).toBe("register_tournament");
    });
  });

  describe("addResult command", () => {
    it("should check for tournaments", async () => {
      const ctx = createMockBotContext();

      mockFetch({ success: true, tournaments: [] });

      await commands.addResult(ctx as any);

      expect(ctx.reply).toHaveBeenCalled();
    });
  });

  describe("getStats command", () => {
    it("should show user statistics without venue filter", async () => {
      const ctx = createMockBotContext();

      mockGetCurrentVenue.mockResolvedValue(null);

      mockFetch({
        success: true,
        tournaments: [
          {
            id: "1",
            name: "Tournament 1",
            buyin: 100,
            venue: "Venue A",
            result: { position: 1, payout: 500 },
          },
          {
            id: "2",
            name: "Tournament 2",
            buyin: 200,
            venue: "Venue B",
            result: { position: 2, payout: 300 },
          },
        ],
      });

      await commands.getStats(ctx as any);

      expect(ctx.reply).toHaveBeenCalled();
      expect(mockGetCurrentVenue).toHaveBeenCalled();
      const replyMessage = (ctx.reply as jest.Mock).mock.calls[0][0];
      expect(replyMessage).toContain("Ваша статистика");
      expect(replyMessage).not.toContain("Серия:");
    });

    it("should filter statistics by current venue", async () => {
      const ctx = createMockBotContext();

      mockGetCurrentVenue.mockResolvedValue("Venue A");

      mockFetch({
        success: true,
        tournaments: [
          {
            id: "1",
            name: "Tournament 1",
            buyin: 100,
            venue: "Venue A",
            result: { position: 1, payout: 500 },
          },
          {
            id: "2",
            name: "Tournament 2",
            buyin: 200,
            venue: "Venue B",
            result: { position: 2, payout: 300 },
          },
        ],
      });

      await commands.getStats(ctx as any);

      expect(ctx.reply).toHaveBeenCalled();
      expect(mockGetCurrentVenue).toHaveBeenCalled();
      const replyMessage = (ctx.reply as jest.Mock).mock.calls[0][0];
      expect(replyMessage).toContain("Ваша статистика");
      expect(replyMessage).toContain("Серия:");
      expect(replyMessage).toContain("Venue A");
      // Статистика должна быть только по одному турниру (Venue A)
      expect(replyMessage).toContain("Турниры:");
      expect(replyMessage).toMatch(/Турниры[:*]*\s*1/);
    });

    it("should show message when no tournaments for current venue", async () => {
      const ctx = createMockBotContext();

      mockGetCurrentVenue.mockResolvedValue("Venue C");

      mockFetch({
        success: true,
        tournaments: [
          {
            id: "1",
            name: "Tournament 1",
            buyin: 100,
            venue: "Venue A",
            result: { position: 1, payout: 500 },
          },
          {
            id: "2",
            name: "Tournament 2",
            buyin: 200,
            venue: "Venue B",
            result: { position: 2, payout: 300 },
          },
        ],
      });

      await commands.getStats(ctx as any);

      expect(ctx.reply).toHaveBeenCalled();
      const replyMessage = (ctx.reply as jest.Mock).mock.calls[0][0];
      expect(replyMessage).toContain("нет турниров в серии");
      expect(replyMessage).toContain("Venue C");
    });
  });

  describe("listTournaments command", () => {
    it("should list user tournaments", async () => {
      const ctx = createMockBotContext();

      mockFetch({
        success: true,
        tournaments: [
          {
            id: "1",
            name: "Tournament 1",
            date: "2024-01-15T18:00:00Z",
            buyin: 100,
          },
        ],
      });

      await commands.listTournaments(ctx as any);

      expect(ctx.reply).toHaveBeenCalled();
    });
  });

  describe("handleResultInput", () => {
    it("should parse result with | separator", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "test-id" },
        },
        message: {
          ...createMockBotContext().message!,
          text: "1 | 2500",
        },
      });

      mockFetch({
        success: true,
        tournament: {
          id: "test-id",
          name: "Test Tournament",
          buyin: 100,
          result: { position: 1, payout: 2500, profit: 2400, roi: 2400 },
        },
      });

      await commands.handleResultInput(ctx as any, "1 | 2500");

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments/test-id"),
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"position":1'),
        }),
      );
    });

    it("should parse result with - separator", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "test-id" },
        },
        message: {
          ...createMockBotContext().message!,
          text: "15 - 0",
        },
      });

      mockFetch({
        success: true,
        tournament: {
          id: "test-id",
          name: "Test Tournament",
          buyin: 100,
          result: { position: 15, payout: 0, profit: -100, roi: -100 },
        },
      });

      await commands.handleResultInput(ctx as any, "15 - 0");

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments/test-id"),
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"position":15'),
        }),
      );
    });

    it("should accept only payout (single number) and save with position 999", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "test-id" },
        },
        message: {
          ...createMockBotContext().message!,
          text: "2500",
        },
      });

      mockFetch({
        success: true,
        tournament: {
          id: "test-id",
          name: "Test Tournament",
          buyin: 100,
          tournament_results: {
            position: 999,
            payout: 2500,
            profit: 2400,
            roi: 2400,
          },
        },
      });

      await commands.handleResultInput(ctx as any, "2500");

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments/test-id"),
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"position":999'),
        }),
      );
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Результат добавлен"),
        expect.any(Object),
      );
    });

    it("should show error for invalid format", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "test-id" },
        },
      });

      await commands.handleResultInput(ctx as any, "1,2500");

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Неверный формат"),
        expect.any(Object),
      );
    });

    it("should cancel result input", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "test-id" },
        },
      });

      await commands.handleResultInput(ctx as any, "/cancel");

      expect(ctx.session.currentAction).toBeUndefined();
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("отменено"),
      );
    });

    it("should escape markdown special chars in tournament name (regression for 'Day 1_A')", async () => {
      // Регресс на прод-баг:
      // /result сохранял результат, но Telegram возвращал 400 на success-сообщении,
      // потому что в имени турнира 'MAIN EVENT Day 1_A' символ '_'
      // в parse_mode: "Markdown" открывает курсив без пары → ctx.reply бросал
      // исключение → пользователь видел "Ошибка при добавлении результата",
      // хотя в БД результат уже был записан.
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "test-id" },
        },
        message: {
          ...createMockBotContext().message!,
          text: "0",
        },
      });

      mockFetch({
        success: true,
        tournament: {
          id: "test-id",
          name: "MAIN EVENT Day 1_A",
          buyin: 700,
          tournament_results: {
            position: 999,
            payout: 0,
            profit: -700,
            roi: -100,
          },
        },
      });

      await commands.handleResultInput(ctx as any, "0");

      const successCall = (ctx.reply as jest.Mock).mock.calls.find(
        ([text]) =>
          typeof text === "string" && text.includes("Результат добавлен"),
      );
      const errorCall = (ctx.reply as jest.Mock).mock.calls.find(
        ([text]) =>
          typeof text === "string" &&
          text.includes("Ошибка при добавлении результата"),
      );

      // Главное: пользователь видит success, а не catch-fallback
      expect(successCall).toBeDefined();
      expect(errorCall).toBeUndefined();

      // Имя турнира экранировано в подставляемой области
      const successText: string = successCall![0];
      expect(successText).toContain("MAIN EVENT Day 1\\_A");
      expect(successText).not.toMatch(/Day 1(?<!\\)_A/);
    });

    it("saves a free-language result only for the selected tournament", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "selected-id" },
        },
      });

      mockInterpretTournamentResult.mockResolvedValue({
        cancel: false,
        position: 12,
        payout: 400,
      });
      mockFetch({
        success: true,
        tournament: {
          id: "selected-id",
          name: "Test Tournament",
          buyin: 100,
          result: { position: 12, payout: 400, profit: 300, roi: 300 },
        },
      });

      await commands.handleResultInput(
        ctx as any,
        "занял 12 место, выигрыш 400",
      );

      expect(mockInterpretTournamentResult).toHaveBeenCalledWith(
        "занял 12 место, выигрыш 400",
        "selected-id",
      );
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments/selected-id"),
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"position":12'),
        }),
      );
    });

    it("does not save an incomplete free-language result", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "selected-id" },
        },
      });

      mockInterpretTournamentResult.mockResolvedValue({
        cancel: false,
        position: 12,
        message: "Уточните выигрыш",
      });

      await commands.handleResultInput(ctx as any, "занял 12 место");

      expect(global.fetch).not.toHaveBeenCalled();
      expect(ctx.reply).toHaveBeenCalledWith("Уточните выигрыш");
    });

    it("cancels result input from a free-language request", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "selected-id" },
        },
      });

      mockInterpretTournamentResult.mockResolvedValue({ cancel: true });

      await commands.handleResultInput(ctx as any, "не надо записывать");

      expect(ctx.session.currentAction).toBeUndefined();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("falls back to the strict format error when LLM is not configured", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "add_result",
          tournamentData: { tournamentId: "selected-id" },
        },
      });

      mockInterpretTournamentResult.mockRejectedValue(
        new Error("LLM_NOT_CONFIGURED"),
      );

      await commands.handleResultInput(ctx as any, "занял 12 место");

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Неверный формат"),
        expect.any(Object),
      );
    });
  });

  describe("handleTournamentEdit", () => {
    const draft = {
      name: "Old Name",
      date: "2024-12-01T00:00:00.000Z",
      buyin: 100,
      venue: "Old Venue",
    };

    it("keeps the strict field:value format", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "edit_tournament",
          tournamentData: { ...draft },
        },
      });

      await commands.handleTournamentEdit(ctx as any, "buyin:500");

      expect(mockInterpretTournamentEdit).not.toHaveBeenCalled();
      expect(ctx.session.tournamentData.buyin).toBe(500);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it("updates the unsaved draft from free language", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "edit_tournament",
          tournamentData: { ...draft },
        },
      });

      mockInterpretTournamentEdit.mockResolvedValue({
        cancel: false,
        finish: false,
        buyin: 300,
        name: "Sunday Special",
      });

      await commands.handleTournamentEdit(
        ctx as any,
        "поставь бай-ин 300 и название Sunday Special",
      );

      expect(ctx.session.tournamentData).toEqual(
        expect.objectContaining({
          name: "Sunday Special",
          buyin: 300,
          venue: "Old Venue",
        }),
      );
      expect(global.fetch).not.toHaveBeenCalled();
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Обновил черновик"),
      );
    });

    it("saves the tournament only after a finish request", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "edit_tournament",
          tournamentData: { ...draft },
        },
      });

      mockInterpretTournamentEdit.mockResolvedValue({
        cancel: false,
        finish: true,
        buyin: 300,
      });
      mockGetCurrentVenue.mockResolvedValue(null);
      mockFetch({
        success: true,
        tournament: {
          id: "new-id",
          name: "Old Name",
          date: "2024-12-01T00:00:00.000Z",
          buyin: 300,
          venue: "Old Venue",
        },
      });

      await commands.handleTournamentEdit(ctx as any, "бай-ин 300 и сохрани");

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments"),
        expect.objectContaining({ method: "POST" }),
      );
    });

    it("rejects an invalid buy-in from the LLM without changing the draft", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "edit_tournament",
          tournamentData: { ...draft },
        },
      });

      mockInterpretTournamentEdit.mockResolvedValue({
        cancel: false,
        finish: false,
        name: "Sunday Special",
        buyin: 0,
      });

      await commands.handleTournamentEdit(ctx as any, "бай-ин ноль");

      expect(ctx.session.tournamentData.name).toBe("Old Name");
      expect(ctx.session.tournamentData.buyin).toBe(100);
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("бай-ина"),
      );
    });
  });

  describe("handleTournamentRegistration", () => {
    it("should parse tournament data with | separator", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "register_tournament",
          tournamentData: {},
        },
      });

      mockFetch({
        success: true,
        tournament: {
          id: "t-1",
          name: "Sunday Special",
          date: "2024-12-15T00:00:00.000Z",
          buyin: 500,
          venue: "Aria Casino",
        },
      });

      await commands.handleTournamentRegistration(
        ctx as any,
        "Sunday Special | 15.12.2024 | 500 | Aria Casino",
      );

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments"),
        expect.objectContaining({ method: "POST" }),
      );
      expect(ctx.session.currentAction).toBeUndefined();
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Турнир успешно зарегистрирован"),
        expect.objectContaining({ parse_mode: "Markdown" }),
      );
    });

    it("should parse tournament data with - separator", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "register_tournament",
          tournamentData: {},
        },
      });

      mockFetch({
        success: true,
        tournament: {
          id: "t-2",
          name: "Sunday Special",
          date: "2024-12-15T00:00:00.000Z",
          buyin: 500,
          venue: "Aria Casino",
        },
      });

      await commands.handleTournamentRegistration(
        ctx as any,
        "Sunday Special - 15.12.2024 - 500 - Aria Casino",
      );

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/tournaments"),
        expect.objectContaining({ method: "POST" }),
      );
      expect(ctx.reply).toHaveBeenCalled();
    });

    it("keeps registration mode when the API save fails", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "register_tournament",
          tournamentData: {},
        },
      });

      mockFetch({ success: false, error: "db down" }, 500);

      await commands.handleTournamentRegistration(
        ctx as any,
        "Sunday Special | 15.12.2024 | 500 | Aria Casino",
      );

      expect(ctx.session.currentAction).toBe("register_tournament");
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Ошибка при регистрации"),
      );
    });

    it("should show error for invalid format", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "register_tournament",
          tournamentData: {},
        },
      });

      await commands.handleTournamentRegistration(ctx as any, "Invalid format");

      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("Неверный формат"),
        expect.any(Object),
      );
    });

    it("should cancel tournament registration", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "register_tournament",
          tournamentData: {},
        },
      });

      await commands.handleTournamentRegistration(ctx as any, "/cancel");

      expect(ctx.session.currentAction).toBeUndefined();
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("отменена"),
      );
    });

    it("leaves registration mode through cancelCurrentAction", async () => {
      const ctx = createMockBotContext({
        session: {
          currentAction: "register_tournament",
          tournamentData: {},
        },
      });

      await commands.cancelCurrentAction(ctx as any);

      expect(ctx.session.currentAction).toBeUndefined();
      expect(ctx.reply).toHaveBeenCalledWith(
        expect.stringContaining("отменена"),
      );
    });
  });

  describe("Error handling", () => {
    it("should handle API errors gracefully", async () => {
      const ctx = createMockBotContext({
        message: {
          ...createMockBotContext().message!,
          text: "/link ABC123",
        },
      });

      (global.fetch as jest.Mock).mockRejectedValue(new Error("Network error"));

      await commands.link(ctx as any);

      expect(ctx.reply).toHaveBeenCalledWith(
        "❌ Произошла ошибка при связывании аккаунтов. Попробуйте позже.",
      );
    });

    it("should handle missing user context", async () => {
      const ctx = createMockBotContext({ from: undefined });

      await commands.start(ctx as any);

      // Should still send welcome message
      expect(ctx.reply).toHaveBeenCalled();
    });
  });
});
