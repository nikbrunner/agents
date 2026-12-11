---
name: nbr-adr
description:
  "Record decisions as small ADRs in `docs/adr/`, in Nygard's shape with MADR 2's Status, Date and
  Options. Use when asked to write or record an ADR or a decision, and when asked to migrate a
  repo's docs into ADRs."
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
- `docs/adr/README.md` lists every ADR in a `## Records` table: the ADR's four-digit number and
  title (`0001 Title`) linked to its file, and its status. The first ADR creates it.
- The shape is Michael Nygard's, with the Status and Date bullets and the considered options of
  MADR 2. A new ADR starts from [`references/template.md`](references/template.md).
- Context says what the record decides and the situation around it, and may be prose. Options sits
  between Context and Decision: one bullet per option, its name in bold and a short description.
  Decision opens with the chosen option in one sentence, then lists its arguments, one per bullet,
  including why the other options lost. Consequences is a list. Each bullet holds one point and
  stays true as long as the decision stands.
- Size follows the decision. A tiny one has two or three Decision bullets and no Options section;
  its alternative is one sentence in Context.
- The last consequence names the check that enforces the decision by what it is, such as an oxlint
  rule, a unit test or review. The check's path sits next to the rule line in the topic doc.
- The status is `Accepted`, or `Proposed` while an outside source such as a Confluence page waits
  for the team. An ADR's status line is the one part that changes after it lands.
- ADRs in another shape keep their shape. Migration leaves them alone unless Nik asks.

## Write an ADR

1. Check the decision against the bar. One that fails goes to its topic doc as a plain rule, and the
   reply says which half it misses.
2. Read the ADRs in `docs/adr/`. A decision that changes one of them follows
   [Superseding](#superseding).
3. Write the ADR in the shape above, sized to the decision, and add its row to the Records table.
4. Give each topic doc on the subject its rule line with a link, as in [Topic docs](#topic-docs).

Done when the ADR exists, its row is in the Records table, and every topic doc on its subject states
the rule and links it.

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

When a decision changes, write a new ADR with the next number. Its Options name the dropped
approach, and its Decision says why it lost. The old ADR stays, and its status becomes
`Superseded by [ADR <N>](<NNNN-slug>.md)`, in the file and in the Records table. Each topic doc's
rule line moves its link to the new ADR.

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

- **Nygard, Documenting Architecture Decisions**:
  https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions
- **MADR 2 template**, the source of the Status and Date bullets and the considered options:
  https://github.com/adr/madr/blob/2.1.2/template/template.md
