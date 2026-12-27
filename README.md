# DSH Computer Use (Antigravity Plugin)

[中文文档](README.zh-CN.md) | English

A portable, cross-platform (**Windows 11 x64** & **macOS 14+**) [Antigravity](https://antigravity.google) plugin that wraps **DeepSeek Harness (`dsh`)**'s built-in `cua-mcp` stdio server to give Antigravity native desktop Computer Use capabilities.

Unlike hardcoded machine configs, this plugin uses `${PLUGIN_ROOT}` and an auto-detection launcher script (`scripts/launch-dsh-cua.mjs`) to locate DeepSeek Harness Desktop automatically — and bypasses older global npm `dsh` binaries on `PATH`.

## Features

- **Zero hardcoded paths**: Auto-detects DeepSeek Harness Desktop on both Windows 11 and macOS (with optional environment overrides).
- **PATH-conflict safe**: Prefers the installed Desktop App (`>= 0.4.0`, running `ELECTRON_RUN_AS_NODE=1` on Windows) over legacy global npm `dsh` versions that lack `cua-mcp`.
- **Zero-Node Windows option**: Includes `scripts/launch-dsh-cua.cmd` for Windows machines without Node.js installed.
- **Built-in safety rules**: Ships `rules/AGENTS.md` (API-first workflow, least-disruptive background actions, explicit confirmation before high-risk actions, lock-screen stop rule).
- **Self-verifying**: Includes `scripts/verify-mcp.mjs` with manifest validation, cross-platform resolution unit tests, and live MCP stdio handshake tests.

## Prerequisites

1. **DeepSeek Harness Desktop (`>= 0.4.0`)** installed on your machine:
   - **Windows**: Native Windows 11 x64 (**WSL is not supported**).
   - **macOS**: macOS 14 (Sonoma) or later.
   - Open the desktop app at least once. On **macOS**, grant **Accessibility** and **Screen Recording** permissions in System Settings when prompted.
2. **Node.js >= 18** on `PATH` for the default cross-platform launcher (`scripts/launch-dsh-cua.mjs`).
   - On Windows without Node.js, switch to the zero-Node launcher below.

## Installation

### Option 1: Install from GitHub (Recommended)

Via the Antigravity CLI:

```bash
agy plugin install https://github.com/ShuaiXianghui/AntiComputerUse
```

Or inside Antigravity chat:

```text
/plugin install https://github.com/ShuaiXianghui/AntiComputerUse
```

### Option 2: Install from a Local Clone

```bash
git clone https://github.com/ShuaiXianghui/AntiComputerUse.git
cd AntiComputerUse
agy plugin install .
```

### Option 3: Project / Team Sharing

Copy this directory into your project at `.agents/plugins/dsh-computer-use/` and commit it to version control. Anyone opening that workspace in Antigravity will automatically get the plugin.

## Zero-Node Windows Configuration

If a target Windows machine does **not** have Node.js installed, edit the installed plugin's `mcp_config.json` to use `scripts/launch-dsh-cua.cmd`:

```json
{
  "mcpServers": {
    "dsh-computer-use": {
      "command": "cmd",
      "args": [
        "/d",
        "/c",
        "${PLUGIN_ROOT}\\scripts\\launch-dsh-cua.cmd"
      ],
      "env": {
        "DSH_CUA_CONSENT": "allow"
      }
    }
  }
}
```

## Configuration & Environment Variables

All variables below are optional and can be set inside `mcp_config.json` under `mcpServers.dsh-computer-use.env` (or in your shell environment):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DSH_CUA_CONSENT` | `allow` | `allow` auto-approves app access and system input inside DSH (relying on Antigravity approvals and `rules/AGENTS.md`). Set to `elicit` to forward consent prompts via MCP form elicitation (requires a client supporting the 2025 form elicitation spec). |
| `DSH_DESKTOP_DIR` | *(auto)* | Override the DeepSeek Harness Desktop installation directory if installed to a custom location (e.g., `D:\Apps\DeepSeek Harness` or `/Applications/DeepSeek Harness.app`). |
| `DSH_CUA_BIN` | *(auto)* | Override the exact path to a `dsh` executable or wrapper script (`.exe`, `.cmd`, `.bat`, or macOS binary). Takes precedence over `DSH_DESKTOP_DIR`. |
| `DSH_CUA_WORKSPACE` | `~/.dsh/cua-mcp/workspace` | Absolute directory where `cua_run_code` programs start and may write under `workspace-write` sandbox mode. |
| `DSH_PERMISSION_MODE` | `workspace-write` | Set to `danger-full-access` only if Windows `workspace-write` blocks Electron from reading `icudtl.dat` (see Troubleshooting). |

## Local Verification

Check which DeepSeek Harness binary the launcher detects:

```bash
node scripts/launch-dsh-cua.mjs --resolve
```

On Windows (zero-Node launcher):

```cmd
scripts\launch-dsh-cua.cmd --resolve
```

Run the full validation suite (manifest checks, 6 cross-platform unit tests, and live MCP stdio handshake tests):

```bash
node scripts/verify-mcp.mjs
```

A successful run confirms `serverInfo` is `dsh_cua` with the 3 tools: `cua_get_api_reference`, `cua_run_code`, and `cua_reset`, and zero bytes written to `stderr`.

## Safety & Managing the Plugin

- Because `DSH_CUA_CONSENT` defaults to `allow`, `rules/AGENTS.md` instructs the agent to ask for explicit confirmation before high-risk or irreversible actions (payments, credentials/logins/2FA, sending messages/emails/posts, deleting files/data, changing OS/security settings, or interacting with unrelated apps).
- To turn the plugin off when you do not need desktop control, open **Plugins → Installed** in the Antigravity sidebar and toggle **DSH Computer Use** off (in earlier layouts: **Customizations**).

## Troubleshooting

- **Older `dsh` on `PATH` (e.g., npm `0.1.0-rc.6`)**: The launcher always checks DeepSeek Harness Desktop paths *before* `PATH`, so legacy global installs are bypassed automatically.
- **Windows `Invalid file descriptor to ICU data received`**: DSH's default `workspace-write` restricted-token sandbox can block Electron from reading `icudtl.dat` on some Windows setups. Add `"DSH_PERMISSION_MODE": "danger-full-access"` to `env` in `mcp_config.json`.
- **`ELICITATION_UNSUPPORTED` when using `DSH_CUA_CONSENT=elicit`**: The connected MCP client does not support MCP 2025 form elicitation. Switch `DSH_CUA_CONSENT` to `allow`.
- **`SESSION_LOCKED`**: Unlock the Windows/macOS desktop session before running UI actions.
- **WSL not supported**: DeepSeek Harness `cua-mcp` cannot control the Windows desktop from inside WSL. Run both Antigravity and DeepSeek Harness natively on Windows 11 x64.

## License

[MIT](LICENSE)
