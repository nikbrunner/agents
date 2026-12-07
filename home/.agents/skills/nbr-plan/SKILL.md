---
name: nbr-plan
description:
  "A planning flow and plan shape: grill the idea to shared understanding, settling visual questions
  on a sketch first, optionally record decisions in the repo's docs, then write a plan Nik can read
  without having seen the code, one slice per commit, and review it in Plannotator. Use when asked
  to plan a change, for every plan written in plan mode, and when asked to grill an idea, which
  stops after the grill."
compatibility:
  Requires the nbr-repo-conventions, nbr-adr and nbr-voice skills, and Plannotator, which ships the
  plannotator-annotate skill. The grill uses a whiteboard MCP or design artifacts where the harness
  offers them.
---

# Plan a change

The user, Nik, reads every plan, and he saw none of the code you read. Every line of the plan
follows the conversation rules of `nbr-voice`. The main point comes first, and every name is one he
knows or carries a few words saying what it is. Code-level names (types, functions, line numbers)
appear only under a slice's Implementation details.

## 1. Grill

Interview until the design is settled. Map the decisions as a **design tree**: each decision
branches into the ones that hang off it. The **frontier** is every decision whose prerequisites are
settled.

- Ask one frontier question per message, with your recommended answer, and wait. Bundle questions
  only when they are facets of one decision.
- Facts are your job: look up what the repo, docs, or tools can answer, and dispatch a subagent for
  longer digs. Only decisions go to the user.
- A question already settled by the conversation is skipped.
- When a decision is easier to judge by looking, offer a visual, build it on a yes, and settle the
  decision there. Pick from what the current harness has. Design artifacts, where the harness has
  them (Claude Code does), suit interface questions: screens, layouts, variants. Excalidraw suits
  flows and architecture, and sticky notes there suit a brainstorm. An ASCII sketch in the reply
  does for small things.

The grill is done when the frontier is empty and the user confirms the shared understanding. A
small, clear request can reach that after one or two questions.

Every open question is answered before the plan is written. One that surfaces while writing goes
back to the user, and its answer lands in Scope or Out of scope with its reason.

## 2. Record decisions (optional)

Ask once whether any decision belongs in the repo's documentation, and propose where for each one.
Write only on a yes.

A decision that passes the ADR bar of `nbr-adr` becomes an ADR through that skill. The rest go into
the repo's real documentation, following the `docs-structure` topic of `nbr-repo-conventions`. That
is the `docs/<topic>.md` page a reader would open for that subject, extended or new, with the
decision's reason.

## 3. Write the plan

Read [`references/example-plan.md`](references/example-plan.md) before writing: a full plan in this
shape.

````markdown
# <Plan title>

- [Scope](#scope)
- <A link to every other ## section>

<Goal: what changes for Nik, and why now.>

<Sketch, and links to visuals from the grill, when they help.>

## Scope

- <What the plan delivers>
- <A decision>, because <reason>

## Out of scope

- <What it leaves out>, because <reason>

## 1. <Headline in Nik's words> · <repo>

<TL;DR: two or three sentences.>

<Sketch or Mermaid diagram, when it explains the behaviour.>

### Scope

- <A step, the way a person would plan it>
- Done when: <the check>

### Out of scope

### Implementation details

### Commit

```text
<The planned commit message>
```

## After the commits

- <A step that makes no commit>
````

- **A slice is one commit, and a commit is one slice.** Work across repos splits into one slice per
  repo. A one-commit plan has one slice. The heading takes a ticket key when there is one.
- The table of contents is plain Markdown links, so it works outside Plannotator.
- Decisions live in Scope and Out of scope, each with its reason as a "because".
- A slice's Scope is the outline, technical but in words Nik knows: "make the name optional and
  derive it from the branch".
- Implementation details carry only what the outline can't: types, data shapes, signatures,
  commands, exit codes, file paths. Code sits in fenced blocks with a language tag, never inside
  `<details>`, since Plannotator renders that as raw HTML without syntax highlighting.
- The Commit block follows the target repo's commit convention.
- Sketches go wherever they say more than prose: a file tree, a small ASCII mockup, Mermaid for a
  flow. A visual from the grill gets a link. The parts of it that settled a decision come along as a
  sketch, so the plan reads on its own.
- Out of scope, a slice's Out of scope and Implementation details, and After the commits are dropped
  when empty.

Run the `nbr-voice` rewrite pass over everything outside code blocks.

The plan is ready when two things hold. Nik can read the goal, Scope, Out of scope, and each slice's
TL;DR and Scope without having seen the code. Each slice's Scope and Implementation details let an
agent build and verify it.

## 4. Review

When the session is already in plan mode, present the plan there; exiting plan mode opens it in
Plannotator. Otherwise offer plan mode once, with a recommendation, and enter it only on a yes. On a
no, or in a host without plan mode, write the plan to a file and open it with
`plannotator-annotate`. Address every annotation, revise, and present again until the user approves.
