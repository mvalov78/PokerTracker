/**
 * OpenAI function schemas for read-only poker queries.
 */

export const POKER_QUERY_TOOL_DEFINITIONS = [
  {
    type: "function" as const,
    name: "list_tournaments",
    description:
      "List the current user's tournaments with optional filters. Use for requests like last N tournaments.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        limit: {
          type: ["integer", "null"],
          description:
            "How many tournaments to return, 1-50. If the user asks for N, use N. Default 10.",
        },
        venue: {
          type: ["string", "null"],
          description: "Filter by venue name, partial match.",
        },
        name_contains: {
          type: ["string", "null"],
          description: "Filter by tournament name, partial match.",
        },
        date_from: {
          type: ["string", "null"],
          description: "Inclusive start date, YYYY-MM-DD.",
        },
        date_to: {
          type: ["string", "null"],
          description: "Inclusive end date, YYYY-MM-DD.",
        },
        result_status: {
          type: ["string", "null"],
          enum: ["all", "with_result", "without_result", null],
          description: "Filter by whether a result exists.",
        },
        tournament_type: {
          type: ["string", "null"],
          enum: ["freezeout", "rebuy", "addon", "bounty", "satellite", null],
          description: "Filter by tournament type, for example satellite.",
        },
      },
      required: [
        "limit",
        "venue",
        "name_contains",
        "date_from",
        "date_to",
        "result_status",
        "tournament_type",
      ],
    },
  },
  {
    type: "function" as const,
    name: "get_tournament_stats",
    description:
      "Calculate tournament statistics: count, buy-in, winnings, profit, ROI, ITM.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        venue: {
          type: ["string", "null"],
          description: "Optional venue filter.",
        },
        date_from: {
          type: ["string", "null"],
          description: "Inclusive start date, YYYY-MM-DD.",
        },
        date_to: {
          type: ["string", "null"],
          description: "Inclusive end date, YYYY-MM-DD.",
        },
        name_contains: {
          type: ["string", "null"],
          description:
            "Filter by tournament name, partial match. Use for satellites, sat hr, выборка.",
        },
        tournament_type: {
          type: ["string", "null"],
          enum: ["freezeout", "rebuy", "addon", "bounty", "satellite", null],
          description: "Filter by tournament type, for example satellite.",
        },
      },
      required: [
        "venue",
        "date_from",
        "date_to",
        "name_contains",
        "tournament_type",
      ],
    },
  },
  {
    type: "function" as const,
    name: "get_bankroll_summary",
    description:
      "Get bankroll balance. Uses bankroll transactions when present, otherwise tournament profit.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {},
      required: [],
    },
  },
  {
    type: "function" as const,
    name: "list_bankroll_transactions",
    description: "List recent bankroll transactions for the current user.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        limit: {
          type: ["integer", "null"],
          description:
            "How many transactions to return, 1-50. If the user asks for N, use N. Default 10.",
        },
        type: {
          type: ["string", "null"],
          enum: [
            "deposit",
            "withdrawal",
            "tournament_buyin",
            "tournament_payout",
            "transfer",
            null,
          ],
        },
      },
      required: ["limit", "type"],
    },
  },
  {
    type: "function" as const,
    name: "export_report",
    description:
      "Create an Excel or PDF file for the current user. Use when the user asks for a file, spreadsheet, xls, xlsx, Excel, or PDF.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        format: {
          type: ["string", "null"],
          enum: ["xlsx", "xls", "pdf", null],
          description: "xlsx for Excel tables, pdf for PDF files.",
        },
        report: {
          type: ["string", "null"],
          enum: ["tournaments", "stats", "bankroll", "transactions", null],
          description: "Which dataset to export.",
        },
        limit: {
          type: ["integer", "null"],
          description:
            "How many rows to export, 1-200. If the user asks for N, use N. Default 200.",
        },
        venue: {
          type: ["string", "null"],
          description: "Optional venue filter.",
        },
        name_contains: {
          type: ["string", "null"],
          description: "Optional tournament name filter.",
        },
        date_from: {
          type: ["string", "null"],
          description: "Inclusive start date, YYYY-MM-DD.",
        },
        date_to: {
          type: ["string", "null"],
          description: "Inclusive end date, YYYY-MM-DD.",
        },
        result_status: {
          type: ["string", "null"],
          enum: ["all", "with_result", "without_result", null],
        },
        tournament_type: {
          type: ["string", "null"],
          enum: ["freezeout", "rebuy", "addon", "bounty", "satellite", null],
        },
        type: {
          type: ["string", "null"],
          enum: [
            "deposit",
            "withdrawal",
            "tournament_buyin",
            "tournament_payout",
            "transfer",
            null,
          ],
          description: "Optional bankroll transaction type filter.",
        },
        filename: {
          type: ["string", "null"],
          description: "Optional file name without a path.",
        },
      },
      required: [
        "format",
        "report",
        "limit",
        "venue",
        "name_contains",
        "date_from",
        "date_to",
        "result_status",
        "tournament_type",
        "type",
        "filename",
      ],
    },
  },
];
