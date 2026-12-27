/**
 * Интеграционные тесты для API
 */

import { NextRequest, NextResponse } from "next/server";
import {
  mockTournaments,
  addTournament,
  mockResultHistory,
} from "@/data/mockData";
import { mockUser } from "@/data/mockData";
import { addResultHistoryEntry } from "@/data/mockData";
import { createMockAdminClient } from "../mocks/supabase";

// Set up environment variables for tests
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";

const BOT_HEADERS = { "x-bot-token": "test-bot-token" };

// Create mock before jest.mock
const mockSupabase = createMockAdminClient();
const mockSupabaseClient = mockSupabase.client;

const mockGetAuthUser = jest.fn().mockResolvedValue({
  data: { user: null },
  error: null,
});

jest.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: () => mockGetAuthUser(),
    },
  }),
  createBrowserClient: jest.fn(),
}));

// Mock Supabase для API тестов
jest.mock("@/lib/supabase", () => ({
  supabase: null, // Будет использовать fallback к mockData
  supabaseAdmin: null,
  createAdminClient: () => mockSupabaseClient,
  getUserOrCreate: jest
    .fn()
    .mockResolvedValue({ id: "test-user", username: "test" }),
}));

// Mock TournamentService для API тестов
jest.mock("@/services/tournamentService", () => ({
  TournamentService: {
    getTournamentsByUserId: jest.fn(),
    getTournamentById: jest.fn(),
    createTournamentAsAdmin: jest.fn(),
    updateTournament: jest.fn(),
    addTournamentResult: jest.fn(),
    updateTournamentResult: jest.fn(),
    deleteTournament: jest.fn(),
  },
}));

// Mock Next.js server components для API routes
// This is necessary because Next.js 13+ API routes use Web API Request/Response objects
// which are not fully compatible with node-mocks-http or standard Jest mocks by default.
// We need to ensure `request.json()` and `NextResponse.json()` work as expected.

// Глобальный мок для NextResponse
const originalNextResponse = global.NextResponse;
beforeAll(() => {
  // Create a custom implementation of NextResponse for tests
  global.NextResponse = class NextResponseMock {
    static json(
      data: any,
      init?: { status?: number; headers?: Record<string, string> },
    ) {
      return {
        status: init?.status || 200,
        headers: new Headers(init?.headers),
        json: async () => data,
      };
    }
  } as unknown as typeof NextResponse;
});

afterAll(() => {
  global.NextResponse = originalNextResponse;
});

// Мок для NextRequest
function createMockRequest(options: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  body?: any;
}) {
  const {
    method = "GET",
    url = "http://localhost:3000",
    headers = {},
    body,
  } = options;

  const mockRequest = {
    method,
    url,
    headers: new Headers(headers),
    cookies: { getAll: () => [] },
    nextUrl: new URL(url),
    json: jest.fn().mockResolvedValue(body),
    searchParams: new URLSearchParams(new URL(url).search),
  } as unknown as NextRequest;

  return mockRequest;
}

describe("API Integration Tests", () => {
  beforeEach(() => {
    // Reset mock data before each test to ensure isolation
    mockTournaments.splice(0, mockTournaments.length);
    mockResultHistory.splice(0, mockResultHistory.length);
    
    // Reset Supabase mock
    mockSupabase.resetMocks();

    // Add sample test data
    const tournament1 = {
      id: "test-tournament-1",
      userId: "test-user",
      name: "Initial Test Tournament",
      date: "2024-01-01T00:00:00Z",
      venue: "Test Venue",
      buyin: 100,
    };

    const tournament2 = {
      id: "test-tournament-to-delete",
      userId: "test-user",
      name: "Tournament to Delete",
      date: "2024-01-02T00:00:00Z",
      venue: "Delete Venue",
      buyin: 50,
    };

    addTournament(tournament1, "test-user");
    addTournament(tournament2, "test-user");

    addResultHistoryEntry({
      tournamentId: "test-tournament-1",
      userId: "test-user",
      changeType: "created",
      newData: { position: 1, payout: 200 },
      changedFields: ["position", "payout"],
      reason: "Initial result",
      timestamp: "2024-01-01T01:00:00Z",
    });

    jest.clearAllMocks();
    const { getUserOrCreate } = require("@/lib/supabase");
    getUserOrCreate.mockResolvedValue({ id: "test-user", username: "test" });
    mockGetAuthUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  describe("/api/tournaments", () => {
    it("should handle GET request for tournaments", async () => {
      const { GET } = require("@/app/api/tournaments/route");

      // Setup Supabase mock to return tournaments array
      const tournaments = mockTournaments.map(t => ({
        ...t,
        user_id: t.userId,
        tournament_results: [],
        tournament_photos: [],
      }));
      mockSupabase.setMockData(tournaments);

      const request = createMockRequest({
        method: "GET",
        url: "http://localhost:3000/api/tournaments?userId=111",
        headers: BOT_HEADERS,
      });

      const response = await GET(request);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(Array.isArray(data.tournaments)).toBe(true);
      expect(data.tournaments.length).toBeGreaterThan(0);
      expect(data.tournaments[0].user_id || data.tournaments[0].userId).toBe("test-user");
    });

    it("should handle POST request for creating tournament", async () => {
      const { TournamentService } = require("@/services/tournamentService");
      const { POST } = require("@/app/api/tournaments/route");

      const tournamentData = {
        userId: "111",
        name: "New Test Tournament",
        buyin: 150,
        venue: "New Test Casino",
        date: "2024-12-31T20:00:00Z",
      };

      const newTournament = {
        id: "new-tournament-id",
        ...tournamentData,
        buyin: 150,
      };

      // Setup mock to return the created tournament
      TournamentService.createTournamentAsAdmin.mockResolvedValue(
        newTournament,
      );

      const request = createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/tournaments",
        headers: BOT_HEADERS,
        body: tournamentData,
      });

      const response = await POST(request);
      expect(response.status).toBe(201);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.tournament.name).toBe("New Test Tournament");
    });

    it("should handle DELETE request for tournament", async () => {
      const { TournamentService } = require("@/services/tournamentService");
      const { DELETE } = require("@/app/api/tournaments/route");

      const tournamentId = "test-tournament-to-delete";

      TournamentService.deleteTournament.mockResolvedValue(true);
      mockSupabase.setMockData({
        id: tournamentId,
        user_id: "test-user",
      });

      const request = createMockRequest({
        method: "DELETE",
        url: `http://localhost:3000/api/tournaments?id=${tournamentId}&userId=111`,
        headers: BOT_HEADERS,
      });

      const response = await DELETE(request);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
    });
  });

  describe("/api/tournaments/[id]", () => {
    it("should handle GET request for specific tournament", async () => {
      const { GET } = require("@/app/api/tournaments/[id]/route");

      const tournament = {
        id: "test-tournament-1",
        user_id: "test-user",
        name: "Initial Test Tournament",
        date: "2024-01-01T00:00:00Z",
        venue: "Test Venue",
        buyin: 100,
        tournament_results: [],
        tournament_photos: [],
      };

      // Setup Supabase mock to return tournament
      mockSupabase.setMockData(tournament);

      const request = createMockRequest({
        method: "GET",
        url: "http://localhost:3000/api/tournaments/test-tournament-1?userId=111",
        headers: BOT_HEADERS,
      });

      // Mock params
      const params = { params: Promise.resolve({ id: "test-tournament-1" }) };

      const response = await GET(request, params);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.tournament.id).toBe("test-tournament-1");
    });

    it("should handle PUT request for updating tournament", async () => {
      const { PUT } = require("@/app/api/tournaments/[id]/route");

      const updateData = {
        userId: "111",
        result: {
          position: 1,
          payout: 500,
          notes: "Great game!",
        },
      };

      const tournament = {
        id: "test-tournament-1",
        user_id: "test-user",
        name: "Initial Test Tournament",
        date: "2024-01-01T00:00:00Z",
        venue: "Test Venue",
        buyin: 100,
        tournament_results: [],
        tournament_photos: [],
      };

      const updatedTournament = {
        ...tournament,
        tournament_results: [
          {
            id: "result-1",
            tournament_id: "test-tournament-1",
            position: 1,
            payout: 500,
            profit: 400,
            roi: 400,
            notes: "Great game!",
            created_at: new Date().toISOString(),
          },
        ],
      };

      // Setup Supabase mocks
      const upsertResult = {
        id: "result-1",
        tournament_id: "test-tournament-1",
        position: 1,
        payout: 500,
        profit: 400,
        roi: 400,
        notes: "Great game!",
        created_at: new Date().toISOString(),
      };
      
      // Set data sequence: 
      // 1. First call: get tournament (before upsert)
      // 2. Upsert result (handled separately)
      // 3. Update tournament (no data returned, just success)
      // 4. Second call: get updated tournament (after update)
      mockSupabase.setDataSequence([tournament, updatedTournament]);
      mockSupabase.setUpsertResult(upsertResult);

      const request = createMockRequest({
        method: "PUT",
        url: "http://localhost:3000/api/tournaments/test-tournament-1",
        headers: BOT_HEADERS,
        body: updateData,
      });

      const params = { params: Promise.resolve({ id: "test-tournament-1" }) };

      const response = await PUT(request, params);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.tournament.tournament_results).toBeDefined();
      if (Array.isArray(data.tournament.tournament_results)) {
        expect(data.tournament.tournament_results[0].position).toBe(1);
        expect(data.tournament.tournament_results[0].payout).toBe(500);
      } else if (data.tournament.tournament_results) {
        expect(data.tournament.tournament_results.position).toBe(1);
        expect(data.tournament.tournament_results.payout).toBe(500);
      }
    });
  });
});

describe("Bot API Tests", () => {
  beforeEach(() => {
    // Reset mock data for bot tests
    mockTournaments.splice(0, mockTournaments.length);

    addTournament(
      {
        id: "bot-test-tournament-1",
        userId: mockUser.id,
        name: "Bot Test Tournament",
        date: "2024-01-01T00:00:00Z",
        venue: "Bot Venue",
        buyin: 100,
      },
      mockUser.id,
    );
  });

  describe("/api/bot/polling", () => {
    it("should handle bot polling start", async () => {
      const { POST } = require("@/app/api/bot/polling/route");

      const request = createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/bot/polling",
        body: { command: "start", telegramId: mockUser.telegramId },
      });

      const response = await POST(request);
      expect(response.status).toBe(401);

      const data = await response.json();
      expect(data.success).toBe(false);
    });

    it("should handle bot polling stop", async () => {
      const { POST } = require("@/app/api/bot/polling/route");

      const request = createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/bot/polling",
        body: { command: "stop", telegramId: mockUser.telegramId },
      });

      const response = await POST(request);
      expect(response.status).toBe(401);

      const data = await response.json();
      expect(data.success).toBe(false);
    });
  });
});

describe("Data Consistency Tests", () => {
  beforeEach(() => {
    // Reset mock data for consistency tests
    mockTournaments.splice(0, mockTournaments.length);
    mockSupabase.resetMocks();
  });

  it("should maintain data consistency between bot and frontend", async () => {
    const { TournamentService } = require("@/services/tournamentService");
    const {
      POST: createTournamentApi,
    } = require("@/app/api/tournaments/route");
    const { GET: getTournamentsApi } = require("@/app/api/tournaments/route");

    // Create tournament via API
    const { getUserOrCreate } = require("@/lib/supabase");
    getUserOrCreate.mockResolvedValue({
      id: "consistency-test",
      username: "test",
    });

    const tournamentData = {
      userId: "222",
      name: "Consistency Test Tournament",
      buyin: 200,
      venue: "Test Venue",
      date: new Date().toISOString(),
    };

    const createdTournament = {
      id: "consistency-test-id",
      user_id: "consistency-test",
      ...tournamentData,
      tournament_results: [],
      tournament_photos: [],
    };

    // Setup mocks
    TournamentService.createTournamentAsAdmin.mockResolvedValue(
      createdTournament,
    );
    TournamentService.getTournamentsByUserId.mockResolvedValue([
      createdTournament,
    ]);
    
    // Setup Supabase mock for GET request
    mockSupabase.setMockData([createdTournament]);

    const createReq = createMockRequest({
      method: "POST",
      url: "http://localhost:3000/api/tournaments",
      headers: BOT_HEADERS,
      body: tournamentData,
    });

    const createResponse = await createTournamentApi(createReq);
    expect(createResponse.status).toBe(201);

    const createData = await createResponse.json();
    expect(createData.success).toBe(true);

    // Fetch tournaments via API
    const getReq = createMockRequest({
      method: "GET",
      url: "http://localhost:3000/api/tournaments?userId=222",
      headers: BOT_HEADERS,
    });

    const getResponse = await getTournamentsApi(getReq);
    expect(getResponse.status).toBe(200);

    const getData = await getResponse.json();
    expect(getData.success).toBe(true);

    // Check if created tournament exists in the list
    const foundTournament = getData.tournaments.find(
      (t: any) => t.name === "Consistency Test Tournament",
    );
    expect(foundTournament).toBeDefined();
    expect(foundTournament.buyin).toBe(200);
  });

  it("should handle venue priority correctly", async () => {
    const { TournamentService } = require("@/services/tournamentService");
    const {
      POST: createTournamentApi,
    } = require("@/app/api/tournaments/route");

    // Test tournament creation with venue
    const tournamentData = {
      userId: "333",
      name: "Venue Priority Test",
      buyin: 150,
      venue: "Priority Casino", // This should be used
      date: new Date().toISOString(),
    };

    const createdTournament = {
      id: "venue-test-id",
      ...tournamentData,
    };

    // Setup mock
    TournamentService.createTournamentAsAdmin.mockResolvedValue(
      createdTournament,
    );

    const req = createMockRequest({
      method: "POST",
      url: "http://localhost:3000/api/tournaments",
      headers: BOT_HEADERS,
      body: tournamentData,
    });

    const response = await createTournamentApi(req);
    expect(response.status).toBe(201);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.tournament.venue).toBe("Priority Casino");
  });
});

describe("Tournament owner isolation", () => {
  beforeEach(() => {
    mockSupabase.resetMocks();
    const { getUserOrCreate } = require("@/lib/supabase");
    getUserOrCreate.mockReset();
    mockGetAuthUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  it("does not fall back to the production user when the caller is anonymous", async () => {
    const { GET } = require("@/app/api/tournaments/route");
    const { getUserOrCreate } = require("@/lib/supabase");

    mockSupabase.setMockData([
      { id: "owned", user_id: "owner-profile", name: "Private" },
    ]);

    const request = createMockRequest({
      method: "GET",
      url: "http://localhost:3000/api/tournaments",
    });

    const response = await GET(request);
    expect(response.status).toBe(401);
    expect(getUserOrCreate).not.toHaveBeenCalled();
  });

  it("rejects a spoofed profile id when there is no session", async () => {
    const { GET } = require("@/app/api/tournaments/route");
    const { getUserOrCreate } = require("@/lib/supabase");

    const request = createMockRequest({
      method: "GET",
      url: "http://localhost:3000/api/tournaments?userId=11111111-1111-1111-1111-111111111111",
    });

    const response = await GET(request);
    expect(response.status).toBe(401);
    expect(getUserOrCreate).not.toHaveBeenCalled();
  });

  it("rejects a Telegram id when the bot token is missing", async () => {
    const { GET } = require("@/app/api/tournaments/route");
    const { getUserOrCreate } = require("@/lib/supabase");

    const request = createMockRequest({
      method: "GET",
      url: "http://localhost:3000/api/tournaments?userId=1001",
    });

    const response = await GET(request);
    expect(response.status).toBe(401);
    expect(getUserOrCreate).not.toHaveBeenCalled();
  });

  it("returns only the tournaments of the resolved user", async () => {
    const { GET } = require("@/app/api/tournaments/route");
    const { getUserOrCreate } = require("@/lib/supabase");
    getUserOrCreate.mockResolvedValue({ id: "user-a" });

    mockSupabase.setMockData([
      { id: "a1", user_id: "user-a", name: "Mine" },
      { id: "b1", user_id: "user-b", name: "Theirs" },
    ]);

    const request = createMockRequest({
      method: "GET",
      url: "http://localhost:3000/api/tournaments?userId=1001",
      headers: BOT_HEADERS,
    });

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tournaments.map((tournament: { name: string }) => tournament.name)).toEqual([
      "Mine",
    ]);
    expect(getUserOrCreate).toHaveBeenCalledWith(1001);
  });

  it("uses the signed-in user even if the query asks for someone else", async () => {
    const { GET } = require("@/app/api/tournaments/route");
    const { getUserOrCreate } = require("@/lib/supabase");
    mockGetAuthUser.mockResolvedValue({
      data: { user: { id: "session-user" } },
      error: null,
    });

    mockSupabase.setMockData([
      { id: "s1", user_id: "session-user", name: "Session" },
      { id: "o1", user_id: "other-user", name: "Other" },
    ]);

    const request = createMockRequest({
      method: "GET",
      url: "http://localhost:3000/api/tournaments?userId=1002",
    });

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tournaments).toEqual([
      expect.objectContaining({ name: "Session" }),
    ]);
    expect(getUserOrCreate).not.toHaveBeenCalled();
  });

  it("refuses to update another user's tournament", async () => {
    const { PUT } = require("@/app/api/tournaments/[id]/route");
    const { getUserOrCreate } = require("@/lib/supabase");
    getUserOrCreate.mockResolvedValue({ id: "intruder" });
    mockSupabase.setMockData({
      id: "private-tournament",
      user_id: "owner",
      buyin: 100,
    });

    const request = createMockRequest({
      method: "PUT",
      url: "http://localhost:3000/api/tournaments/private-tournament",
      headers: BOT_HEADERS,
      body: {
        userId: "1003",
        result: { position: 1, payout: 10 },
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: "private-tournament" }),
    });

    expect(response.status).toBe(403);
  });

  it("refuses to delete another user's tournament", async () => {
    const { TournamentService } = require("@/services/tournamentService");
    const { DELETE } = require("@/app/api/tournaments/route");
    const { getUserOrCreate } = require("@/lib/supabase");
    getUserOrCreate.mockResolvedValue({ id: "intruder" });
    mockSupabase.setMockData({
      id: "private-tournament",
      user_id: "owner",
    });

    const request = createMockRequest({
      method: "DELETE",
      url: "http://localhost:3000/api/tournaments?id=private-tournament&userId=1004",
      headers: BOT_HEADERS,
    });

    const response = await DELETE(request);

    expect(response.status).toBe(403);
    expect(TournamentService.deleteTournament).not.toHaveBeenCalled();
  });
});
