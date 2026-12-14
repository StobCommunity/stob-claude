# Stob.AI for Claude, Codex and OpenClaw

Set up one business, choose your outreach channels and review a personalised quote. Billing is optional and depends on your workspace. Wait for Stob.AI to confirm your invitation before installing.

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

### Codex CLI on Mac or Linux

Run this command on the computer where you use Codex.

```sh
npx github:StobCommunity/stob-claude install --codex
```

### OpenClaw

Run this from a private Gateway dedicated to your business, as the Gateway user. Other authorised agents on that Gateway may also use the tools.

```sh
npx github:StobCommunity/stob-claude install --openclaw
```

See the [Codex and OpenClaw instructions](./SETUP.md) to check the connection and supported settings.

### Claude Desktop without Terminal

1. Download [Stob-AI.mcpb](https://github.com/StobCommunity/stob-claude/raw/refs/heads/main/Stob-AI.mcpb). Leave the file intact.
2. In Claude Desktop, open **Settings → Desktop app**. Select **Manage** beside **Extensions**. In the older layout, open **Settings → Extensions**.
3. Under **Advanced settings → Extension Developer**, choose **Install Extension…** and select the downloaded file.
4. Enter the invitation in **Private Stob invitation**. Save and enable the extension.
5. Open a private Claude chat and paste the message below. You can also find it in the extension description.

## Start onboarding

After a successful installation, Terminal shows the message below. Copy it into a new private chat with your agent. Keep your invitation out of chat.

> Use Stob to onboard my business. Ask me one question at a time, configure my outreach strategy and show me my subscription price before requesting payment.

If your app lists MCP prompts, you can select `start_onboarding` to get the same message.

Come back later and say **“Use Stob to resume my onboarding.”** The same invitation connects you to the same business.

## What to expect

- Email only costs **US$319 per month**. LinkedIn steps are excluded.
- Email plus one LinkedIn sender costs **US$399 per month**.
- If you request new domains, Stob.AI confirms availability and pricing before the quote is ready. Review the one-time costs separately.

## Optional billing

You can stop at the quote. **TEST** means no real payment. If you see **LIVE**, completing checkout on Stripe starts a real monthly subscription. Check your business name, plan, first payment, recurring total and terms before continuing.

1. If you requested domains, ask **“Use Stob to review my domain prices for approval.”** Confirm the exact names and one-time costs in the form. This records your approval only.
2. When you're ready, ask **“Use Stob to review this quote and request a private Stripe Checkout link.”** Confirm the quote in a separate form. A link alone makes no charge.
3. Open the private link and check that the address starts with `https://checkout.stripe.com/`. Review the amount and complete payment there. Ask **“Use Stob to check my payment status.”** Wait for verification before proceeding. Contact Stob if your payment is uncertain.

If your host cannot show a confirmation form and you used the terminal installer, follow the [private terminal billing instructions](./SETUP.md#optional-billing). For extension-only installations without forms, contact Stob. Your agent should never run a billing command for you. None of these five tools can submit card details, buy domains or launch campaigns.

## Privacy and support

Enter your invitation only in the extension settings or the hidden installer prompt. Never paste it into Claude chat, a command, a support ticket or a GitHub issue. Request a replacement from Stob.AI if you share it by accident.

The terminal installer stores the invitation in a plaintext file accessible to your operating system account at `~/.stob-claude/invitation`. Software running under the same account may read it. Use a separate operating system account for each business. The desktop installer preserves existing server entries and backs up a pre-existing configuration before changing it. Claude Code registration uses your user scope. Installation does not check your invitation with Stob.

When you use the tools, your details and confirmed answers go to `api.stob.ai` over HTTPS. Your agent receives your progress and quote. A checkout link requested through your agent appears in that conversation. Use a private conversation and keep links out of shared messages and support tickets. Enter card details only on Stripe. Keep passwords, contact lists and third-party API keys out of the interview. If access fails, ask Stob.AI to check your invitation. Managed accounts may require administrator approval.

[Claude Desktop extension instructions](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) · [Claude Code MCP instructions](https://code.claude.com/docs/en/mcp)

## Source and checks

The [terminal installer](./bin/stob-claude.cjs) and the extension run the same [local MCP process](./extension/server/index.js). It uses stdio and calls five authenticated API operations. The extension includes only the server and [manifest](./extension/manifest.json). The command downloads this repository from GitHub.

Developers can run the checks using Node.js 22 or later and Python 3.11 or later on macOS or Linux. Customers can skip this step.

```sh
node --test test-extension.cjs
python3 -B test-installer.py
python3 build.py
```
