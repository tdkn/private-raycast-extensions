export type Limit = { label: string; used: number; reset?: number };

export function remainingPercent(used: number) {
  return Math.max(0, Math.min(100, Math.round((100 - used) * 100) / 100));
}

export function primary(rows: Limit[]): Limit | undefined {
  return rows.find((row) => row.label === "5-hour") ?? rows.find((row) => row.label === "Weekly") ?? rows[0];
}

type Window = { usedPercent: number; windowDurationMins?: number | null; resetsAt?: number | null };
type Limits = { primary?: Window | null; secondary?: Window | null };

export function parseCodex(result: { rateLimitsByLimitId?: { codex?: Limits }; rateLimits?: Limits }): Limit[] {
  const limits = result.rateLimitsByLimitId?.codex ?? result.rateLimits;
  const rows: Limit[] = [];
  for (const window of [limits?.primary, limits?.secondary]) {
    if (!window || !Number.isFinite(window.usedPercent)) continue;
    const minutes = window.windowDurationMins;
    const label = minutes === 300 ? "5-hour" : minutes === 10080 ? "Weekly" : minutes ? `${minutes} min` : "Usage";
    rows.push({ label, used: window.usedPercent, reset: window.resetsAt ? window.resetsAt * 1000 : undefined });
  }
  return rows;
}

// Claude reports local wall time, omitting the day for sessions and the year for weekly limits.
function resetTime(text: string, now: Date) {
  const match = text.match(/Resets\s+(?:([A-Z][a-z]{2}) (\d{1,2}) at )?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (!match) return;
  const [, month, day, hours, minutes, period] = match;
  const hour = (Number(hours) % 12) + (period.toLowerCase() === "pm" ? 12 : 0);
  const minute = Number(minutes ?? 0);
  const year = now.getFullYear();
  if (month) {
    const index = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(month.toLowerCase());
    if (index < 0) return;
    const nextYear = now.getMonth() === 11 && index === 0;
    return new Date(nextYear ? year + 1 : year, index, Number(day), hour, minute).getTime();
  }
  // Build each day from its wall time; shifting a date that daylight saving adjusted would keep the wrong hour.
  const onDay = (date: number) => new Date(year, now.getMonth(), date, hour, minute).getTime();
  const today = onDay(now.getDate());
  return today < now.getTime() - 60000 ? onDay(now.getDate() + 1) : today;
}

export function parseClaude(response: { is_error?: boolean; result?: unknown }, now = new Date()): Limit[] {
  if (response?.is_error || typeof response?.result !== "string") return [];
  const rows: Limit[] = [];
  for (const line of response.result.split("\n")) {
    const match = line.match(/^\s*Current (?:session|week \(([\w .+-]{1,40})\)):\s*(\d+(?:\.\d+)?)\s*% used\b/);
    if (!match) continue;
    const [, model, used] = match;
    const label = !model ? "5-hour" : model === "all models" ? "Weekly" : `${model} weekly`;
    rows.push({ label, used: Number(used), reset: resetTime(line, now) });
  }
  return rows;
}

export function remaining(reset: number | undefined, now = Date.now()) {
  if (!reset) return "Reset unknown";
  const minutes = Math.ceil((reset - now) / 60000);
  if (minutes <= 0) return "Reset due";
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function menuLimit({ label, used, reset }: Limit, now = Date.now()) {
  const time = remaining(reset, now);
  const countdown = reset && reset > now ? `Resets in ${time}` : time;
  return `${remainingPercent(used)}% left · ${label} · ${countdown}`;
}

export function resetDate(reset: number) {
  const date = new Date(reset);
  return `${date.getMonth() + 1}/${date.getDate()} ${date.toTimeString().slice(0, 5)}`;
}
