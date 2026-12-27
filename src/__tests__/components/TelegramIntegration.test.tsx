/**
 * Границы:
 * - несвязанный пользователь видит @MvalovPokerTrackerAgent
 * - кнопка создаёт код через /api/telegram/generate-code
 * - старые имена @TestPokerTrackerBot и @YourPokerTrackerBot не показываются
 */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import TelegramIntegration from "@/components/TelegramIntegration";
import { ToastProvider } from "@/components/ui/Toast";

jest.mock("@/hooks/useAuth", () => ({
  useAuth: jest.fn(() => ({
    user: { id: "user123" },
    profile: { telegram_id: null },
    isAuthenticated: true,
  })),
}));

const renderWithProviders = (ui: React.ReactElement) => {
  return render(<ToastProvider>{ui}</ToastProvider>);
};

describe("TelegramIntegration Component", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, telegram: null }),
    });
  });

  it("shows the real bot username in linking instructions", async () => {
    renderWithProviders(<TelegramIntegration />);

    expect(
      await screen.findByText(/@MvalovPokerTrackerAgent/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/TestPokerTrackerBot/)).not.toBeInTheDocument();
    expect(screen.queryByText(/YourPokerTrackerBot/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "@MvalovPokerTrackerAgent" }),
    ).toHaveAttribute("href", "https://t.me/MvalovPokerTrackerAgent");
  });

  it("lets a signed-in user create a linking code", async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, telegram: null }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, code: "ABCD1234" }),
      });

    renderWithProviders(<TelegramIntegration />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Создать код связывания/ }),
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/telegram/generate-code",
        expect.objectContaining({
          method: "POST",
          credentials: "include",
        }),
      );
    });
    expect(await screen.findByText("ABCD1234")).toBeInTheDocument();
  });
});
