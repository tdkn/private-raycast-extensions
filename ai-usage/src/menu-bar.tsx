import { Color, environment, Icon, Keyboard, MenuBarExtra, openExtensionPreferences } from "@raycast/api";
import { menuLimit, primary, remainingPercent, resetDate } from "./limits";
import { useUsage } from "./usage";

export default function MenuBar() {
  const provider = environment.commandName === "claude-menu-bar" ? "Claude" : "ChatGPT";
  const { usage, isLoading, refresh } = useUsage(provider);
  const { rows, stale } = usage[0];
  const main = primary(rows);
  const icon = { source: `${provider}.png`, tintColor: Color.PrimaryText };
  const title = main ? `${stale ? "~" : ""}${remainingPercent(main.used)}%` : "–";
  const tooltip = main
    ? `${provider} · ${menuLimit(main)}${stale ? " (last known)" : ""}`
    : `${provider} · Unavailable`;
  return (
    <MenuBarExtra icon={icon} title={title} isLoading={isLoading} tooltip={tooltip}>
      <MenuBarExtra.Section title={provider + (stale && rows.length ? " · Last known usage" : "")}>
        {!rows.length && <MenuBarExtra.Item title={stale ? "Check CLI login and settings" : "Loading…"} />}
        {rows.map((row) => (
          <MenuBarExtra.Item
            key={row.label}
            title={menuLimit(row)}
            tooltip={row.reset ? `Resets ${resetDate(row.reset)} · Click to refresh` : "Click to refresh"}
            onAction={refresh}
          />
        ))}
      </MenuBarExtra.Section>
      <MenuBarExtra.Section>
        <MenuBarExtra.Item
          icon={Icon.ArrowClockwise}
          title="Refresh Usage"
          shortcut={Keyboard.Shortcut.Common.Refresh}
          onAction={refresh}
        />
        <MenuBarExtra.Item icon={Icon.Gear} title="Settings…" onAction={openExtensionPreferences} />
      </MenuBarExtra.Section>
    </MenuBarExtra>
  );
}
