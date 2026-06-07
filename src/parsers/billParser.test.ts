import assert from "node:assert/strict";
import { maybeContainsBillData, parseBillEvent } from "./billParser";

const jsonResult = parseBillEvent({
  ticket_id: "B123",
  account: "demo-user",
  bet_time: "2026-06-06 12:00:00",
  sport: "Football",
  match_name: "A vs B",
  market: "Winner",
  selection: "A",
  odds: "1.95",
  stake: "100",
  potential_win: "195",
  status: "Pending"
});

assert.equal(jsonResult.failed, false);
assert.equal(jsonResult.bills.length, 1);
assert.equal(jsonResult.bills[0]?.billId, "B123");
assert.equal(jsonResult.bills[0]?.stake, "100");

const textResult = parseBillEvent(
  undefined,
  "New Betting Bill\nAccount: demo-user\nMatch: A vs B\nMarket: Winner\nSelection: A\nOdds: 1.95\nStake: 100\nStatus: Pending"
);

assert.equal(textResult.failed, false);
assert.equal(textResult.bills.length, 1);
assert.equal(textResult.bills[0]?.matchName, "A vs B");

const unknownResult = parseBillEvent(undefined, "hello world");
assert.equal(unknownResult.failed, false);
assert.equal(unknownResult.bills.length, 0);

const statusOnlyResult = parseBillEvent(undefined, "window._env_={status:{ip:'pending',env:'pending'}}");
assert.equal(statusOnlyResult.failed, false);
assert.equal(statusOnlyResult.bills.length, 0);
assert.equal(maybeContainsBillData("window._env_={status:{ip:'pending',env:'pending'}}"), false);
assert.equal(maybeContainsBillData('"bet_time":"2026-06-06","stake":"100"'), true);

const matchListResult = parseBillEvent({
  code: 0,
  data: {
    matches: [
      {
        sid: 1,
        iid: 4425495,
        state: "not_start",
        name: "South Korea-vs-Czech Republic",
        tnName: "2026 FIFA World Cup",
        market: "winner"
      }
    ]
  }
});

assert.equal(matchListResult.bills.length, 0);

console.log("Parser tests passed");
