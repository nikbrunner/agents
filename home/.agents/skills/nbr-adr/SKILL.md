---
name: nbr-adr
description:
  "Record decisions as small ADRs in `docs/adr/`, in the MADR minimal shape. Use when asked to write
  or record an ADR or a decision, and when asked to migrate a repo's docs into ADRs."
argument-hint: "[migrate] [path]"
---

# Decision records

An ADR records one decision a future reader would otherwise get wrong. The A is read loosely:
architecture, product rules and conventions all qualify. The skill has two modes: **write** one ADR
for the decision at hand, or **migrate** the decisions in a repo's existing docs into ADRs.

## The bar

A decision gets an ADR when both halves hold:

- A real alternative existed.
- A future reader or agent would get it wrong without the record. They would break the rule, "fix"
  the deliberate choice, or suggest the rejected option again.

An obvious choice fails the bar and gets no ADR.

## Format

- One file per decision in `docs/adr/`, a folder the first ADR creates. The file name is
  `NNNN-slug.md`: the highest number in the folder plus one, in four digits, then a slug of the
  title.
- The shape is MADR's minimal template. The file has no front matter: git holds the date, and every
  ADR in the folder is in force.
- Size follows the decision. Each section that adds nothing goes, Consequences included, so a tiny
  decision is a title and one paragraph. A large one may grow into MADR's optional sections:
  Decision Drivers, Confirmation, Pros and Cons of the Options.
- ADRs in another shape, such as Nygard's Status, Context, Decision and Consequences, keep their
  shape. Migration leaves them alone unless Nik asks.

```markdown
# <Short title: the problem and the chosen solution>

## Context and Problem Statement

<Two or three sentences: the situation and the question it raised.>

## Considered Options

- <Option A>
- <Option B>, <why it lost, when that is not obvious>

## Decision Outcome

Chosen option: "<Option A>", because <reason>.

### Consequences

- Good, because <…>
- Bad, because <…>
```

A tiny decision:

```markdown
# Every inventory action is a CLI command first

Agents and the UI both act on the inventory, and an action that exists only in the UI is out of an
agent's reach. Chosen option: "CLI command first, UI on top", because both get the same actions. A
UI-only action with a command added later lets the two drift apart.
```

## Write an ADR

1. Check the decision against the bar. One that fails goes to its topic doc as a plain rule, and the
   reply says which half it misses.
2. Read the ADRs in `docs/adr/`. A decision that changes one of them follows
   [Superseding](#superseding).
3. Write the ADR in the shape above, sized to the decision.
4. Give each topic doc on the subject its rule line with a link, as in [Topic docs](#topic-docs).

Done when the ADR exists and every topic doc on its subject states the rule and links it.

## Migrate a repo's docs

1. Read `README.md`, `AGENTS.md`, and every file under `docs/` outside `docs/adr/`. Mark each
   decision or rule that passes the bar.
2. List the candidates for Nik, one entry each: the source as `path:line`, the rule in one line, and
   the proposed ADR title. Add the evidence for both halves of the bar: the alternative, and the
   mistake the record prevents.
3. Stop until Nik approves the list. Only approved candidates go further.
4. For each approved candidate, write the ADR with the reasoning from the source, as in steps 2 and
   3 of [Write an ADR](#write-an-adr). Then cut the source passage down to the rule and its link.

Done when every surveyed doc has been read, and every approved candidate has its ADR and its link.

## Superseding

When a decision changes, write a new ADR for the new decision. Its Considered Options names the
dropped approach and why it lost. Number the new ADR first, then delete the old file; git keeps it.
Search the repo for the old file name and point each link at the new ADR.

## Topic docs

A topic doc keeps the rule in one present-tense line and links the ADR for the why:

```markdown
Every inventory action is a CLI command first ([ADR 2](adr/0002-every-action-is-a-command.md)).
```

Reasoning, options and trade-offs live only in the ADR. The link is relative to the doc: `adr/…`
from `docs/<topic>.md`, `docs/adr/…` from `README.md` or `AGENTS.md`.

## Pictures

A decision that is easier to see than to read gets a picture, made as the Visuals section of Nik's
global `AGENTS.md` says. That is Excalidraw through the `excalidraw` MCP, with the PNG in
`docs/assets/` and the scene linked as its source.

## Sources of Truth

- **MADR minimal template**: https://github.com/adr/madr/blob/4.0.0/template/adr-template-minimal.md
- **MADR full template**, with the optional sections:
  https://github.com/adr/madr/blob/4.0.0/template/adr-template.md
