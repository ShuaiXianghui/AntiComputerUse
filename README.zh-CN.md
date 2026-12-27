# DSH Computer Use（Antigravity 插件）

[English](README.md) | 中文文档

一个开箱即用、跨平台（**Windows 11 x64** 与 **macOS 14+**）的 [Antigravity](https://antigravity.google) 插件仓库，通过封装 **DeepSeek Harness（`dsh`）** 内置的 `cua-mcp` Stdio MCP Server，为 Antigravity 提供原生桌面操控（Computer Use）能力。

与写死本机绝对路径的配置不同，本插件使用 `${PLUGIN_ROOT}` 与自动探测启动脚本（`scripts/launch-dsh-cua.mjs`），可在不同电脑、不同用户名和不同系统上自动定位 DeepSeek Harness 桌面端，并绕过 `PATH` 中较旧的 npm 全局 `dsh`。

## 特性

- **零写死路径**：自动探测 Windows 11 和 macOS 下的 DeepSeek Harness 桌面端安装路径，并支持环境变量覆盖。
- **避免 `PATH` 版本冲突**：优先使用桌面端（`>= 0.4.0`，Windows 下自动以 `ELECTRON_RUN_AS_NODE=1` 启动内置 `cli.js`），避开不包含 `cua-mcp` 的旧版 npm 全局 `dsh`。
- **Windows 零 Node.js 备选方案**：附带纯批处理启动脚本 `scripts/launch-dsh-cua.cmd`，未安装 Node.js 的 Windows 电脑也可直接使用。
- **内置安全规则**：附带 `rules/AGENTS.md`（调用前先读 API 参考、优先只读/后台操作、高危操作前先向用户确认、锁屏即停止）。
- **自带验证套件**：`scripts/verify-mcp.mjs` 一键校验清单结构、6 项跨平台路径探测单元测试以及真实 MCP Stdio 握手。

## 前置要求

1. **DeepSeek Harness 桌面端（`>= 0.4.0`）**：
   - **Windows**：原生 Windows 11 x64（**不支持 WSL**）。
   - **macOS**：macOS 14（Sonoma）及以上。
   - 至少打开一次桌面端。**macOS** 首次使用需在系统设置中授予**辅助功能（Accessibility）**和**屏幕录制（Screen Recording）**权限。
2. **Node.js >= 18**（默认跨平台启动器 `scripts/launch-dsh-cua.mjs` 所需）。
   - 如果目标 Windows 电脑没有安装 Node.js，可改用下方的零 Node.js 配置。

## 安装方式

### 方式一：通过 GitHub 安装（推荐）

使用 Antigravity CLI：

```bash
agy plugin install https://github.com/ShuaiXianghui/AntiComputerUse
```

或在 Antigravity 对话框中直接输入：

```text
/plugin install https://github.com/ShuaiXianghui/AntiComputerUse
```

### 方式二：从本地克隆安装

```bash
git clone https://github.com/ShuaiXianghui/AntiComputerUse.git
cd AntiComputerUse
agy plugin install .
```

### 方式三：团队 / 项目内共享

将本仓库内容放到目标项目的 `.agents/plugins/dsh-computer-use/` 目录并提交到 Git，其他成员拉取仓库并在 Antigravity 中打开即可自动生效。

## Windows 零 Node.js 配置

如果某台 Windows 电脑没有安装 Node.js，只需把已安装插件里的 `mcp_config.json` 改为调用 `scripts/launch-dsh-cua.cmd`：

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

## 配置与环境变量

以下变量均为可选，可写在 `mcp_config.json` 的 `mcpServers.dsh-computer-use.env` 中（或设为系统环境变量）：

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `DSH_CUA_CONSENT` | `allow` | `allow` 表示 DSH 内部自动放行应用访问与系统键鼠请求（依赖 Antigravity 审批和 `rules/AGENTS.md` 把关）。设为 `elicit` 会将授权请求通过 MCP 表单交互转发给客户端（需客户端支持 2025 版 form elicitation）。 |
| `DSH_DESKTOP_DIR` | *（自动探测）* | 自定义 DeepSeek Harness 桌面端安装目录（如 `D:\Apps\DeepSeek Harness` 或 `/Applications/DeepSeek Harness.app`）。 |
| `DSH_CUA_BIN` | *（自动探测）* | 直接指定 `dsh` 可执行程序或包装脚本路径（`.exe`、`.cmd`、`.bat` 或 macOS 二进制）。优先级高于 `DSH_DESKTOP_DIR`。 |
| `DSH_CUA_WORKSPACE` | `~/.dsh/cua-mcp/workspace` | `cua_run_code` 程序启动及 `workspace-write` 模式下允许写入的绝对目录。 |
| `DSH_PERMISSION_MODE` | `workspace-write` | 仅在 Windows 下 `workspace-write` 沙箱阻止 Electron 读取 `icudtl.dat` 时设为 `danger-full-access`（见下方排查）。 |

## 本地自测与验证

查看启动器自动探测到的 DeepSeek Harness 路径：

```bash
node scripts/launch-dsh-cua.mjs --resolve
```

Windows 零 Node.js 启动器路径探测：

```cmd
scripts\launch-dsh-cua.cmd --resolve
```

运行完整验证套件（校验清单文件、6 项跨平台单元测试以及真实 MCP Stdio 握手测试）：

```bash
node scripts/verify-mcp.mjs
```

通过后会输出 `dsh_cua` 服务版本、3 个工具（`cua_get_api_reference`、`cua_run_code`、`cua_reset`）且 `stderr` 为 `0B`。

## 安全说明与插件开关

- 插件默认 `DSH_CUA_CONSENT=allow`，因此 [rules/AGENTS.md](rules/AGENTS.md) 明确要求：涉及支付/购买、密码/登录/2FA、发送邮件/聊天/发帖、删除文件/数据、修改系统或安全设置以及操作无关应用前，必须先征得用户明确确认。
- 平时不需要桌面操控时，可在 Antigravity 左侧边栏 **Plugins → Installed**（部分旧版叫 **Customizations**）中找到 **DSH Computer Use** 一键关闭。

## 常见问题排查

- **系统 `PATH` 里装了旧版 npm `dsh`（如 `0.1.0-rc.6`）**：启动脚本始终优先探测 DeepSeek Harness 桌面端目录，不会误用 `PATH` 里的旧版本。
- **Windows 报错 `Invalid file descriptor to ICU data received`**：说明 DSH 默认的 `workspace-write` 受限令牌沙箱阻止了 Electron 读取 `icudtl.dat`。在 `mcp_config.json` 的 `env` 中增加 `"DSH_PERMISSION_MODE": "danger-full-access"` 即可解决。
- **`DSH_CUA_CONSENT=elicit` 报 `ELICITATION_UNSUPPORTED`**：当前 MCP 客户端未实现 2025 版表单交互授权，可将 `DSH_CUA_CONSENT` 改回 `allow`。
- **提示 `SESSION_LOCKED`**：先解锁 Windows / macOS 桌面会话再继续操作。
- **不支持 WSL**：`cua-mcp` 无法在 WSL 内操控 Windows 桌面，请在原生 Windows 11 x64 中运行 Antigravity 与 DeepSeek Harness。

## 许可证

[MIT](LICENSE)
