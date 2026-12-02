# Nomos instructions for Claude Code

Nomos is a platform workspace. The repository policy below is the single
source of truth; follow it before changing code.

@AGENTS.md

Repository workflows live in `.agents/skills/` (exposed to Claude Code through
the `.claude/skills` symlink). Read the relevant skill before implementation,
verification, fixing, creating an app, or deploying. Those skills are
repository procedures, not Claude-specific features.

Run repository commands as described in "Verification commands" in AGENTS.md.

For every implementation task, leave permanent tests, run the deterministic
checks in `AGENTS.md`, and independently verify actual behavior before
reporting completion. Never bypass the platform UI, offline data, import, or
deployment boundaries to make a task appear complete.
