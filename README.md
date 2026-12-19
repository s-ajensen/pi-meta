# pi-meta

A conversational **meta-channel** for [pi](https://github.com/). Open a linked
child *meta* session to reason *about* a target session — in a separate thread,
so the target agent's context stays clean.

The meta thread is general-purpose: mine the conversation for insights, surface
improvements to the pi harness from what happened in the target, extract a
principle worth preserving, or **elide** spent stretches of the target into
summaries.

## Use

- **`/meta`** — from any session, opens (or resumes) a meta thread paired with
  it. Takes no arguments: it spawns the thread and waits for you to say what you
  want to explore.
- **`/back`** — from a meta thread, returns to the target.

Inside the meta thread you converse with an agent that can read the target's log
and reason over it. Meta-only capabilities are exposed as skills and tools only
inside meta sessions — normal sessions never activate `elide_regions` or inject
the `elision` skill.

### Elision

Collapse a contiguous run of target entries into a single markdown synopsis
using the `elide_regions` tool (guided by the `elision` skill), so the target's
running context drops spent detail while the verbatim record is preserved.

Ask the meta agent to elide part of the target. It reads the log, agrees the
regions with you, and applies them by branching the append-only session tree.
Back in the target you see each elided run as a collapsed banner showing the
synopsis; the original messages expand inline with pi's expand hotkey, and the
on-disk record is never rewritten. The target's model sees only the synopsis.

## Install

**Folder drop:** copy `pi-meta/` into `~/.pi/agent/extensions/`.

**npm:** publish, then add `"npm:pi-meta"` to your `settings.json` `packages`.

No runtime dependencies beyond pi itself.

## Develop

Tests run on `bun`, isolated from any real pi installation using the SDK's
in-memory session and extension loader.

```sh
bun test            # unit suite
bun run typecheck   # tsc --noEmit against the SDK types
```
