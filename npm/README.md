# Stob Core

Plan your first outreach campaign in Claude, Codex or OpenClaw. Choose your buyer, follow-up timing and channels, then see a monthly estimate. The public planner runs locally without a Stob account.

## Install

Run one command in Terminal on a private macOS or Linux account. Use Node.js 20 or later with npm and npx. If npm asks for confirmation, check the package name is `@stob/cli`.

| App | Command |
| --- | --- |
| Claude Desktop on Mac | `npx @stob/cli install` |
| Claude Code | `npx @stob/cli install --code` |
| Codex CLI | `npx @stob/cli install --codex` |
| OpenClaw | `npx @stob/cli install --openclaw` |

For Claude Desktop, open it once and fully quit it before installing. Reopen the app after installation. For Claude Code or Codex, start a new session and check `/mcp`. Run the OpenClaw command as the user running your private Gateway, then check `openclaw mcp doctor stob`. Other agents on the same Gateway may have access to its tools.

## Start planning

Open a new conversation in your app and try this prompt.

> Use Stob to plan my outreach. Ask me one question at a time about my offer and ideal buyer. Show me the follow-up schedule and monthly cost.

The installer registers a local MCP server named `stob`. The public planner has a single tool, `plan_campaign`. It sends no brief to Stob and saves no campaign data. Your AI app may process and retain the conversation under its own settings. Keep passwords, contact lists and payment information out of chat.

## Connect a business

The public installer cannot start outreach, buy services, or charge you. When you’re ready, [verify your business email](https://stob.ai/stob-access.html) to get a private key or use your existing key. After installing, run `npx @stob/cli connect` in your terminal. Enter your key only at the hidden prompt. All apps registered by Stob under the same operating system account share the connection. Restart your app and check the business before proceeding.

To register a second app on an already connected account, insert `--connected` immediately after `install` and confirm your business code in the hidden prompt.

See [Stob Core](https://stob.ai/stob-core#install) for the setup guide, prices and terms. The [source and account guide](https://github.com/StobCommunity/stob-cli) covers updates, access, billing and privacy.
