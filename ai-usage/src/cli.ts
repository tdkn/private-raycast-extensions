import { execFile, spawn } from "node:child_process";
import { homedir, userInfo } from "node:os";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { parseClaude, parseCodex, type Limit } from "./limits.ts";

function cliEnvironment() {
  // GUI launches may lack the account environment Claude uses to identify a subscription.
  const { homedir: home, username, shell } = userInfo();
  const path = [
    "/usr/bin:/bin:/usr/sbin:/sbin",
    "/opt/homebrew/bin",
    "/usr/local/bin",
    `${home}/.local/bin`,
    `${home}/.local/share/mise/shims`,
    process.env.PATH,
  ];
  return {
    HOME: home,
    USER: username,
    LOGNAME: username,
    SHELL: shell ?? "/bin/zsh",
    TMPDIR: process.env.TMPDIR,
    PATH: path.filter(Boolean).join(":"),
    TERM: "xterm-256color",
    LANG: "en_US.UTF-8",
    LC_ALL: "en_US.UTF-8",
  };
}

function start(command: string, args: string[]) {
  return spawn(command, args, {
    cwd: homedir(),
    detached: true,
    env: cliEnvironment(),
    stdio: ["pipe", "pipe", "ignore"],
  });
}

type Process = ReturnType<typeof start>;
type Finish = (rows?: Limit[]) => void;

function killGroup(pid: number) {
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // The group may already have exited.
  }
}

function collect(child: Process, signal: AbortSignal, read: (finish: Finish) => void): Promise<Limit[]> {
  return new Promise((resolve) => {
    let done = false;
    const stop = () => finish();
    const timeout = setTimeout(stop, 15000);
    function finish(rows: Limit[] = []) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      child.stdin.end();
      const { pid } = child;
      if (!pid || child.exitCode !== null || child.signalCode) return resolve(rows);

      const kill = setTimeout(killGroup, rows.length ? 800 : 0, pid);
      child.once("exit", () => {
        clearTimeout(kill);
        resolve(rows);
      });
    }
    child.on("error", stop);
    child.stdin.on("error", stop);
    child.once("close", stop);
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) return stop();
    read(finish);
  });
}

export function readCodex(signal: AbortSignal) {
  const child = start("codex", ["app-server", "--stdio"]);
  return collect(child, signal, (finish) => {
    function send(message: object) {
      child.stdin.write(JSON.stringify(message) + "\n");
    }
    createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const message = JSON.parse(line);
        if (message.error) return finish();
        if (message.id === 1 && message.result) {
          send({ method: "initialized" });
          send({ id: 2, method: "account/rateLimits/read", params: {} });
        } else if (message.id === 2) {
          finish(parseCodex(message.result));
        }
      } catch {
        finish();
      }
    });
    send({ id: 1, method: "initialize", params: { clientInfo: { name: "ai-usage", version: "1.0.0" } } });
  });
}

export async function readClaude(signal: AbortSignal) {
  if (signal.aborted) return [];
  const request = promisify(execFile)(
    "claude",
    [
      "-p",
      "/usage",
      "--output-format",
      "json",
      "--no-session-persistence",
      "--safe-mode",
      "--strict-mcp-config",
      "--setting-sources",
      "user",
      "--tools",
      "",
    ],
    { cwd: homedir(), env: cliEnvironment(), signal, timeout: 15000 },
  );
  // Print mode also reads piped input. Send EOF so it can process /usage immediately.
  request.child.stdin?.end();
  const { stdout } = await request;
  return parseClaude(JSON.parse(stdout));
}
