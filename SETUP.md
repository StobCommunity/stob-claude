# Stob.AI for Codex and OpenClaw

You need a private Stob invitation for one business. Use Terminal on macOS or Linux with Node.js 20 or later, npm, npx and Git. Use a Node.js version supported by your agent as well. Choose the command for your agent below. The GitHub repository name includes `claude` because all clients share the same installer.

If npm asks for permission to download the code, check that it names `StobCommunity/stob-claude`. Enter the invitation only when the installer displays **Stob invitation (hidden)**. Press Return. Keep it out of chat, shell commands, configuration files and tickets.

## Codex CLI

Run this from a private terminal on the computer where you use the `codex` command.

```sh
npx github:StobCommunity/stob-claude install --codex
```

Start a new Codex session and type `/mcp`. Look for `stob`. To check the registration from Terminal, run `codex mcp get stob`. This uses your local Codex user configuration. A cloud session on another machine needs its own connection.

## OpenClaw

Run this **on the Gateway machine, as the user that runs OpenClaw**, in the environment for the intended Gateway. Use a private Gateway dedicated to this business. Other eligible agents and sessions on the same Gateway can access configured tools.

```sh
npx github:StobCommunity/stob-claude install --openclaw
```

Run `openclaw mcp doctor stob` to check the configuration. Start a new private conversation. The installer leaves the Gateway running and skips the startup probe. It requests per-call prompts for OpenClaw's Codex runtime. Other runtimes apply their own tool policies.

Use a version with `openclaw mcp status --json` and support for `--no-probe` and `--approval prompt` in `openclaw mcp add`. If tools are missing, check that your agent can use configured MCP servers. A minimal tool profile or an administrator's tool policy can hide them.

## First conversation

Once installation succeeds, copy the message shown in Terminal into a new private chat with Codex or OpenClaw.

> Use Stob to onboard my business. Ask me one question at a time, configure my outreach strategy and show me my subscription price before requesting payment.

The first successful status check confirms access to the business. Installation checks the local setup only. For new domains, wait for Stob to confirm availability and prices.

## Optional billing

For a business with checkout enabled, review the quote, any new domains and whether the quote is a test. If your agent cannot open the confirmation form, use your own private terminal.

Only if you requested new domains and agree to their names and prices, run this command to review them.

```sh
node ~/.stob-claude/bin/stob-claude.cjs billing approve-domains
```

To review the subscription and request a private Stripe Checkout link, run this separately.

```sh
node ~/.stob-claude/bin/stob-claude.cjs billing checkout
```

Read each confirmation before typing `YES`. Press Return to cancel. Enter payment details only on Stripe. Keep the link private. The installer never places orders or starts campaigns.

## Privacy and troubleshooting

- Registration adds a local MCP server named `stob` with absolute paths to Node and the installed launcher. The installer leaves an existing `stob` entry alone. If you already see it, check that the paths belong to your installation before using it.
- All terminal installs for one operating system user share the same business. To connect a second supported agent on that account, use the same release and invitation. If an older release is installed, contact Stob before replacing it.
- The local launcher keeps the invitation in a plaintext file at `~/.stob-claude/invitation` with owner-only permissions. Programs running as that user can read it. Use a dedicated operating system account for each business.
- If a status check fails, ask Stob to verify your invitation. Never share the invitation or a payment link for troubleshooting.

See the [Codex MCP guide](https://developers.openai.com/codex/mcp) and the [OpenClaw MCP registry guide](https://docs.openclaw.ai/cli/mcp/registry).
