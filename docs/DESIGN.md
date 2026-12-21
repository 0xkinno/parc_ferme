# Design

Parc Fermé is a record that has to be trusted by an auditor. The look is an engineering drawing, not a dashboard: warm paper, ink type, hairline rules, one blue, and colour that only ever means a state.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| paper | #F3F1EB | page and panels |
| ink | #0B1830 | text, strong rules |
| atlas | #1868DB | actions, links |
| graph | #38C6E8 | graph edges and the trace line |
| flag | #F2A93B | hidden, stale, needs a decision |
| signed | #1E9E61 | signed and current |
| rule | #D9D4C7 | hairlines |

Type: Instrument Serif for headings, Geist for text, Geist Mono for keys, hashes and counts. Fonts ship with the app through the fontsource packages. Nothing is loaded from a font server.

## Rules

1. Colour means a state and nothing else. Blue acts, amber holds, green is signed. No decoration in those colours.
2. Hidden is shown as a count and a kind, never as a name. A hidden row has no title, key, ASIL or owner on screen.
3. Every state has a sentence. Empty, loading, refused, stale, signed and error each say what happened and what to do next.
4. The refusal is the product. It sits above the sign button, in words, with the reason.
5. Inside Jira the panel keeps its own tokens above and uses system focus rings. No emoji, no gradient text, no dashes in prose.
6. Reduced motion removes every transition. Focus is always visible. Text meets WCAG 2.1 AA contrast on paper.

## Surfaces

- **Panel** on the work item: coverage sentence, trace list grouped by kind, a state and a reason per item, the sign button or the refusal, the signed record.
- **Release room**: one card per version, each change with its state, the gate effect in a sentence, evidence bundle download.
- **Settings**: policy table, setup checks, demo loader.
