import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClaude, parseCodex, primary } from "../src/limits.ts";

test("Claude reads session and weekly limits from the /usage JSON result", () => {
  const result = [
    "Current session: 3% used · resets 8:30pm (Asia/Tokyo)",
    "Current week (all models): 54% used · resets Dec 14 at 6pm (Asia/Tokyo)",
    "Current week (Other 4.5): 0% used",
    "Activity: 19% used · resets 9pm",
  ].join("\n");
  assert.deepEqual(parseClaude({ is_error: false, result }, new Date(2026, 11, 14, 16)), [
    { label: "5-hour", used: 3, reset: +new Date(2026, 11, 14, 20, 30) },
    { label: "Weekly", used: 54, reset: +new Date(2026, 11, 14, 18) },
    { label: "Other 4.5 weekly", used: 0, reset: undefined },
  ]);
});

test("Claude rolls resets over midnight and into the next year", () => {
  const rows = parseClaude(
    { result: "Current session: 1% used · resets 12:30am\nCurrent week (all models): 10% used · resets Jan 2 at 12pm" },
    new Date(2026, 11, 31, 23),
  );
  assert.deepEqual(
    rows.map((row) => row.reset),
    [+new Date(2027, 0, 1, 0, 30), +new Date(2027, 0, 2, 12)],
  );
});

test("Claude keeps the reset hour on the morning after daylight saving starts", (t) => {
  const { TZ } = process.env;
  t.after(() => {
    if (TZ === undefined) delete process.env.TZ;
    else process.env.TZ = TZ;
  });
  process.env.TZ = "America/New_York";
  const [row] = parseClaude({ result: "Current session: 1% used · resets 2:30am" }, new Date(2026, 2, 8, 23));
  assert.equal(row.reset, Date.parse("2026-03-09T02:30:00-04:00"));
});

test("Claude ignores incomplete windows and unrelated percentages", () => {
  const result = "Current session: unavailable\nCurrent week (all models): 51% used\nOther: 10% used";
  assert.deepEqual(parseClaude({ result }), [{ label: "Weekly", used: 51, reset: undefined }]);
});

test("Claude ignores failed or missing usage results", () => {
  assert.deepEqual(parseClaude({ is_error: true, result: "Current session: 4% used" }), []);
  assert.deepEqual(parseClaude({}), []);
  assert.deepEqual(parseClaude({ result: null }), []);
  assert.deepEqual(parseClaude({ result: "Usage unavailable" }), []);
});

test("Codex prefers named limits and distinguishes missing from zero usage", () => {
  const weekly = { usedPercent: 68, windowDurationMins: 10080, resetsAt: 1797657190 };
  const rateLimits = {
    primary: { windowDurationMins: 10080 },
    secondary: { usedPercent: 0, windowDurationMins: 300, resetsAt: null },
  };
  assert.deepEqual(parseCodex({ rateLimitsByLimitId: { codex: { primary: weekly, secondary: null } }, rateLimits }), [
    { label: "Weekly", used: 68, reset: 1797657190000 },
  ]);
  assert.deepEqual(parseCodex({ rateLimits }), [{ label: "5-hour", used: 0, reset: undefined }]);
});

test("5-hour outranks Weekly and Weekly outranks model-specific limits", () => {
  const model = { label: "Sonnet weekly", used: 12 };
  const weekly = { label: "Weekly", used: 69 };
  const session = { label: "5-hour", used: 0 };
  assert.equal(primary([model, weekly, session]), session);
  assert.equal(primary([model, weekly]), weekly);
});
