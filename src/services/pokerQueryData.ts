/**
 * User-scoped read helpers for LLM poker queries.
 */

import { createAdminClient } from "@/lib/supabase";

export const POSITION_UNKNOWN = 999;
export const MAX_LIST_LIMIT = 50;
const DEFAULT_LIST_LIMIT = 10;

export interface TournamentRow {
  id: string;
  user_id: string;
  name: string;
  date: string;
  venue: string | null;
  buyin: number;
  tournament_type: string | null;
  tournament_results?: TournamentResultRow | TournamentResultRow[] | null;
}

export interface TournamentResultRow {
  position: number | null;
  payout: number | null;
  profit: number | null;
  roi: number | null;
}

export interface BankrollRow {
  id: string;
  user_id: string;
  type: string;
  amount: number;
  description: string | null;
  created_at: string;
}

export async function loadUserTournaments(
  userId: string,
  args: Record<string, unknown>,
): Promise<TournamentRow[]> {
  const supabase = createAdminClient();
  if (!supabase) {
    throw new Error("База данных недоступна");
  }

  let query = supabase
    .from("tournaments")
    .select("*, tournament_results (*)")
    .eq("user_id", userId)
    .order("date", { ascending: false });

  const venue = asOptionalString(args.venue);
  if (venue) {
    query = query.ilike("venue", `%${venue}%`);
  }

  const nameContains = asOptionalString(args.name_contains);
  if (nameContains) {
    query = query.ilike("name", `%${nameContains}%`);
  }

  const tournamentType = asOptionalString(args.tournament_type);
  if (tournamentType) {
    query = query.eq("tournament_type", tournamentType);
  }

  const dateFrom = asOptionalString(args.date_from);
  if (dateFrom) {
    query = query.gte("date", `${dateFrom}T00:00:00.000Z`);
  }

  const dateTo = asOptionalString(args.date_to);
  if (dateTo) {
    query = query.lte("date", `${dateTo}T23:59:59.999Z`);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Не удалось получить турниры: ${error.message}`);
  }

  return ((data || []) as TournamentRow[]).filter(
    (tournament) => tournament.user_id === userId,
  );
}

export async function loadUserBankrollTransactions(
  userId: string,
): Promise<BankrollRow[]> {
  const supabase = createAdminClient();
  if (!supabase) {
    throw new Error("База данных недоступна");
  }

  const { data, error } = await supabase
    .from("bankroll_transactions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Не удалось получить банкролл: ${error.message}`);
  }

  return ((data || []) as BankrollRow[]).filter(
    (transaction) => transaction.user_id === userId,
  );
}

export function getResult(
  tournament: TournamentRow,
): TournamentResultRow | null {
  const raw = tournament.tournament_results;
  if (!raw) {
    return null;
  }
  if (Array.isArray(raw)) {
    return raw[0] || null;
  }
  return raw;
}

export function serializeTournament(tournament: TournamentRow) {
  const result = getResult(tournament);
  return {
    name: tournament.name,
    date: tournament.date,
    venue: tournament.venue,
    buyin: tournament.buyin,
    type: tournament.tournament_type,
    result: result
      ? {
          position:
            result.position === POSITION_UNKNOWN ? null : result.position,
          payout: result.payout,
          profit: result.profit,
          roi: result.roi,
        }
      : null,
  };
}

export function toSignedAmount(type: string, amount: number): number {
  const absolute = Math.abs(Number(amount) || 0);
  if (type === "withdrawal" || type === "tournament_buyin") {
    return -absolute;
  }
  if (type === "deposit" || type === "tournament_payout") {
    return absolute;
  }
  return Number(amount) || 0;
}

export function clampLimit(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return DEFAULT_LIST_LIMIT;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_LIST_LIMIT;
  }
  return Math.min(MAX_LIST_LIMIT, Math.max(1, Math.trunc(parsed)));
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function asOptionalString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
