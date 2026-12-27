import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { resolveLaunchSpec } from "./launch-dsh-cua.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const ALLOWED_PLUGIN_KEYS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
  "repository",
  "disabled"
]);

function checkManifestsAndRules() {
  const pluginJson = JSON.parse(fs.readFileSync(path.join(repoRoot, "plugin.json"), "utf8"));
  for (const key of Object.keys(pluginJson)) {
    assert.ok(ALLOWED_PLUGIN_KEYS.has(key), `Unexpected top-level key in plugin.json: ${key}`);
  }
  assert.equal(pluginJson.name, "dsh-computer-use");

  const mcpJson = JSON.parse(fs.readFileSync(path.join(repoRoot, "mcp_config.json"), "utf8"));
  const server = mcpJson.mcpServers?.["dsh-computer-use"];
  assert.ok(server, "Missing mcpServers.dsh-computer-use in mcp_config.json");
  assert.ok(
    server.args?.some((arg) => arg.includes("${PLUGIN_ROOT}")),
    "mcp_config.json args should reference ${PLUGIN_ROOT} for portability"
  );

  const agentsMd = fs.readFileSync(path.join(repoRoot, "rules", "AGENTS.md"), "utf8");
  assert.ok(!agentsMd.startsWith("---"), "rules/AGENTS.md must not start with YAML frontmatter");

  console.log("[PASS] Manifests, mcp_config.json, and rules/AGENTS.md validated");
}

function makeFakeExists(paths) {
  const normalized = new Set(paths.map((p) => p.toLowerCase()));
  return (p) => normalized.has(String(p).toLowerCase());
}

function runUnitTests() {
  // 1. Windows %LOCALAPPDATA%\Programs\DeepSeek Harness auto-detection.
  {
    const base = "C:\\Users\\Alice\\AppData\\Local\\Programs\\DeepSeek Harness";
    const exe = `${base}\\DeepSeek Harness.exe`;
    const asar = `${base}\\resources\\app.asar`;
    const dshCmd = `${base}\\resources\\runtime\\cli\\bin\\dsh.cmd`;
    const spec = resolveLaunchSpec({
      platform: "win32",
      homeDir: "C:\\Users\\Alice",
      env: { LOCALAPPDATA: "C:\\Users\\Alice\\AppData\\Local" },
      existsSync: makeFakeExists([exe, asar, dshCmd]),
      readFileSync: () =>
        '"%~dp0..\\..\\..\\..\\DeepSeek Harness.exe" --expose-internals "%~dp0..\\..\\..\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js" %*'
    });
    assert.equal(spec.command, exe);
    assert.equal(spec.env.ELECTRON_RUN_AS_NODE, "1");
    assert.equal(spec.source, "windows-desktop-electron");
    assert.deepEqual(spec.args.slice(-2), ["--profile", "cua-mcp"]);
  }

  // 2. Windows custom DSH_DESKTOP_DIR override (valid + invalid).
  {
    const customDir = "D:\\Apps\\DSH";
    const exe = `${customDir}\\DeepSeek Harness.exe`;
    const asar = `${customDir}\\resources\\app.asar`;
    const spec = resolveLaunchSpec({
      platform: "win32",
      homeDir: "C:\\Users\\Alice",
      env: { DSH_DESKTOP_DIR: customDir },
      existsSync: makeFakeExists([exe, asar]),
      readFileSync: () => ""
    });
    assert.equal(spec.command, exe);
    assert.equal(spec.env.ELECTRON_RUN_AS_NODE, "1");
    assert.ok(spec.source.startsWith("env-desktop-dir:"));

    assert.throws(
      () =>
        resolveLaunchSpec({
          platform: "win32",
          homeDir: "C:\\Users\\Alice",
          env: { DSH_DESKTOP_DIR: "D:\\Apps\\Missing" },
          existsSync: () => false,
          readFileSync: () => ""
        }),
      /DSH_DESKTOP_DIR/
    );
  }

  // 3. Windows explicit DSH_CUA_BIN override (.exe and .cmd).
  {
    const exeBin = "D:\\Tools\\dsh.exe";
    const specExe = resolveLaunchSpec({
      platform: "win32",
      homeDir: "C:\\Users\\Alice",
      env: { DSH_CUA_BIN: exeBin },
      existsSync: makeFakeExists([exeBin]),
      readFileSync: () => ""
    });
    assert.equal(specExe.command, exeBin);
    assert.equal(specExe.source, "env-bin");

    const cmdBin = "D:\\Tools\\dsh.cmd";
    const specCmd = resolveLaunchSpec({
      platform: "win32",
      homeDir: "C:\\Users\\Alice",
      env: { DSH_CUA_BIN: cmdBin, ComSpec: "C:\\Windows\\System32\\cmd.exe" },
      existsSync: makeFakeExists([cmdBin]),
      readFileSync: () => ""
    });
    assert.equal(specCmd.command, "C:\\Windows\\System32\\cmd.exe");
    assert.equal(specCmd.source, "env-bin-cmd");
    assert.deepEqual(specCmd.args, ["/d", "/c", cmdBin, "--profile", "cua-mcp"]);
  }

  // 4. macOS Desktop App auto-detection.
  {
    const macBin = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh";
    const spec = resolveLaunchSpec({
      platform: "darwin",
      homeDir: "/Users/alice",
      env: {},
      existsSync: makeFakeExists([macBin]),
      readFileSync: () => ""
    });
    assert.equal(spec.command, macBin);
    assert.equal(spec.source, "macos-desktop");
    assert.deepEqual(spec.args, ["--profile", "cua-mcp"]);
  }

  // 5. WSL guard.
  {
    assert.throws(
      () =>
        resolveLaunchSpec({
          platform: "linux",
          homeDir: "/home/alice",
          env: { WSL_DISTRO_NAME: "Ubuntu" },
          existsSync: () => false,
          readFileSync: () => ""
        }),
      /WSL/i
    );
  }

  // 6. Missing installation error.
  {
    assert.throws(
      () =>
        resolveLaunchSpec({
          platform: "win32",
          homeDir: "C:\\Users\\Alice",
          env: {},
          existsSync: () => false,
          readFileSync: () => ""
        }),
      /DSH_DESKTOP_DIR/
    );
  }

  console.log("[PASS] All 6 cross-platform resolveLaunchSpec unit tests passed");
}

async function runMcpHandshake(label, command, args, dshHome) {
  fs.mkdirSync(dshHome, { recursive: true });
  const child = spawn(command, args, {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    env: {
      ...process.env,
      DSH_CUA_CONSENT: "allow",
      DSH_HOME: dshHome
    }
  });

  let stderrBuf = "";
  child.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString();
  });

  const rl = readline.createInterface({ input: child.stdout });
  const pendingLines = [];
  let waitResolve = null;

  rl.on("line", (line) => {
    if (waitResolve) {
      const resolve = waitResolve;
      waitResolve = null;
      resolve(line);
    } else {
      pendingLines.push(line);
    }
  });

  const nextLine = (timeoutMs) =>
    new Promise((resolve, reject) => {
      if (pendingLines.length > 0) {
        resolve(pendingLines.shift());
        return;
      }
      const timer = setTimeout(() => {
        waitResolve = null;
        reject(new Error(`${label}: timed out after ${timeoutMs}ms waiting for stdout line (stderr=${stderrBuf})`));
      }, timeoutMs);
      waitResolve = (line) => {
        clearTimeout(timer);
        resolve(line);
      };
    });

  try {
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "verify-mcp", version: "0.1.0" }
        }
      }) + "\n"
    );
    const initLine = await nextLine(15000);
    const initResp = JSON.parse(initLine);
    assert.equal(initResp.result?.serverInfo?.name, "dsh_cua", `${label}: unexpected serverInfo.name`);

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized"
      }) + "\n"
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {}
      }) + "\n"
    );
    const toolsLine = await nextLine(10000);
    const toolsResp = JSON.parse(toolsLine);
    const names = (toolsResp.result?.tools || []).map((t) => t.name).sort();
    assert.deepEqual(
      names,
      ["cua_get_api_reference", "cua_reset", "cua_run_code"],
      `${label}: unexpected tools list ${JSON.stringify(names)}`
    );

    assert.equal(stderrBuf.trim().length, 0, `${label}: expected empty stderr, got: ${stderrBuf}`);
    console.log(
      `[PASS] ${label}: serverInfo=${initResp.result.serverInfo.name}@${initResp.result.serverInfo.version}, tools=${names.join(", ")}, stderr=0B`
    );
  } finally {
    rl.close();
    const exited = new Promise((resolve) => {
      if (child.exitCode !== null) {
        resolve();
        return;
      }
      child.once("exit", resolve);
    });
    try {
      child.stdin.end();
    } catch {
      // Ignore if stdin already closed.
    }
    await Promise.race([
      exited,
      new Promise((resolve) => setTimeout(resolve, 3000))
    ]);
    if (child.exitCode === null) {
      child.kill();
    }
  }
}

async function main() {
  checkManifestsAndRules();
  runUnitTests();

  const tempRoot = process.env.VERIFY_DSH_HOME || path.join(os.tmpdir(), `dsh-cua-verify-${Date.now()}`);
  const mjsLauncher = path.join(repoRoot, "scripts", "launch-dsh-cua.mjs");
  await runMcpHandshake(
    "launch-dsh-cua.mjs",
    process.execPath,
    [mjsLauncher],
    path.join(tempRoot, "mjs")
  );

  if (process.platform === "win32") {
    const cmdLauncher = path.join(repoRoot, "scripts", "launch-dsh-cua.cmd");
    const comSpec = process.env.ComSpec || process.env.COMSPEC || "cmd.exe";
    await runMcpHandshake(
      "launch-dsh-cua.cmd",
      comSpec,
      ["/d", "/c", cmdLauncher],
      path.join(tempRoot, "cmd")
    );
  }

  console.log("[DONE] All verification checks passed.");
}

main().catch((error) => {
  console.error(`[FAIL] ${error instanceof Error ? error.stack || error.message : String(error)}`);
  process.exit(1);
});
