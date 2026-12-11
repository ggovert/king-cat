import { test } from "node:test";
import assert from "node:assert/strict";
import { FocusGame, MINUTE, focusByDay, focusedSeconds, formatFocus, tallyBreaks } from "./game.mjs";

function newGame(coins = 0) {
  const game = new FocusGame(coins);
  game.start({ id: "session-1", task: "Study", allowedApps: ["Google Docs", "YouTube"], minutes: 25 }, 0);
  return game;
}

test("a glance under ten seconds neither spawns a stray nor breaks focus", () => {
  const game = newGame();
  game.leave(50_000);
  assert.equal(game.return(59_999), null);
  game.tick(MINUTE);
  assert.equal(game.coins, 6);
  assert.deepEqual([...game.unlocked], ["Tent"]);
  assert.equal(game.strays.length, 0);
});

test("strays spawn at ten seconds and every three seconds after, capped at twenty", () => {
  const game = newGame(40);
  game.leave(0);
  game.tick(9_999);
  assert.equal(game.strays.length, 0);
  game.tick(10_000);
  assert.equal(game.strays.length, 1);
  game.tick(100_000);
  assert.deepEqual(game.strays.map(stray => stray.bornAt), Array.from({ length: 20 }, (_, index) => 10_000 + 3_000 * index));
  assert.equal(game.coins, 29);
  assert.equal(game.return(101_000).spawned, 20);
  const verdict = game.answer("Instagram", 101_000);
  assert.equal(verdict.row.counted, true);
  assert.equal(verdict.row.seconds_away, 101);
  assert.equal(game.strays.length, 20);
  assert.equal(game.session.focusMs, 0);
});

test("forgiveness waves strays out one at a time and never refunds lost gold", () => {
  const game = newGame(10);
  game.leave(0);
  game.return(75_000);
  assert.equal(game.strays.length, 20);
  const verdict = game.answer("Google Docs", 75_000);
  assert.equal(verdict.forgiven, true);
  assert.equal(verdict.row.counted, false);
  game.tick(75_550);
  assert.equal(game.strays.length, 19);
  game.tick(75_910);
  assert.equal(game.strays.length, 18);
  game.tick(82_390);
  assert.equal(game.strays.length, 0);
  assert.equal(game.coins, 8);
});

test("thinking is forgiven twice; allowed apps and Work stuff still work afterward", () => {
  const game = newGame();
  const answers = ["I was just thinking, I swear", "I was just thinking, I swear", "I was just thinking, I swear", "Google Docs", "Work stuff"];
  const results = answers.map((reason, i) => {
    const left = i * 30_000;
    game.leave(left);
    game.return(left + 10_000);
    const verdict = game.answer(reason, left + 10_000);
    game.resume(left + 12_000);
    return { counted: verdict.row.counted, pleasLeft: game.pleasLeft };
  });
  assert.deepEqual(results.map(result => result.counted), [false, false, true, false, false]);
  assert.deepEqual(results.map(result => result.pleasLeft), [1, 0, 0, 0, 0]);
  assert.deepEqual(game.strays.map(stray => stray.id), [3]);
});

test("pardons clear only the current absence and denied pleas never rank as apps", () => {
  const game = newGame(5);
  const cases = ["TikTok", "Messages", "Work stuff", "I was just thinking, I swear", "I was just thinking, I swear", "I was just thinking, I swear"];
  const rows = cases.map((reason, index) => {
    const start = index * 20_000;
    game.leave(start);
    game.return(start + 10_000);
    const verdict = game.answer(reason, start + 10_000);
    game.resume(start + 11_000);
    return verdict.row;
  });
  assert.deepEqual(game.strays.map(stray => stray.id), [1, 2, 6]);
  const totals = tallyBreaks(rows);
  assert.deepEqual(totals.sessions.get("session-1"), { breaks: 6, distractions: 3 });
  assert.deepEqual([...totals.apps], [["TikTok", 1], ["Messages", 1]]);
});

test("five uninterrupted focused minutes earn gold and sends one unpardoned stray away", () => {
  const game = newGame(5);
  game.tick(4 * MINUTE);
  game.leave(4 * MINUTE);
  game.return(4 * MINUTE + 13_000);
  game.answer("Other", 4 * MINUTE + 13_000);
  const resumed = 5 * MINUTE;
  game.resume(resumed);
  game.tick(resumed + 5 * MINUTE - 1);
  assert.equal(game.strays.length, 2);
  game.tick(resumed + 5 * MINUTE + 550);
  assert.equal(game.strays.length, 1);
  const { row, recap } = game.end(resumed + 5 * MINUTE + 550);
  assert.equal(row.focused_minutes, 9);
  assert.equal(row.coins_earned, 14);
  assert.ok(row.coins_lost > 0);
  assert.equal(recap.strays, 1);
  assert.equal(game.strays.length, 1);
});

test("the starting treasury earns early gold and a stray survives the end of a session", () => {
  const game = new FocusGame();
  const setup = { id: "demo", task: "Study", allowedApps: [], minutes: 25 };
  game.start(setup, 0);
  assert.equal(game.coins, 5);
  game.leave(10_000);
  assert.equal(game.coins, 6);
  game.return(22_000);
  game.tick(90_000);
  assert.equal(game.coins, 6);
  game.answer("Instagram", 90_000);
  game.resume(90_000);
  const { row } = game.end(91_000);
  assert.equal(row.coins_earned, 1);
  assert.equal(game.strays.length, 1);
  game.tick(148_000);
  assert.equal(game.coins, 5);
  game.start({ ...setup, id: "next" }, 148_000);
  assert.equal(game.strays.length, 1);
});

test("a finished timer never credits more than the planned duration", () => {
  const game = newGame();
  game.tick(30 * MINUTE);
  assert.equal(game.finished, true);
  assert.equal(game.end(30 * MINUTE).row.focused_minutes, 25);
});

test("focus history preserves short sessions and adds raw seconds before formatting daily totals", () => {
  const short = newGame().end(40_000).row;
  const longer = newGame().end(105_000).row;
  assert.equal(formatFocus(focusedSeconds(short)), "40s");
  assert.equal(formatFocus(focusedSeconds(longer)), "1m 45s");
  assert.equal(formatFocus([...focusByDay([longer, longer]).values()][0]), "3m 30s");
  assert.equal(focusedSeconds({ focused_minutes: 2, focused_seconds: null }), 120);
});

test("a forgiven 90-second break stays linked to its session without ranking as a distraction", () => {
  const game = newGame(1);
  game.leave(0);
  game.return(90_000);
  const forgiven = game.answer("I was just thinking, I swear", 90_000).row;
  assert.equal(game.coins, 0);
  assert.equal(forgiven.seconds_away, 90);
  game.resume(92_000);
  game.leave(100_000);
  game.return(110_000);
  const counted = game.answer("Instagram", 110_000).row;
  const totals = tallyBreaks([forgiven, counted, { ...counted, session_id: "other-session" }]);
  assert.deepEqual(totals.sessions.get("session-1"), { breaks: 2, distractions: 1 });
  assert.deepEqual(totals.sessions.get("other-session"), { breaks: 1, distractions: 1 });
  assert.deepEqual([...totals.apps], [["Instagram", 2]]);
});
