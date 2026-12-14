# Stob.AI for Claude

Set up one business, select email or email plus LinkedIn, and review a personalised quote in Claude. This preview is for invited businesses. Wait for Stob.AI to confirm that your workspace is ready before installing.

**[Download the Claude Desktop extension](https://github.com/StobCommunity/stob-claude/raw/refs/heads/main/Stob-AI.mcpb)** · [Verify the extension](./SHA256SUMS)

## Install with one command

Choose **one** installation method. The terminal options use Node.js 20 or later, npm with npx, and Git. Run the command in your own Terminal. If npm asks you to confirm the download, check that the repository is **StobCommunity/stob-claude** before continuing.

### Claude Desktop on Mac

Open Claude Desktop at least once, then quit it with Command-Q. Run this in Terminal.

```sh
npx github:StobCommunity/stob-claude install
```

Paste your private Stob invitation at the hidden prompt and press Return. The invitation stays invisible while you type. Reopen Claude Desktop.

### Claude Code on Mac or Linux

With the `claude` command available, run this in Terminal.

```sh
npx github:StobCommunity/stob-claude install --code
```

Enter your invitation at the hidden prompt and start a new Claude Code session. Use `/mcp` to check that `stob` is connected.

### Claude Desktop without Terminal

1. Download [Stob-AI.mcpb](https://github.com/StobCommunity/stob-claude/raw/refs/heads/main/Stob-AI.mcpb). Leave the file intact.
2. In Claude Desktop, open **Settings → Desktop app**. Select **Manage** beside **Extensions**. In the older layout, open **Settings → Extensions**.
3. Under **Advanced settings → Extension Developer**, choose **Install Extension…** and select the downloaded file.
4. Enter the invitation in **Private Stob invitation**. Save and enable the extension.

## Start your interview

Open a private conversation and paste this message.

> Use Stob to start my onboarding. Check my progress and ask one question at a time. Ask if I want LinkedIn and whether I need new domains. Show me the monthly price and any one-time costs separately. Stop at the quote.

Come back later and say **“Use Stob to resume my onboarding.”** The same invitation connects you to the same business.

## What to expect

- Email only costs **US$319 per month**. LinkedIn steps are excluded.
- Email plus one LinkedIn sender costs **US$399 per month**.
- If you request new domains, Stob.AI confirms availability and pricing before the quote is ready. Review the one-time costs separately.

The three tools check your progress, save answers you confirm and request a quote. They cannot approve domains, request checkout, make purchases or start outreach. A test quote creates no financial commitment.

## Privacy and support

Enter your invitation only in the extension settings or the hidden installer prompt. Never paste it into Claude chat, a command, a support ticket or a GitHub issue. Request a replacement from Stob.AI if you share it by accident.

The terminal installer stores the invitation in a plaintext file accessible to your operating system account at `~/.stob-claude/invitation`. Software running under the same account may read it. Use a separate operating system account for each business. The desktop installer preserves existing server entries and backs up a pre-existing configuration before changing it. Claude Code registration uses your user scope. Installation does not check your invitation with Stob.

When you use the tools, your details and confirmed answers go to `api.stob.ai` over HTTPS. Claude receives your progress and quote. Keep passwords, billing details, contact lists and third-party API keys out of the interview. If access fails, ask Stob.AI to check your invitation. A managed Claude account may also require administrator approval.

[Claude Desktop extension instructions](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) · [Claude Code MCP instructions](https://code.claude.com/docs/en/mcp)

## Source and checks

The [terminal installer](./bin/stob-claude.cjs) and the extension run the same [local MCP process](./extension/server/index.js). It uses stdio and calls three authenticated API operations. The extension includes only the server and [manifest](./extension/manifest.json). The command downloads this repository from GitHub.

Developers can run the checks using Node.js 22 or later and Python 3.11 or later on macOS or Linux. Customers can skip this step.

```sh
node --test test-extension.cjs
python3 -B test-installer.py
python3 build.py
```
