#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const DEFAULT_WIN_CLI_JS_RELATIVE = path.win32.join(
  "app.asar",
  "dsh",
  "node_modules",
  "@deepseek-ai",
  "dsh-desktop-host",
  "lib",
  "cli.js"
);

function uniqueNonEmpty(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function isWsl(env, readFileSync) {
  if (env.WSL_DISTRO_NAME || env.WSL_INTEROP) return true;
  try {
    const version = readFileSync("/proc/version", "utf8");
    return /microsoft/i.test(version);
  } catch {
    return false;
  }
}

function extractWinCliJsRelative(dshCmdPath, existsSync, readFileSync) {
  if (!existsSync(dshCmdPath)) return DEFAULT_WIN_CLI_JS_RELATIVE;
  try {
    const content = readFileSync(dshCmdPath, "utf8");
    const match = content.match(/app\.asar\\[^\s"]+/i);
    if (match) return match[0];
  } catch {
    // Fall back to default relative path inside app.asar.
  }
  return DEFAULT_WIN_CLI_JS_RELATIVE;
}

function resolveWindowsDesktopDir(dir, existsSync, readFileSync, env) {
  const exe = path.win32.join(dir, "DeepSeek Harness.exe");
  const asar = path.win32.join(dir, "resources", "app.asar");
  const dshCmd = path.win32.join(dir, "resources", "runtime", "cli", "bin", "dsh.cmd");

  // Standard Node.js cannot stat paths inside app.asar, so only verify exe and app.asar.
  if (existsSync(exe) && existsSync(asar)) {
    const cliRel = extractWinCliJsRelative(dshCmd, existsSync, readFileSync);
    const cliJs = path.win32.join(dir, "resources", cliRel);
    return {
      command: exe,
      args: ["--expose-internals", cliJs, "--profile", "cua-mcp"],
      env: { ELECTRON_RUN_AS_NODE: "1" },
      source: "windows-desktop-electron"
    };
  }

  if (existsSync(dshCmd)) {
    return {
      command: env.ComSpec || env.COMSPEC || "cmd.exe",
      args: ["/d", "/c", dshCmd, "--profile", "cua-mcp"],
      env: {},
      source: "windows-desktop-cmd"
    };
  }

  return null;
}

function resolveMacosDesktopDir(dir, existsSync) {
  const candidates = uniqueNonEmpty([
    path.posix.join(dir, "Contents", "Resources", "runtime", "cli", "bin", "dsh"),
    path.posix.join(dir, "DeepSeek Harness.app", "Contents", "Resources", "runtime", "cli", "bin", "dsh"),
    path.posix.join(dir, "resources", "runtime", "cli", "bin", "dsh"),
    path.posix.join(dir, "dsh")
  ]);

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return {
        command: candidate,
        args: ["--profile", "cua-mcp"],
        env: {},
        source: "macos-desktop"
      };
    }
  }
  return null;
}

function resolveFromPath(platform, env, existsSync) {
  const rawPath = env.PATH || env.Path || "";
  const sep = platform === "win32" ? ";" : ":";
  const pathMod = platform === "win32" ? path.win32 : path.posix;
  const dirs = uniqueNonEmpty(rawPath.split(sep));

  for (const dir of dirs) {
    if (platform === "win32") {
      const exe = pathMod.join(dir, "dsh.exe");
      if (existsSync(exe)) {
        return {
          command: exe,
          args: ["--profile", "cua-mcp"],
          env: {},
          source: "path-fallback"
        };
      }
      const cmd = pathMod.join(dir, "dsh.cmd");
      if (existsSync(cmd)) {
        return {
          command: env.ComSpec || env.COMSPEC || "cmd.exe",
          args: ["/d", "/c", cmd, "--profile", "cua-mcp"],
          env: {},
          source: "path-fallback"
        };
      }
    } else if (platform === "darwin") {
      const bin = pathMod.join(dir, "dsh");
      if (existsSync(bin)) {
        return {
          command: bin,
          args: ["--profile", "cua-mcp"],
          env: {},
          source: "path-fallback"
        };
      }
    }
  }
  return null;
}

/**
 * Resolve how to launch DeepSeek Harness `cua-mcp` on the current platform.
 * Throws a descriptive Error if no compatible installation is found or on WSL/Linux.
 */
export function resolveLaunchSpec(options = {}) {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const homeDir = options.homeDir ?? os.homedir();
  const existsSync = options.existsSync ?? fs.existsSync;
  const readFileSync = options.readFileSync ?? fs.readFileSync;

  // 1. WSL / unsupported Linux guard.
  if (platform === "linux") {
    if (isWsl(env, readFileSync)) {
      throw new Error(
        "DeepSeek Harness Computer Use (cua-mcp) does not support WSL. " +
          "Install and run Antigravity and DeepSeek Harness Desktop on native Windows 11 x64 or macOS 14+."
      );
    }
    throw new Error(
      `Unsupported platform "${platform}". DeepSeek Harness Computer Use (cua-mcp) requires native Windows 11 x64 or macOS 14+.`
    );
  }

  if (platform !== "win32" && platform !== "darwin") {
    throw new Error(
      `Unsupported platform "${platform}". DeepSeek Harness Computer Use (cua-mcp) requires native Windows 11 x64 or macOS 14+.`
    );
  }

  // 2. Explicit binary override (DSH_CUA_BIN).
  const explicitBin = env.DSH_CUA_BIN?.trim();
  if (explicitBin) {
    if (!existsSync(explicitBin)) {
      throw new Error(
        `DSH_CUA_BIN points to a missing file: ${explicitBin}. Check the path or unset DSH_CUA_BIN to use auto-detection.`
      );
    }
    if (platform === "win32" && /\.(cmd|bat)$/i.test(explicitBin)) {
      return {
        command: env.ComSpec || env.COMSPEC || "cmd.exe",
        args: ["/d", "/c", explicitBin, "--profile", "cua-mcp"],
        env: {},
        source: "env-bin-cmd"
      };
    }
    return {
      command: explicitBin,
      args: ["--profile", "cua-mcp"],
      env: {},
      source: "env-bin"
    };
  }

  // 3. Explicit desktop directory override (DSH_DESKTOP_DIR).
  const explicitDir = env.DSH_DESKTOP_DIR?.trim();
  if (explicitDir) {
    const spec =
      platform === "win32"
        ? resolveWindowsDesktopDir(explicitDir, existsSync, readFileSync, env)
        : resolveMacosDesktopDir(explicitDir, existsSync);
    if (!spec) {
      throw new Error(
        `DSH_DESKTOP_DIR does not contain a valid DeepSeek Harness desktop installation: ${explicitDir}.`
      );
    }
    return { ...spec, source: `env-desktop-dir:${spec.source}` };
  }

  const checked = [];

  // 4. Windows Desktop App auto-detection.
  if (platform === "win32") {
    const localAppData = env.LOCALAPPDATA || path.win32.join(homeDir, "AppData", "Local");
    const programFiles = env.ProgramFiles || "C:\\Program Files";
    const programFilesX86 = env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const dirs = uniqueNonEmpty([
      path.win32.join(localAppData, "Programs", "DeepSeek Harness"),
      path.win32.join(programFiles, "DeepSeek Harness"),
      path.win32.join(programFilesX86, "DeepSeek Harness")
    ]);

    for (const dir of dirs) {
      checked.push(dir);
      const spec = resolveWindowsDesktopDir(dir, existsSync, readFileSync, env);
      if (spec) return spec;
    }
  }

  // 5. macOS Desktop App auto-detection.
  if (platform === "darwin") {
    const candidates = uniqueNonEmpty([
      "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh",
      path.posix.join(
        homeDir,
        "Applications",
        "DeepSeek Harness.app",
        "Contents",
        "Resources",
        "runtime",
        "cli",
        "bin",
        "dsh"
      ),
      "/usr/local/bin/dsh",
      "/opt/homebrew/bin/dsh"
    ]);

    for (const candidate of candidates) {
      checked.push(candidate);
      if (existsSync(candidate)) {
        return {
          command: candidate,
          args: ["--profile", "cua-mcp"],
          env: {},
          source: "macos-desktop"
        };
      }
    }
  }

  // 6. PATH fallback (`dsh`).
  const pathSpec = resolveFromPath(platform, env, existsSync);
  if (pathSpec) return pathSpec;
  checked.push("PATH (dsh)");

  // 7. Not found.
  throw new Error(
    [
      "Could not locate a DeepSeek Harness installation supporting `cua-mcp`.",
      `Checked: ${checked.join(", ")}`,
      "Install DeepSeek Harness Desktop (>= 0.4.0) or set DSH_DESKTOP_DIR / DSH_CUA_BIN."
    ].join("\n")
  );
}

function main() {
  const userArgs = process.argv.slice(2);
  const resolveOnly = userArgs.includes("--resolve") || userArgs.includes("--dry-run");

  let spec;
  try {
    spec = resolveLaunchSpec();
  } catch (error) {
    process.stderr.write(`[dsh-computer-use] ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }

  if (resolveOnly) {
    process.stdout.write(`${JSON.stringify(spec, null, 2)}\n`);
    process.exit(0);
  }

  // MCP stdio mode: keep stdout strictly reserved for the child MCP server.
  const child = spawn(spec.command, [...spec.args, ...userArgs], {
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, ...spec.env }
  });

  const forwardSignal = (signal) => {
    if (!child.killed) {
      try {
        child.kill(signal);
      } catch {
        // Ignore if child already exited.
      }
    }
  };

  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  child.on("error", (error) => {
    process.stderr.write(
      `[dsh-computer-use] Failed to launch "${spec.command}": ${error instanceof Error ? error.message : String(error)}\n`
    );
    process.exit(1);
  });

  child.on("exit", (code, signal) => {
    process.exit(code ?? (signal ? 1 : 0));
  });
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main();
}
