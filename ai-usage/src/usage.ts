import { Cache } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { readClaude, readCodex } from "./cli";
import type { Limit } from "./limits";

const cache = new Cache();
const providers = ["Claude", "ChatGPT"] as const;
type Provider = (typeof providers)[number];

type Snapshot = { provider: Provider; rows: Limit[]; checked: number; stale: boolean };

function cached(provider: Provider): Snapshot {
  const data = cache.get(provider);
  return data ? JSON.parse(data) : { provider, rows: [], checked: 0, stale: false };
}

export function useUsage(only?: Provider) {
  const selected = only ? [only] : providers;
  const [usage, setUsage] = useState(() => selected.map(cached));
  const [isLoading, setLoading] = useState(true);
  const active = useRef<AbortController | null>(null);

  async function update(provider: Provider, signal: AbortSignal, force: boolean) {
    const previous = cached(provider);
    const checked = Date.now();
    const interval = previous.stale ? 15_000 : 105_000;
    const expired = previous.rows.some(({ reset }) => reset && reset <= checked);
    if (!force && !expired && checked - previous.checked < interval) return;

    const rows = await (provider === "Claude" ? readClaude(signal) : readCodex(signal)).catch(() => []);
    if (signal.aborted) return;

    const next: Snapshot = { provider, checked, rows: rows.length ? rows : previous.rows, stale: !rows.length };
    cache.set(provider, JSON.stringify(next));
    setUsage((current) => current.map((item) => (item.provider === provider ? next : item)));
  }

  async function refresh(force: boolean) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setLoading(true);
    try {
      await Promise.all(selected.map((provider) => update(provider, signal, force)));
    } finally {
      if (active.current === controller) active.current = null;
      if (!signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh(false);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, []);
  return { usage, isLoading, refresh: () => refresh(true) };
}
