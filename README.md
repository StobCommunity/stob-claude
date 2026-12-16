# Stob Core CLI for Codex, OpenClaw and Claude

**[Install Stob and plan a campaign](#install-with-one-command)** for free. No account or code needed. Choose an app, describe your offer and ideal buyer, then review a follow-up schedule and monthly estimate.

Already connected? Ask **“Use Stob to resume my onboarding.”** To add your business to a local planner, see [Connect a business](#connect-a-business). For an older terminal installation, [update here](#update-a-terminal-installation).

**Checking your renewal?** Ask **“Use Stob to show my subscription, cancellation deadline and paid-through date.”** See [how to cancel](#check-or-cancel-your-subscription).

**Access expired?** Request a new invitation from Stob for the same business, then [replace your saved invitation](#replace-your-saved-invitation). Your saved answers and subscription stay in place.

Start with the name your customers know you by. Think of one ideal customer, the problem you solve for them and who should handle replies. You can fill in the rest one question at a time.

**Allow two weeks for email warm-up.** Each inbox warms up for 14 full days before email outreach can begin. The earliest you could see email results is week 3 from the start of warm-up. Results are not guaranteed.

## Install with one command

Use Node.js 20 or later with npm and npx. Run the command for your app in Terminal. Your app may require a newer version of Node.js.

Each command uses the [Stob Core 1.6.1 release](https://github.com/StobCommunity/stob-cli/commit/57f39976f7266ac479472e14e00be08719c8dbfd). If npm asks, check that the download address matches the GitHub archive in the command. The `--allow-remote=root` flag allows a direct archive download for this command only. It leaves your npm settings unchanged.

The public installer registers a local planner. It cannot access a Stob account, submit orders, take payments or send messages.

### Claude Desktop on Mac

Open Claude Desktop at least once, then quit it with Command-Q. Run this in Terminal.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz install --public
```

Reopen Claude Desktop.

### Claude Code on Mac or Linux

With the `claude` command available, run this in Terminal.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz install --public --code
```

Start a new Claude Code session. Use `/mcp` to check that `stob` is connected.

### Codex CLI on Mac or Linux

Run this command on the computer where you use Codex.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz install --public --codex
```

Start a new Codex session. Type `/mcp` and look for `stob`.

### OpenClaw

Run this from a private Gateway dedicated to your business, as the Gateway user. Other authorised agents on that Gateway may also use the tools.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz install --public --openclaw
```

Run `openclaw mcp doctor stob` and open a new private conversation. See the [Codex and OpenClaw instructions](./SETUP.md) for supported settings.

### Plan your campaign

Open a new conversation in your app. Paste this message.

> Use Stob to plan my outreach. Ask me one question at a time about my offer and ideal buyer. Show me the follow-up schedule and monthly cost.

Stob’s `plan_campaign` tool calculates the plan on your computer. It does not send the brief to Stob or store it between sessions. Your AI app may process and store the conversation under its own settings. Leave out contact lists, passwords and payment information.

## Connect a business

New customer? [Verify your email and create a business account](https://stob.ai/stob-access.html). Enter the email code on the Stob website and save your private business key in a password manager. You’ll see the key once. If you already have a key, use it below.

If you installed the public planner, run this once in your own terminal to connect all Stob apps on that operating system account.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz connect
```

Paste your private business key only at **Stob invitation (hidden)** and press Return. Keep it out of commands and chat. Restart your app, confirm the business and [start onboarding](#start-onboarding). Connecting does not upload your local draft or authorize spending.

For a new installation with a business code, or to add an app to an already connected account, use your app’s install command above without `--public`. Your account stays protected. You can also [download the Claude Desktop extension](https://github.com/StobCommunity/stob-cli/raw/refs/heads/main/Stob-AI.mcpb) and [verify the extension](./SHA256SUMS).

### Claude Desktop without Terminal

The separate desktop extension requires your existing business code. For free planning, use the [public terminal installer](#install-with-one-command).

1. Download [Stob-AI.mcpb](https://github.com/StobCommunity/stob-cli/raw/refs/heads/main/Stob-AI.mcpb). Leave the file intact.
2. In Claude Desktop, open **Settings → Desktop app**. Select **Manage** beside **Extensions**. In the older layout, open **Settings → Extensions**.
3. Under **Advanced settings → Extension Developer**, choose **Install Extension…** and select the downloaded file.
4. Enter the invitation in **Private Stob invitation**. Save and enable the extension.
5. Open a private Claude chat and paste the message below. You can also find it in the extension description.

## Update a terminal installation

If you used a terminal command to install Stob **1.1.2, 1.2.0, 1.3.0, 1.5.0 or 1.6.0**, finish any open Stob requests. On the same computer, under the same account, run this once for all your connected apps.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz update
```

The updater keeps your saved invitation in place and leaves your app settings alone. It never asks you to paste your invitation. Restart your app or open a new agent session, then ask **“Use Stob to resume my onboarding.”**

The updater accepts unmodified terminal installations of 1.1.2, 1.2.0, both releases of 1.3.0, 1.5.0 and 1.6.0. It leaves an existing 1.6.1 installation alone. If you used the Claude Desktop extension file, download the latest extension instead. If the update stops, see [update troubleshooting](./SETUP.md#update-troubleshooting).

## Replace your saved invitation

If you lose an invitation or share it accidentally, ask Stob to revoke it immediately. Once Stob issues a replacement for your business, update each computer or Gateway where you use Stob. Replacing an invitation leaves your account, saved answers and billing unchanged.

**Terminal installations of 1.1.2, 1.2.0, 1.3.0, 1.5.0, 1.6.0 or 1.6.1** share one invitation across the connected apps on the same operating system account. Finish any active requests. From that account, run this once in a private terminal.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz renew
```

1. Check that the replacement belongs to the same business. Type `REPLACE` and press Return to confirm, or press Return alone to cancel.
2. At **Stob invitation (hidden)** paste the new invitation and press Return. Both prompts hide your typing. This command saves the replacement locally. Only Stob can issue a new invitation.
3. Restart each connected app and ask **“Use Stob to check my status.”** Stob checks access on first use. Confirm the business before entering any details.

**Claude Desktop extension installations** store access separately. In the Stob extension settings, update **Private Stob invitation**, save and restart Claude. If that field is unavailable, [reinstall the extension](#claude-desktop-without-terminal) with the replacement invitation.

## Start onboarding

Copy this message into a private chat with your agent. Keep your invitation out of chat.

> Use Stob to onboard my business. Ask me one question at a time, configure my outreach strategy and show me my subscription price before requesting payment.

The installer also prints this message. If your app lists MCP prompts, select `start_onboarding` to get it there.

**Need to pause?** Ask Stob to save your confirmed answers. Come back with the same invitation and say **“Use Stob to resume my onboarding.”** Stob checks what’s saved so you can continue with the next unanswered question. There’s no need to reinstall.

## Review your plan and price

1. **Choose who to reach.** Describe the companies and roles you want, who to exclude and what should trigger an introduction. For example, a venue announcing a conference might be a reason to contact its events director.
2. **Choose your messages.** Choose your own proven wording or a draft from the Stob message bank. Keep approved subject lines, calls to action and signatures intact. You can change the recommended three-day gap between follow-ups.
3. **Check your strategy.** Review which offer to lead with, who sends the message, when to follow up and who receives replies. Correct any details before asking for your quote.
4. **Review your quote.** Check the first payment and the monthly renewal separately. If you request new domains, Stob.AI checks availability and pricing before your quote is ready.

| Plan | Monthly price |
| --- | ---: |
| Email only, with LinkedIn steps turned off | US$319 |
| Email and one LinkedIn sender | US$399 |

New domains add a one-time cost to your first payment only if you approve their names and prices.

## Connect your CRM

You can review your price without connecting a CRM. If you chose to keep opportunities in Stob, skip this section.

1. After reviewing your strategy, confirm the business you’re onboarding. Where available, ask **“Use Stob to give me a private link to connect my CRM.”**
2. Open the short-lived **Connect my CRM** link in your private browser. It starts at **https://api.stob.ai/connect/start**. Check the business, account and permissions before granting access. If you see the wrong account, close the page. Keep links, passwords and codes out of chat.
3. Return to your conversation and ask **“Use Stob to check my CRM connection and tell me whether sync is enabled.”** You can request a new link if yours expires.

Creating a link grants no access. You decide whether to consent in your browser. Sync starts only after verified payment and separate approval. If the connection is unavailable, you can continue onboarding and ask Stob for help later.

## Optional billing

Checkout is available only for enabled businesses. **TEST** makes no real charge. **Completing LIVE checkout starts a monthly subscription that renews automatically.** Billing can start before inboxes are ready. Each inbox warms up for 14 full days before email outreach can begin. The earliest you could see email results is week 3 from the start of warm-up. Results are not guaranteed. Check your business name, plan, first payment, renewal price and terms before continuing.

1. If you requested domains, ask **“Use Stob to review my domain prices for approval.”** Confirm the exact names and one-time costs in the form. This records your approval only.
2. When you're ready, ask **“Use Stob to review this quote and request a private checkout link.”** Confirm the initial and recurring amounts. For new business terms, explicitly accept the five-day notice period too. A link request makes no charge.
3. Open only the link returned in your private Stob conversation or terminal. Check that the address uses HTTPS and the website address matches the domain in the original link exactly. Read the terms on the payment page and accept only if authorised to act for the business. If the address, amounts or terms differ, stop and contact Stob. Enter card details only on the checkout page.
4. Ask **“Use Stob to check my payment status.”** If Stob cannot verify payment, contact Stob before trying again.

If your app cannot show a confirmation form and you used the terminal installer, follow the [private terminal billing instructions](./SETUP.md#optional-billing). For extension-only installations without forms, contact Stob. Run billing commands yourself. These tools cannot submit card details, buy domains or launch campaigns.

## Check or cancel your subscription

In a private conversation ask **“Use Stob to check my subscription.”** This only reads your status. Review the exact UTC date and time of the next renewal, the monthly price and how long your payment covers. If the feature is unavailable or access has expired, contact Stob billing support promptly to cancel or withdraw permission for future automatic charges. You can contact support without updating your installation.

**For new business subscriptions with the five-day terms**, cancel at least five days (120 hours) before renewal to keep access through the current paid period without another payment. Set a reminder ahead of the deadline. Existing agreements retain their original terms. Installing an update never changes your agreement.

When you’re ready, ask **“Use Stob to review cancellation.”** In apps with interactive forms you can complete cancellation within that conversation. Type your choice only in the private form. Check the exact dates and amounts. Decline or leave the form without submitting to keep billing unchanged.

| Your choice | What happens |
| --- | --- |
| `END` when shown | Cancel at the end of the current paid period with no further automatic payment. |
| `WITHDRAW` | Withdraw permission for future automatic charges immediately, even after the deadline. Access continues through the paid period. Stob reviews any remaining agreement separately. |
| `FINAL` after the deadline | Review one final monthly renewal at the displayed price, US$319 or US$399. The second form asks you to type the payment confirmation matching that exact amount. Decline to leave the subscription unchanged. If paid, access continues for that final month. There is no later renewal. |

Cancellation carries no extra fee. A cancellation request makes no immediate charge. You can withdraw permission for a previously approved final renewal before it is collected. Open the cancellation review again and confirm withdrawal.

Check the returned status and end date. **Pending** means Stob is still checking the request. If the result is unclear, check your subscription or contact Stob before trying again. Closing the app, removing Stob or letting an invitation expire does not cancel a subscription.

If your app cannot show the form, follow the [private terminal instructions](./SETUP.md#check-or-cancel-in-terminal) or contact Stob billing support.

## Privacy and support

Enter your invitation only in the extension settings or the hidden installer prompt. Never paste it into chat, a command, a support ticket or a GitHub issue. Request a replacement from Stob.AI if you share it by accident.

For connected accounts, the terminal installer stores the invitation in a plaintext file accessible to your operating system account at `~/.stob-cli/invitation` (upgrades keep the original location). Software running under the same account may read it. Use a separate operating system account for each business. The desktop installer preserves existing server entries and backs up a pre-existing configuration before changing it. Claude Code registration uses your user scope. Installation does not check your invitation with Stob.

When you use connected account tools, your details and confirmed answers go to `api.stob.ai` over HTTPS. Your agent receives your progress and quote. Private sign-in and checkout links requested through your agent appear in that conversation. Keep them out of shared messages and support tickets. Keep passwords, contact lists, card details and API keys out of the interview. If access fails, ask Stob.AI to check your invitation. Managed accounts may require administrator approval.

[Claude Desktop extension instructions](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) · [Claude Code MCP instructions](https://code.claude.com/docs/en/mcp)

## Source and checks

The [terminal installer](./bin/stob-cli.cjs) and the extension run the same [local MCP process](./extension/server/index.js). It uses stdio and supports nine authenticated API operations where enabled. The extension includes only the server and [manifest](./extension/manifest.json). The command downloads this repository from GitHub.

Developers can run the checks using Node.js 22 or later and Python 3.11 or later on macOS or Linux. Customers can skip this step.

```sh
node --test test-extension.cjs test/public-install.test.cjs
python3 -B test-installer.py
python3 -B test-update.py
python3 build.py
```

The renewal and update tests read the original 1.1.2, 1.2.0, both 1.3.0 releases, 1.5.0 and 1.6.0 from local Git history. Use a full clone for those tests.
