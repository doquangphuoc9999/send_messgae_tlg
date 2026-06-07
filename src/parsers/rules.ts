export const strongBillSignalKeywords = [
  "bill",
  "bet",
  "betting",
  "ticket",
  "wager",
  "stake",
  "odds",
  "selection",
  "market",
  "match",
  "potential",
  "payout"
];

export const weakBillSignalKeywords = [
  "win",
  "status"
];

export const billSignalKeywords = [...strongBillSignalKeywords, ...weakBillSignalKeywords];

export const loginSignalKeywords = [
  "login",
  "log in",
  "sign in",
  "password",
  "captcha",
  "otp",
  "one-time",
  "verification",
  "verify",
  "security check"
];

export const fieldKeyAliases: Record<string, string[]> = {
  billId: ["bill_id", "billid", "ticket_id", "ticketid", "ticket_no", "receipt_id", "order_id", "bet_id", "betid"],
  account: ["account", "username", "user_name", "member", "member_name", "login_name", "customer"],
  betTime: ["bet_time", "bettime", "created_at", "createdat", "placed_at", "placedat", "time", "date"],
  sport: ["sport", "sport_name", "game", "game_type", "type", "league", "category"],
  matchName: ["match", "match_name", "event", "event_name", "fixture", "game_name", "teams"],
  market: ["market", "market_name", "bet_type", "bettype", "play_type"],
  selection: ["selection", "selection_name", "pick", "bet_selection", "choice", "team", "runner"],
  odds: ["odds", "price", "rate", "handicap_odds"],
  stake: ["stake", "amount", "bet_amount", "betamount", "wager", "money"],
  potentialWin: ["potential_win", "potentialwin", "possible_win", "possiblewin", "payout", "win_amount", "return_amount"],
  status: ["status", "state", "result", "settlement_status"]
};

export const regexRules: Record<string, RegExp[]> = {
  billId: [/bill(?:\s*id)?\s*[:#]\s*([A-Za-z0-9._-]+)/i, /ticket(?:\s*id| no)?\s*[:#]\s*([A-Za-z0-9._-]+)/i],
  account: [/account\s*[:#]\s*([^\n\r|]+)/i, /user(?:name)?\s*[:#]\s*([^\n\r|]+)/i],
  betTime: [/(?:bet\s*time|time|placed\s*at)\s*[:#]\s*([^\n\r|]+)/i],
  sport: [/(?:sport|game(?:\s*type)?)\s*[:#]\s*([^\n\r|]+)/i],
  matchName: [/(?:match|event)\s*[:#]\s*([^\n\r|]+)/i],
  market: [/market\s*[:#]\s*([^\n\r|]+)/i],
  selection: [/selection\s*[:#]\s*([^\n\r|]+)/i, /pick\s*[:#]\s*([^\n\r|]+)/i],
  odds: [/odds\s*[:#]\s*([0-9.,+-]+)/i],
  stake: [/stake\s*[:#]\s*([0-9.,+-]+)/i, /amount\s*[:#]\s*([0-9.,+-]+)/i],
  potentialWin: [/(?:potential\s*win|possible\s*win|payout)\s*[:#]\s*([0-9.,+-]+)/i],
  status: [/status\s*[:#]\s*([^\n\r|]+)/i]
};
