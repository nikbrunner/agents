// Prose rules for nbr-voice: the words and patterns that mark machine-written text, each with its
// plain fix. Read this file before a draft or durable prose goes out. hooks/voice-patterns.ts runs
// every rule and group; hooks/sentence-length.ts and hooks/same-opening.ts read their checks.
//
// Entries are in our own words. The ASD-STE100 dictionary, its definitions and its example
// sentences never go into this public repo.
//
// Entry kinds:
//   rule   forms: [...]              whole-word, case-insensitive phrases; use = the plain replacement
//   rule   pattern: String.raw`...`  a regex, case-insensitive unless caseSensitive: true;
//                                    use = the fix; name = the label in reports
//   group  words: [...]              synonyms for one action, each a string or a list of its forms;
//                                    hits when one text uses 2 or more of them; note = the fix
// Properties on every entry:
//   severity: "hard" | "advisory"              default "hard"; a hard finding blocks
//   scope: ["reply", "document", "procedure"]  default all three; an entry runs when any of its
//                                              scopes is active
//   weak: true                                 advisory only; reported when 2 or more distinct
//                                              weak entries hit the same text
//
// Patterns are JavaScript regexes with the m and u flags, and run on Node 22 too, so they use no
// modifier groups such as (?-i:...). JavaScript's \b and \w know only ASCII letters: a pattern
// writes ${b} for a word edge and [${w}] for a word character, which count umlauts and every other
// Unicode letter or digit, and \p{Nd} for a digit.
//
// Before any match the linter masks fenced code (a markdown or md fence stays checked, since
// drafts go there), inline code, URLs, link targets, paths, front matter, table separator rows,
// horizontal rules, dash-only table cells and numeric ranges. A phrase in backticks counts as
// discussed, not used. Double quotes do not mask.
const w = String.raw`\p{L}\p{N}_`;
const b = String.raw`(?:(?<=[${w}])(?![${w}])|(?<![${w}])(?=[${w}]))`;

export default {
  checks: {
    sentence_length: {
      severity: "advisory",
      max_words: { reply: 25, document: 25, procedure: 20 },
    },
    same_opening: {
      severity: "advisory",
      run: 3,
    },
  },
  ignore: {
    // Globs matched against the absolute path and the file name.
    paths: ["*/node_modules/*", "CHANGELOG.md"],
  },
  rule: [
    // --- Plain words: a fancy word where a plain one does the job ---
    {
      forms: ["leverage", "leverages", "leveraged", "leveraging"],
      use: "use",
    },
    {
      forms: ["utilize", "utilizes", "utilized", "utilizing"],
      use: "use",
    },
    {
      forms: ["delve", "delves", "delved", "delving"],
      use: "dig into, look at",
    },
    {
      forms: ["deep dive", "deep-dive"],
      use: "a close look",
    },
    {
      forms: ["additionally"],
      use: "also",
    },
    {
      forms: ["furthermore", "moreover"],
      use: "also, or start a new sentence",
    },
    {
      forms: ["crucial", "crucially"],
      use: "important, or say why it counts",
    },
    {
      forms: ["pivotal"],
      use: "central, or cut it",
    },
    {
      forms: ["paramount"],
      use: "most important",
    },
    {
      forms: ["showcase", "showcases", "showcased", "showcasing"],
      use: "show",
    },
    {
      forms: ["tapestry"],
      use: "cut it, name the parts",
    },
    {
      forms: ["testament"],
      use: "proof, or cut it",
    },
    {
      forms: ["interplay"],
      use: "how X and Y affect each other",
    },
    {
      forms: ["intricate", "intricacies"],
      use: "complex, details",
    },
    {
      forms: ["meticulous", "meticulously"],
      use: "careful, carefully",
    },
    {
      forms: ["vibrant"],
      use: "cut it",
    },
    {
      forms: ["garner", "garners", "garnered"],
      use: "get",
    },
    {
      forms: ["bolster", "bolsters", "bolstered"],
      use: "strengthen, support",
    },
    {
      forms: ["foster", "fosters", "fostered", "fostering"],
      use: "build, encourage",
    },
    {
      forms: ["facilitate", "facilitates", "facilitated", "facilitating"],
      use: "help, make possible",
    },
    {
      forms: ["streamline", "streamlines", "streamlined", "streamlining"],
      use: "simplify",
    },
    {
      forms: ["seamless", "seamlessly"],
      use: "smooth, or cut it",
    },
    {
      forms: ["holistic", "holistically"],
      use: "whole, complete",
    },
    {
      forms: ["comprehensive"],
      use: "full, complete",
    },
    {
      forms: ["embark", "embarks", "embarked"],
      use: "start",
    },
    {
      forms: ["empower", "empowers", "empowered", "empowering"],
      use: "let, allow",
    },
    {
      forms: ["myriad", "plethora"],
      use: "many",
    },
    {
      forms: ["game-changer", "game-changing"],
      use: "say what it changes",
    },
    {
      forms: ["cutting-edge"],
      use: "new, current",
    },
    {
      forms: ["in order to"],
      use: "to",
    },
    {
      forms: ["worth noting"],
      use: "cut it, state the point",
    },
    {
      forms: ["ever-evolving", "evolving landscape"],
      use: "changing",
    },

    // Words with a technical sense in this work (an API key, a robust parser, syntax highlighting, a
    // feature gate, CSS alignment, the underscore character, elevated permissions, an auth realm, CPU
    // utilization) stay advisory: only a figurative use is a tell, and that takes a reader to judge.
    {
      name: "key (adjective)",
      pattern: String.raw`${b}key (?:role|factor|insight|takeaway|point|part|aspect|element|feature|benefit|challenge|question|thing|difference|idea|reason|area)s?${b}`,
      use: "important, or say why it counts",
      severity: "advisory",
    },
    {
      forms: ["robust"],
      use: "say what it withstands",
      severity: "advisory",
    },
    {
      name: "highlight (verb)",
      pattern: String.raw`${b}highlight(?:s|ed|ing)? (?:the|a|an|how|that|its|their|this|these|our|what|why)${b}`,
      use: "show, name",
      severity: "advisory",
    },
    {
      forms: ["gate", "gates", "gated"],
      use: "check, or name the condition",
      severity: "advisory",
    },
    {
      forms: ["align with", "aligns with", "aligned with", "aligning with"],
      use: "match, fit",
      severity: "advisory",
    },
    {
      forms: ["landscape"],
      use: "field, or name the parts",
      severity: "advisory",
    },
    {
      forms: ["underscores", "underscored", "underscoring"],
      use: "show, or cut it",
      severity: "advisory",
    },
    {
      forms: ["enhance", "enhances", "enhanced", "enhancing"],
      use: "improve",
      severity: "advisory",
    },
    {
      forms: ["elevate", "elevates", "elevated", "elevating"],
      use: "raise, improve",
      severity: "advisory",
    },
    {
      forms: ["realm"],
      use: "area, field",
      severity: "advisory",
    },
    {
      forms: ["actually"],
      use: "cut it",
      severity: "advisory",
    },
    {
      forms: ["quietly"],
      use: "cut it",
      severity: "advisory",
    },
    {
      forms: ["valuable"],
      use: "say what it is worth",
      severity: "advisory",
    },
    {
      forms: ["enduring"],
      use: "lasting, or cut it",
      severity: "advisory",
    },
    {
      forms: ["profound"],
      use: "deep, or say what changed",
      severity: "advisory",
    },
    {
      forms: ["renowned"],
      use: "say who knows it and for what",
      severity: "advisory",
    },
    {
      forms: ["groundbreaking"],
      use: "say what is new",
      severity: "advisory",
    },
    {
      forms: ["ensure", "ensures", "ensured", "ensuring"],
      use: "make sure, or cut the rider",
      severity: "advisory",
    },

    // --- Contrast with no one: a "not X" that nobody claimed ---
    {
      name: "not just X but Y",
      pattern: String.raw`${b}not (?:just|only|merely|simply)${b}[^.!?\n]{0,80}?${b}but${b}`,
      use: "state Y",
    },
    {
      name: "it's not X, it's Y",
      pattern: String.raw`${b}(?:it's|it is|this is|that's|that is) not${b}[^.!?\n]{0,60}[,;] (?:it's|it is)${b}`,
      use: "state Y",
    },
    {
      name: "doesn't mean X. It means Y",
      pattern: String.raw`${b}does(?:n't| not) mean${b}[^.!?\n]*\. it means${b}`,
      use: "state Y",
    },
    {
      name: ", no guessing",
      pattern: String.raw`, no (?:guessing|magic|hand-waving|surprises)${b}`,
      use: "cut the clipped tail",
      severity: "advisory",
    },
    {
      forms: ["rather than"],
      use: "state the choice; keep the contrast only when the reader holds X",
      severity: "advisory",
      weak: true,
    },

    // --- Closer that restates: a one-line verdict on what was just said ---
    {
      name: "stock closer",
      forms: [
        "read that again",
        "let that sink in",
        "the message was clear",
        "it was a lesson in",
        "that's the real win",
        "that is the real win",
        "that distinction matters",
      ],
      use: "cut it, or give it a new fact",
    },
    {
      name: "this shows the importance of",
      pattern: String.raw`${b}this (?:shows|highlights|underscores) the importance${b}`,
      use: "cut it, or give it a new fact",
    },
    {
      name: "that's what matters",
      pattern: String.raw`${b}that(?:'s| is) (?:the point|what matters)${b}`,
      use: "cut it, or give it a new fact",
      severity: "advisory",
    },
    {
      name: "dotted emphasis",
      pattern: String.raw`(?<![${w}.])(?:[${w}]+\. ){2,}[${w}]+\.(?![${w}])`,
      use: "one sentence, no staccato",
      severity: "advisory",
    },

    // --- Saying that sounds deep ---
    {
      name: "deep saying",
      forms: [
        "at its core",
        "the real question is",
        "what really matters",
        "the deeper issue",
        "the heart of the matter",
      ],
      use: "cut it, state the specific claim",
    },
    {
      name: "the real problem is",
      pattern: String.raw`${b}the real (?:problem|issue|win) (?:is|here)${b}`,
      use: "state the problem",
    },
    {
      name: "deep saying (soft)",
      forms: ["fundamentally", "in reality", "becomes a trap"],
      use: "cut it, state the specific claim",
      severity: "advisory",
    },
    {
      name: "the language of",
      pattern: String.raw`${b}(?:is|becomes) the (?:language|currency|architecture) of${b}`,
      use: "state the specific claim",
      severity: "advisory",
    },

    // --- Run-up: words before the point ---
    {
      name: "run-up",
      forms: [
        "let's dive in",
        "dive into",
        "let's break this down",
        "let's explore",
        "here's what you need to know",
        "without further ado",
        "here's the thing",
        "let's be honest",
        "real talk",
      ],
      use: "cut it, start with the point",
    },
    {
      name: "the thing is,",
      pattern: String.raw`${b}the thing is[,:]`,
      use: "cut it, start with the point",
    },
    {
      name: "Honestly? / Look, at a sentence start",
      pattern: String.raw`(?:^|(?<=[.!?] ))(?:Honestly|Look|Listen)[,?.!]`,
      caseSensitive: true,
      use: "cut it, start with the point",
    },
    {
      name: "run-up (soft)",
      forms: ["heads up", "quick note", "now let's look at"],
      use: "cut it, start with the point",
      severity: "advisory",
    },

    // --- Defense against an absent objection ---
    {
      name: "absent objection",
      forms: [
        "to be clear",
        "I'm not saying",
        "don't get me wrong",
        "this is not to say",
        "some might say",
        "a tempting approach",
        "an obvious approach",
        "you might think",
        "it would be easy to just",
      ],
      use: "cut it, keep any real claim",
      severity: "advisory",
    },
    {
      name: "this isn't about",
      pattern: String.raw`${b}this (?:isn't|is not) (?:mainly |really |just )?about${b}`,
      use: "say what it is about",
      severity: "advisory",
    },
    {
      name: "might be tempted to",
      pattern: String.raw`${b}(?:one|you) might be tempted to${b}`,
      use: "cut it, keep any real claim",
      severity: "advisory",
    },

    // --- Dashes: a comma, colon, full stop or parentheses instead ---
    {
      name: "dash",
      pattern: String.raw`—|(?<=\s)(?:–|--)(?=\s)`,
      use: "a comma, colon, full stop or parentheses",
      scope: ["reply", "document"],
    },

    // --- Stacked hedges: one qualifier, where the doubt is real ---
    {
      name: "could potentially",
      pattern: String.raw`${b}(?:could|might|may) (?:potentially|possibly|arguably)${b}`,
      use: "one qualifier",
      severity: "advisory",
      weak: true,
    },
    {
      name: "hedge phrase",
      forms: ["possibly be argued", "it's also possible", "to be fair"],
      use: "one qualifier, or cut it",
      severity: "advisory",
      weak: true,
    },
    {
      name: "in some cases it may",
      pattern: String.raw`${b}in some cases (?:it|this) may${b}`,
      use: "say which cases",
      severity: "advisory",
      weak: true,
    },

    // --- Compound adjective after the noun ---
    {
      name: "is well-known",
      pattern: String.raw`${b}(?:is|are|was|were) (?:high-quality|well-known|well-documented|long-term|client-facing)${b}`,
      use: "say what makes it so",
      severity: "advisory",
      weak: true,
    },

    // --- Inflated significance ---
    {
      name: "inflated significance",
      forms: [
        "setting the stage",
        "sets the stage",
        "set the stage",
        "indelible mark",
        "lasting legacy",
        "continues to thrive",
        "the future looks bright",
        "a step in the right direction",
      ],
      use: "keep the fact, end on the last concrete one",
    },
    {
      name: "plays a key role",
      pattern: String.raw`${b}play(?:s|ed|ing)? an? (?:key|crucial|vital|pivotal|central|major) role${b}`,
      use: "say what it does",
    },
    {
      name: "exciting times ahead",
      pattern: String.raw`${b}exciting times (?:lie )?ahead${b}`,
      use: "cut it",
    },
    {
      name: "marks a turning point",
      pattern: String.raw`${b}mark(?:s|ed|ing)? an? (?:turning point|pivotal moment)${b}`,
      use: "say what changed",
    },
    {
      name: "underscores its importance",
      pattern: String.raw`${b}underscores (?:its|the) importance${b}`,
      use: "cut it",
    },
    {
      name: "inflated significance (soft)",
      forms: ["marking the", "reflects a broader"],
      use: "keep the fact, cut the significance",
      severity: "advisory",
    },
    {
      name: "stock heading",
      pattern: String.raw`^#+ (?:future outlook|challenges and legacy|awards and recognition)\s*$`,
      use: "a heading that names what the section holds",
      severity: "advisory",
      scope: ["document"],
    },

    // --- Vague link: name the relationship ---
    {
      name: "vague link",
      forms: ["associated with", "in association with", "in connection with"],
      use: "name the relationship",
      severity: "advisory",
    },

    // --- -ing rider: a participle after a comma that adds no fact ---
    {
      name: ", emphasizing",
      pattern: String.raw`, (?:emphasizing|symbolizing|cultivating|encompassing) `,
      use: "keep the fact, cut the rider",
    },
    {
      name: ", highlighting",
      pattern: String.raw`, (?:highlighting|underscoring|reflecting|contributing to) `,
      use: "keep the fact, cut the rider",
      severity: "advisory",
    },

    // --- Sales talk and borrowed authority ---
    {
      name: "sales talk",
      forms: ["breathtaking", "must-visit", "diverse array", "natural beauty"],
      use: "say what the thing is",
    },
    {
      forms: ["nestled"],
      use: "is in",
    },
    {
      name: "sales talk (soft)",
      forms: [
        "stunning",
        "exemplify",
        "exemplifies",
        "exemplified",
        "commitment to",
        "in the heart of",
      ],
      use: "say what the thing is",
      severity: "advisory",
    },
    {
      name: "experts say",
      pattern: String.raw`${b}(?:experts|observers|critics|analysts) (?:argue|say|believe|have cited)${b}`,
      use: "say who said what",
      severity: "advisory",
    },
    {
      name: "borrowed authority",
      forms: ["industry reports", "active social media presence"],
      use: "say who said what",
      severity: "advisory",
    },
    {
      name: "featured in",
      pattern: String.raw`${b}(?:cited|featured|profiled) in${b}|${b}over [\p{Nd},]+ followers${b}`,
      use: "say who said what",
      severity: "advisory",
    },

    // --- A verb that avoids is and has ---
    {
      name: "serves as",
      forms: ["stands as", "serves as"],
      use: "is",
    },
    {
      forms: ["boasts"],
      use: "has",
    },
    {
      name: "functions as",
      forms: ["functions as", "operates as", "represents a"],
      use: "is",
      severity: "advisory",
    },

    // --- Bold, headings and decoration ---
    {
      name: "bold-label list",
      pattern: String.raw`^[ \t]*(?:[-*+]|\p{Nd}+\.)[ \t]+\*\*[^*\n]+\*\*[^\n]*\n[ \t]*(?:[-*+]|\p{Nd}+\.)[ \t]+\*\*[^*\n]+\*\*`,
      use: "plain list items, no bold labels",
      severity: "advisory",
      scope: ["reply", "document"],
    },
    {
      name: "Title Case heading",
      pattern: String.raw`^#{2,6} (?:[A-Z][a-z]+ ){2,}[A-Z][a-z]+\s*$`,
      caseSensitive: true,
      use: "sentence case",
      severity: "advisory",
      scope: ["reply", "document"],
    },
    {
      name: "emoji or arrow lead",
      pattern: String.raw`^[ \t]*(?:#{1,6}|[-*+]|\p{Nd}+\.)[ \t]+(?:→|[\u{1F300}-\u{1FAFF}☀-➿])`,
      use: "plain text",
      severity: "advisory",
      scope: ["document"],
    },

    // --- Chat residue: the wrapper around the content ---
    {
      name: "chat residue",
      forms: ["great question", "I hope this helps", "hope this helps"],
      use: "cut it",
    },
    {
      forms: ["absolutely right"],
      use: "right",
    },
    {
      name: "Certainly! opener",
      pattern: String.raw`(?:^|(?<=[.!?] ))(?:Of course|Certainly|Absolutely|Sure thing)!`,
      caseSensitive: true,
      use: "cut it, start with the content",
    },

    // Questions to the reader are part of the workflow (approval, clarification), so these stay
    // advisory: the tell is the reflex, not the question.
    {
      name: "chat residue (question)",
      forms: ["let me know if", "would you like me to", "want me to", "should I continue"],
      use: "ask the one question that blocks, or cut it",
      severity: "advisory",
    },

    // --- Guess dressed as knowledge ---
    {
      name: "training cutoff",
      pattern: String.raw`${b}my (?:last )?(?:training|knowledge cutoff)${b}|${b}in the (?:provided|available) sources${b}|${b}while specific details are (?:limited|not)${b}|${b}not (?:publicly|widely) (?:available|documented)${b}`,
      use: "say what the source does not show",
      severity: "advisory",
    },
    {
      name: "guess dressed as knowledge",
      forms: [
        "based on available information",
        "based on the available information",
        "maintains a low profile",
        "it is believed that",
      ],
      use: "say what the source does not show",
      severity: "advisory",
    },

    // --- Text about itself ---
    {
      name: "text about itself",
      pattern: String.raw`${b}was added to replace${b}|${b}(?:generated|compiled|drawn) from${b}|${b}flagged rather than${b}|${b}the (?:table|list|section) (?:below|above)${b}|${b}this section (?:is|covers|describes)${b}`,
      use: "state what is",
      severity: "advisory",
      weak: true,
      scope: ["document"],
    },

    // --- Procedures: one plain verb per action ---
    {
      forms: [
        "spin up",
        "spins up",
        "spinning up",
        "spun up",
        "reach out",
        "reaches out",
        "reached out",
        "reaching out",
        "kick off",
        "kicks off",
        "kicked off",
        "kicking off",
        "circle back",
        "circles back",
        "circled back",
        "circling back",
        "touch base",
        "touches base",
        "touched base",
        "touching base",
      ],
      use: "a single verb: start, contact, begin, return to, talk",
      scope: ["procedure"],
    },
    {
      name: "action frozen into a noun",
      pattern: String.raw`${b}(?:perform|performs|performed|performing|conduct|conducts|conducted|conducting|carry out|carries out|carried out|carrying out) (?:a|an|the) [${w}]+(?:tion|sion|ment|ance|ence|ysis)${b}`,
      use: "the verb: analyze, not perform an analysis of",
      severity: "advisory",
    },
  ],
  group: [
    // One word, one meaning: a synonym for the same action reads as a second action.
    {
      words: [
        ["check", "checks", "checked", "checking"],
        ["verify", "verifies", "verified", "verifying"],
        ["confirm", "confirms", "confirmed", "confirming"],
        ["validate", "validates", "validated", "validating"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
    {
      words: [
        ["delete", "deletes", "deleted", "deleting"],
        ["remove", "removes", "removed", "removing"],
        ["erase", "erases", "erased", "erasing"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
    {
      words: [
        ["start", "starts", "started", "starting"],
        ["launch", "launches", "launched", "launching"],
        ["begin", "begins", "began", "beginning"],
        ["initiate", "initiates", "initiated", "initiating"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
    {
      words: [
        ["stop", "stops", "stopped", "stopping"],
        ["halt", "halts", "halted", "halting"],
        ["terminate", "terminates", "terminated", "terminating"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
    {
      words: [
        ["show", "shows", "showed", "shown", "showing"],
        ["display", "displays", "displayed", "displaying"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
    {
      words: [
        ["get", "gets", "got", "getting"],
        ["retrieve", "retrieves", "retrieved", "retrieving"],
        ["fetch", "fetches", "fetched", "fetching"],
        ["obtain", "obtains", "obtained", "obtaining"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
    {
      words: [
        ["change", "changes", "changed", "changing"],
        ["modify", "modifies", "modified", "modifying"],
        ["alter", "alters", "altered", "altering"],
      ],
      note: "pick one verb for the action and keep it",
      severity: "advisory",
      scope: ["procedure"],
    },
  ],
};
