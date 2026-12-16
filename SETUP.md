# Stob Core CLI for Codex and OpenClaw

**Already connected?** Open a private chat and say **“Use Stob to resume my onboarding.”** Stob checks your saved answers and continues with the next question. If access has expired, [replace your saved invitation](./README.md#replace-your-saved-invitation).

**First time?** Choose the command below to plan outreach for free without an account. Use Terminal on macOS or Linux with Node.js 20 or later with npm and npx. Check that your agent supports your version of Node.js.

If npm asks, check that the download address matches the GitHub archive in the command. The `--allow-remote=root` flag allows a direct archive download for this command only. For live account setup and adding apps to existing connected accounts, see [Connect a business](./README.md#connect-a-business).

## Codex CLI

Run this from a private terminal on the computer where you use the `codex` command.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz install --public --codex
```

Start a new Codex session and type `/mcp`. Look for `stob`. To check the registration from Terminal, run `codex mcp get stob`. This uses your local Codex user configuration. A cloud session on another machine needs its own connection.

## OpenClaw

Run this **on the Gateway machine, as the user that runs OpenClaw**, in the environment for the intended Gateway. Use a private Gateway dedicated to this business. Other eligible agents and sessions on the same Gateway can access configured tools.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz install --public --openclaw
```

Run `openclaw mcp doctor stob` to check the configuration. Start a new private conversation. The installer leaves the Gateway running and skips the startup probe. It requests per-call prompts for OpenClaw's Codex runtime. Other runtimes apply their own tool policies.

Use a version with `openclaw mcp status --json` and support for `--no-probe` and `--approval prompt` in `openclaw mcp add`. If tools are missing, check that your agent can use configured MCP servers. A minimal tool profile or an administrator's tool policy can hide them.

## First conversation

Open a new conversation in Codex or OpenClaw and try this prompt.

> Use Stob to plan my outreach. Ask me one question at a time about my offer and ideal buyer. Show me the follow-up schedule and monthly cost.

The public planner works locally. Your AI app handles the conversation according to its settings. Stob receives no draft, and the planner cannot place orders or start outreach.

## Connected onboarding

New customers can [verify their email](https://stob.ai/stob-access.html) and get a private business key. Use that key or your existing one to [connect your business](./README.md#connect-a-business). Restart the app and open a private chat.

> Use Stob to onboard my business. Ask me one question at a time, configure my outreach strategy and show me my subscription price before requesting payment.

Stob checks your invitation on first use. Start with your business name. Have one example of an ideal customer in mind. You’ll discuss what you sell, who should receive messages, who to exclude and who handles replies. Leave contact lists and passwords out of chat.

Choose your own proven wording or a draft from the Stob message bank. Keep approved subject lines, calls to action and signatures intact. You can change the recommended three-day gap between follow-ups.

**Email timing.** Each inbox warms up for 14 full days before email outreach can begin. The earliest you could see email results is week 3 from the start of warm-up. Results are not guaranteed.

Review the plan before requesting a quote. Check the channel choice, sender, timing and follow-up. Email only costs US$319 per month. Email with one LinkedIn sender costs US$399 per month. If you request new domains, wait for Stob to confirm availability and one-time prices. You can stop at the quote. Setup never sends messages or places orders.

## Optional CRM connection

If you selected your CRM, confirm the intended business after strategy review. Where available, ask **“Use Stob to give me a private link to connect my CRM.”** Open the link yourself, verify the correct account and review the permissions. Access starts only with your consent. Keep the link private and enter sign-in details only on the appropriate website.

Ask **“Use Stob to check my CRM connection and tell me whether sync is enabled.”** Verified payment and separate approval are required for sync. If the link expired, request another. You can also [continue without connecting](./README.md#connect-your-crm).

## Optional billing

If checkout is enabled and your agent cannot display confirmation forms, run the commands below yourself in a private terminal. Check the business name, plan, first payment and renewal terms. **TEST** makes no real charge. **Completing LIVE checkout starts a monthly subscription that renews automatically.** Billing can start before inboxes are ready. Each inbox warms up for 14 full days before email outreach can begin. The earliest you could see email results is week 3 from the start of warm-up. Results are not guaranteed.

If you upgraded an earlier install, use the existing launcher path for billing. Run `npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz --help` on that account to see the local paths. The commands below show a new installation.

If you requested new domains, review each name and one-time price. Approving them records your decision without placing an order. Skip this command if you only use existing domains.

```sh
node ~/.stob-cli/bin/stob-cli.cjs billing approve-domains
```

To review the subscription and request a private checkout link, run this separately. Requesting a link makes no charge.

```sh
node ~/.stob-cli/bin/stob-cli.cjs billing checkout
```

Read each confirmation before typing `YES`. A checkout confirmation covers the first and recurring charges and any five-day cancellation deadline shown for a new business. Confirm only if you agree to all the displayed terms. Press Return to cancel. Keep the link private. Before entering payment details, check that the page uses HTTPS, its domain matches the link from your terminal exactly and the amounts match your quote. If anything differs, close the page and contact Stob.

After checkout, ask **“Use Stob to check my payment status.”** If payment remains unverified, contact Stob before trying again. These tools cannot start a campaign.

## Check or cancel in Terminal

Use the same private terminal and operating system account that runs Stob. Versions 1.5.0, 1.6.0 and 1.6.1 support these commands. Run them yourself. An agent should never type your consent. If your installation or account cannot use these commands, contact Stob billing support promptly. You can request cancellation or withdraw future payment permission directly through support.

Check the monthly price, renewal and paid-through dates without changing billing. For upgraded installs, use the local path shown by `npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz --help`.

```sh
node ~/.stob-cli/bin/stob-cli.cjs billing subscription
```

For new businesses whose quote includes five-day notice, the deadline is 120 hours before automatic renewal, measured in UTC. Check the exact date and time and set a reminder in advance. Existing agreements keep their original terms.

Open a private cancellation review.

```sh
node ~/.stob-cli/bin/stob-cli.cjs billing cancel
```

- Type `END` when offered to keep access through your paid period and end without another payment.
- Type `WITHDRAW` to stop future automatic charges now, even after the deadline. Access ends at the paid-through date and Stob reviews any remaining agreement separately.
- After the deadline, type `FINAL` only if you wish to review one final renewal of US$319 or US$399 according to the plan shown. Confirm the price, renewal date and end date. Enter the exact payment confirmation shown at the second prompt to authorise that amount. A generic `YES` cannot authorise a final payment. With payment, you receive one more month of access. There is no later renewal.
- If one final payment has already been scheduled, the review offers to withdraw future payment permission before collection. Confirm with `YES` to withdraw.

Press Return without typing to leave the review unchanged. Cancellation carries no extra fee or immediate charge. Read the result and check your end date. If you see **pending** or an unclear result, check your subscription or contact Stob before retrying. Removing Stob or replacing access does not cancel billing.

## Replacing access

Request a replacement invitation from Stob for the same business. If the previous invitation was lost or shared, ask Stob to revoke it immediately. Finish active requests, then run the following once per installation in a private terminal. Use the account that runs Codex or the OpenClaw Gateway.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz renew
```

Type `REPLACE` and press Return to confirm. Enter the replacement only at **Stob invitation (hidden)**. Both prompts hide your typing. The command changes the local invitation across all terminal connections under that operating system account. Your answers, subscription and app registrations stay in place.

Restart the connected apps or have the Gateway owner restart the Stob connection. Open a new private conversation and ask **“Use Stob to check my status.”** Confirm the correct business before continuing. If the command reports a recovery folder, stop and contact Stob. Keep the folder and its contents private.

## Update troubleshooting

To [update a 1.1.2, 1.2.0, 1.3.0, 1.5.0 or 1.6.0 terminal installation](./README.md#update-a-terminal-installation), use the same machine and operating system account as before. For OpenClaw this means the Gateway host. Finish any active Stob requests, then run this in Terminal.

```sh
npx --allow-remote=root https://github.com/StobCommunity/stob-cli/archive/57f39976f7266ac479472e14e00be08719c8dbfd.tar.gz update
```

The command checks the installed files and permissions. It keeps your invitation on your computer and makes no changes to your app registrations. Open a new session after a successful update.

If the version is unsupported, the files have changed or the updater reports a recovery folder, stop and contact Stob. Leave the existing Stob installation and any update folder in place. Share only the error message. Keep your invitation private.

## Privacy and troubleshooting

- Registration adds a local MCP server named `stob` with absolute paths to Node and the installed launcher. The installer leaves an existing `stob` entry alone. If you already see it, check that the paths belong to your installation before using it.
- All connected terminal installs for one operating system user share the same business. To connect a second supported agent on that account, use the same release and invitation. Update older releases before adding another agent.
- For connected accounts, the local launcher keeps the invitation in a plaintext file at `~/.stob-cli/invitation` (upgrades keep the original location) with owner-only permissions. Programs running as that user can read it. Use a dedicated operating system account for each business.
- If a status check fails, ask Stob to verify your invitation. Never share the invitation or a payment link for troubleshooting.

See the [Codex MCP guide](https://developers.openai.com/codex/mcp) and the [OpenClaw MCP registry guide](https://docs.openclaw.ai/cli/mcp/registry).
