# AI Usage

Check Claude Code and ChatGPT (Codex) subscription limits from the macOS menu bar and a Raycast Root Search widget.

## Try it locally

1. Sign in to the Claude Code and Codex CLIs. Run `npm ci` and `npm run dev` in this directory.
2. Run **ChatGPT Usage Menu Bar** and **Claude Usage Menu Bar** in Root Search to enable both items and background refresh. Add **AI Usage** from **Manage Widgets** to show the widget.

The menu bar shows the percentage remaining next to each provider’s icon. It uses the 5-hour window when available and the weekly window otherwise. Hold ⌘ and drag an icon to reposition it. Open either menu to see how long until each limit resets. Hover over a row for the local reset date and time.

Each widget ring shows the percentage remaining. Use a widget at least one third of the row wide to see both providers together. Hover over a ring for the countdown and reset date. Select the widget and use ⌘⇧↓ and ⌘⇧↑ to page through additional windows.

Both views refresh approximately every two minutes. Choose **Refresh Usage** to refresh manually. If a refresh fails, the menu bar prefixes the last known percentage with `~` and the widget dims the ring. Missing windows are omitted.

The extension runs `claude -p /usage` in safe mode with tools and session persistence disabled. It reads the usage text from the JSON response. No trusted project folder is required.

For Codex, the extension reads the `account/rateLimits/read` response. It caches parsed limits and refresh status locally. It does not store credentials or raw CLI output.

## Development

Run `npm test`, `npm run lint`, and `npm run build`. The build output goes to `dist`.

The extension’s MIT license does not cover the Claude and ChatGPT icons, which are brand assets.
