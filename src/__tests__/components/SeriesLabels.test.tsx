import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import AnalyticsPage from "@/app/analytics/page";
import ResultsPage from "@/app/results/page";
import EditTournamentPage from "@/app/tournaments/[id]/edit/page";
import TournamentDetailPage from "@/app/tournaments/[id]/page";
import AddTournamentPage from "@/app/tournaments/add/page";
import TournamentsPage from "@/app/tournaments/page";

const tournament = {
  id: "t1",
  name: "Main Event",
  date: "2026-12-01T18:00:00.000Z",
  venue: "EPT Prague",
  buyin: 100,
  tournamentType: "freezeout",
  status: "registered",
};

jest.mock("next/navigation", () => {
  const router = { push: jest.fn(), back: jest.fn() };
  return {
    useRouter: () => router,
    useParams: () => ({ id: "t1" }),
  };
});

jest.mock("@/hooks/useAuth", () => ({
  ProtectedRoute: ({ children }: { children: ReactNode }) => children,
  useAuth: () => ({ user: { id: "user-1" } }),
}));

jest.mock("@/hooks/useTournaments", () => ({
  useTournaments: () => ({ tournaments: [], isLoading: false, error: null }),
}));

describe("Series labels on web pages", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        tournament,
        tournaments: [tournament],
      }),
    }) as unknown as typeof fetch;
  });

  it("labels the venue field as Серия when adding a tournament", () => {
    render(<AddTournamentPage />);
    expect(screen.getByText("Серия *")).toBeInTheDocument();
    expect(
      screen.getByText(/Обязательно заполните название, дату, серию и бай-ин/),
    ).toBeInTheDocument();
  });

  it("labels the venue field as Серия when editing a tournament", async () => {
    render(<EditTournamentPage />);
    expect(await screen.findByText("Серия *")).toBeInTheDocument();
    expect(screen.getByDisplayValue("EPT Prague")).toBeInTheDocument();
  });

  it("shows Серия on the tournament details page", async () => {
    render(<TournamentDetailPage />);
    expect(await screen.findByText("Серия:")).toBeInTheDocument();
  });

  it("mentions series in the tournament search placeholder", async () => {
    render(<TournamentsPage />);
    expect(
      await screen.findByPlaceholderText("Поиск по названию или серии..."),
    ).toBeInTheDocument();
    expect(await screen.findByText("Main Event")).toBeInTheDocument();
  });

  it("mentions series in the results search placeholder", () => {
    render(<ResultsPage />);
    expect(
      screen.getByPlaceholderText("Поиск по названию, серии..."),
    ).toBeInTheDocument();
  });

  it("titles the analytics breakdown Анализ по сериям", () => {
    render(<AnalyticsPage />);
    expect(screen.getByText("Анализ по сериям")).toBeInTheDocument();
  });
});
