# Kindred Grove — Claude Code project rules

All shared project rules live in `AGENTS.md` and are imported here so the two files cannot drift apart:

@AGENTS.md

## Claude Code specifics

- Before nontrivial implementation or a fix, use the `/production-ready-code` workflow. After it, get the fresh-context verdict from the `prod-code-reviewer` subagent, which must not be the context that wrote the change.
- Project memory is this repository's ignored `memory/` folder (set through `autoMemoryDirectory` in the local settings file). Do not write project memory under the user profile.
- Use the configured Shopify Dev MCP server for Shopify documentation and theme validation instead of answering from memory.
- Show progress with the task list, and keep `TASKS.md` in step with it.
