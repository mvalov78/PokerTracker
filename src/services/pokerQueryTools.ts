/**
 * Read-only poker data tools for the LLM assistant.
 * Every query is scoped to the authenticated user id from the server.
 */

import {
  asOptionalString,
  asRecord,
  type BankrollRow,
  clampLimit,
  getResult,
  loadUserBankrollTransactions,
  loadUserTournaments,
  POSITION_UNKNOWN,
  roundMoney,
  serializeTournament,
  type TournamentRow,
  toSignedAmount,
} from "@/services/pokerQueryData";
import { POKER_QUERY_TOOL_DEFINITIONS } from "@/services/pokerQueryToolDefinitions";

export { POKER_QUERY_TOOL_DEFINITIONS };

export async function executePokerQueryTool(
  userId: string,
  toolName: string,
  rawArgs: unknown,
): Promise<unknown> {
  const args = asRecord(rawArgs);

  switch (toolName) {
    case "list_tournaments":
      return listTournaments(userId, args);
    case "get_tournament_stats":
      return getTournamentStats(userId, args);
    case "get_bankroll_summary":
      return getBankrollSummary(userId);
    case "list_bankroll_transactions":
      return listBankrollTransactions(userId, args);
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

async function listTournaments(userId: string, args: Record<string, unknown>) {
  const tournaments = await loadUserTournaments(userId, args);
  const limit = clampLimit(args.limit);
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

  return {
    total_matched: filtered.length,
    tournaments: filtered.slice(0, limit).map(serializeTournament),
  };
}

async function getTournamentStats(
  userId: string,
  args: Record<string, unknown>,
) {
  const tournaments = await loadUserTournaments(userId, args);
  return computeTournamentStats(tournaments);
}

async function getBankrollSummary(userId: string) {
  const transactions = await loadUserBankrollTransactions(userId);
  if (transactions.length > 0) {
    return summarizeTransactions(transactions);
  }

  const tournaments = await loadUserTournaments(userId, {});
  const stats = computeTournamentStats(tournaments);
  return {
    source: "tournaments",
    note: "Банкролл-транзакций нет, баланс оценён по прибыли турниров.",
    current_balance: stats.profit,
    total_buyin: stats.total_buyin,
    total_winnings: stats.total_winnings,
    profit: stats.profit,
  };
}

async function listBankrollTransactions(
  userId: string,
  args: Record<string, unknown>,
) {
  const typeFilter = asOptionalString(args.type);
  const limit = clampLimit(args.limit);
  const transactions = (await loadUserBankrollTransactions(userId)).filter(
    (transaction) => !typeFilter || transaction.type === typeFilter,
  );

  return {
    total_matched: transactions.length,
    transactions: transactions.slice(0, limit).map((transaction) => ({
      type: transaction.type,
      amount: roundMoney(toSignedAmount(transaction.type, transaction.amount)),
      description: transaction.description,
      date: transaction.created_at,
    })),
  };
}

function computeTournamentStats(tournaments: TournamentRow[]) {
  let totalBuyin = 0;
  let totalWinnings = 0;
  let itmCount = 0;
  let completedCount = 0;
  let bestPosition: number | null = null;
  let bestPayout = 0;

  for (const tournament of tournaments) {
    totalBuyin += Number(tournament.buyin) || 0;
    const result = getResult(tournament);
    if (!result) {
      continue;
    }

    completedCount += 1;
    const payout = Number(result.payout) || 0;
    totalWinnings += payout;
    if (payout > 0) {
      itmCount += 1;
    }
    if (payout > bestPayout) {
      bestPayout = payout;
    }

    const position = result.position;
    if (
      position != null &&
      position !== POSITION_UNKNOWN &&
      (bestPosition === null || position < bestPosition)
    ) {
      bestPosition = position;
    }
  }

  const profit = totalWinnings - totalBuyin;
  const roi = totalBuyin > 0 ? (profit / totalBuyin) * 100 : 0;
  const itmRate =
    tournaments.length > 0 ? (itmCount / tournaments.length) * 100 : 0;

  return {
    total_tournaments: tournaments.length,
    completed_tournaments: completedCount,
    total_buyin: roundMoney(totalBuyin),
    total_winnings: roundMoney(totalWinnings),
    profit: roundMoney(profit),
    roi: roundMoney(roi),
    itm_rate: roundMoney(itmRate),
    best_position: bestPosition,
    best_payout: bestPayout > 0 ? roundMoney(bestPayout) : null,
  };
}

function summarizeTransactions(transactions: BankrollRow[]) {
  let currentBalance = 0;
  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let tournamentInvestments = 0;
  let tournamentWinnings = 0;

  for (const transaction of transactions) {
    const signed = toSignedAmount(transaction.type, transaction.amount);
    currentBalance += signed;
    if (transaction.type === "deposit") {
      totalDeposits += Math.abs(signed);
    } else if (transaction.type === "withdrawal") {
      totalWithdrawals += Math.abs(signed);
    } else if (transaction.type === "tournament_buyin") {
      tournamentInvestments += Math.abs(signed);
    } else if (transaction.type === "tournament_payout") {
      tournamentWinnings += Math.abs(signed);
    }
  }

  return {
    source: "bankroll_transactions",
    current_balance: roundMoney(currentBalance),
    total_deposits: roundMoney(totalDeposits),
    total_withdrawals: roundMoney(totalWithdrawals),
    tournament_investments: roundMoney(tournamentInvestments),
    tournament_winnings: roundMoney(tournamentWinnings),
    transactions_count: transactions.length,
  };
}
