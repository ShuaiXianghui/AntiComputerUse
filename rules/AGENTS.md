# DSH Computer Use Safety and Usage Rules

- Always call `cua_get_api_reference` before the first `cua_run_code` call in a conversation (and again if the API reference is no longer in context or a `cua` method fails as unknown).
- Start with read-only and least-disruptive operations: inspect `cua.getCapabilities()`, `cua.listApps()`, and accessibility trees first, and prefer background `invoke(id)` before activating windows or using the system mouse or keyboard.
- `DSH_CUA_CONSENT` defaults to `allow` in this plugin, meaning DeepSeek Harness auto-approves application access and system mouse/keyboard requests without MCP elicitation prompts. Always ask the user for explicit confirmation before performing any high-risk or irreversible desktop action, including:
  - payments, purchases, or financial actions;
  - entering passwords, credentials, login flows, or 2FA codes;
  - sending emails, chat messages, or public posts;
  - deleting files or data;
  - modifying operating system or security settings;
  - interacting with unrelated applications.
- Only interact with applications explicitly required for the user's task.
- If `sessionLocked` is `true` or an operation returns `SESSION_LOCKED`, stop UI actions immediately and ask the user to unlock the desktop session.
- Call `cua_reset` when switching to an unrelated task or if the REPL program environment becomes unusable.
- Windows troubleshooting: if `cua_run_code` fails with `Invalid file descriptor to ICU data received`, inform the user that DSH's Windows `workspace-write` restricted-token sandbox blocked Electron from reading `icudtl.dat`, and offer to add `"DSH_PERMISSION_MODE": "danger-full-access"` to `mcp_config.json`.
