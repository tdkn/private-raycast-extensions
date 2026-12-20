import { Action, ActionPanel, Color, Icon, Widget, openExtensionPreferences } from "@raycast/api";
import { primary, remaining, remainingPercent, resetDate } from "../limits";
import { useUsage } from "../usage";

export default function UsageWidget() {
  const { usage, isLoading, refresh } = useUsage();
  const main = usage.map((item) => ({ ...item, row: primary(item.rows) }));
  const additional = main.flatMap((item) =>
    item.rows.filter((row) => row !== item.row).map((row) => ({ ...item, row })),
  );
  return (
    <Widget.Gauges
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action title="Refresh Usage" icon={Icon.ArrowClockwise} onAction={refresh} />
          <Action title="Open Extension Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />
        </ActionPanel>
      }
    >
      <Widget.EmptyState title="Usage unavailable" subtitle="Check CLI logins and settings" />
      {[...main, ...additional].map(({ provider, row, stale }) => {
        const percent = row && remainingPercent(row.used);
        return (
          <Widget.Gauges.Item
            key={provider + row?.label}
            title={provider}
            icon={{ source: `${provider}.png`, tintColor: Color.PrimaryText }}
            color={Color.PrimaryText}
            fraction={percent === undefined ? undefined : percent / 100}
            value={row ? `${percent}%` : "–"}
            subtitle={row?.label.replace(/ weekly$/, "") ?? "No data"}
            isStale={stale}
            tooltip={
              row
                ? [
                    `${row.label} · ${percent}% left`,
                    remaining(row.reset),
                    row.reset && `Resets ${resetDate(row.reset)}`,
                    stale && "Last known usage",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "Check CLI setup"
            }
          />
        );
      })}
    </Widget.Gauges>
  );
}
