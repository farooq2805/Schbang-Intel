# Third-party design skills

Installed as-is from their upstream repositories on 22 Dec 2026. Each keeps its own licence.

| Skill | Source | Commit | Licence |
|---|---|---|---|
| hallmark | https://github.com/Nutlope/hallmark (`skills/hallmark`) | 04977e1 | MIT |
| impeccable | https://github.com/pbakaus/impeccable (`.claude/skills/impeccable`) | 863e10a | Apache-2.0 |
| ui-ux-pro-max | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill (`.claude/skills/ui-ux-pro-max`) | 08bf7cb | MIT |

Notes:
- `impeccable/scripts/impeccable` may download its engine binary from the project's GitHub releases on first use (checksum-verified).
- `hallmark/scripts/imagegen.mjs` calls Together AI only if a `TOGETHER_API_KEY` is set; nothing else here calls the network.

## Copy, strategy and web-interface skills (added 22 Dec 2026)

Vetted before install (read in full; evals/ not installed). Each skill folder holds its upstream licence as `LICENSE`.

| Skill | Source | Commit | Licence | Local changes |
|---|---|---|---|---|
| copywriting | https://github.com/coreyhaines31/marketingskills (`skills/copywriting`) | 52e78c716af775e50b80f72025413872aa0b09b5 | MIT | none |
| copy-editing | https://github.com/coreyhaines31/marketingskills (`skills/copy-editing`) | 52e78c716af775e50b80f72025413872aa0b09b5 | MIT | none |
| marketing-psychology | https://github.com/coreyhaines31/marketingskills (`skills/marketing-psychology`) | 52e78c716af775e50b80f72025413872aa0b09b5 | MIT | none |
| product-marketing | https://github.com/coreyhaines31/marketingskills (`skills/product-marketing`) | 52e78c716af775e50b80f72025413872aa0b09b5 | MIT | none |
| competitor-profiling | https://github.com/coreyhaines31/marketingskills (`skills/competitor-profiling`) | 52e78c716af775e50b80f72025413872aa0b09b5 | MIT | Removed scraping / SEO-API steps and `references/tool-reference.md` (Firecrawl, DataForSEO, Ubersuggest, WebFetch); template labels point at project data |
| frontend-design | https://github.com/anthropics/skills (`skills/frontend-design`) | c82f95bc9d46711013adb11f692bcd915f559ce0 | Apache-2.0 | `LICENSE.txt` copied as `LICENSE` |
| web-design-guidelines | https://github.com/vercel-labs/agent-skills (`skills/web-design-guidelines`) | 18e8440f8e9eebe072fe1617bf19af957e942a97 | MIT (declared in README; no upstream licence file) | Removed the "Updating the Guidelines" network refresh steps; `references/command.md` unchanged (SHA-256 d246b026…0234 matches upstream pin) |

None of these call the network or run scripts.

## Systems and logical thinking (added 23 Dec 2026)
- systems-thinking-leverage: MIT, Copyright (c) 2025-2026 Kushal D'Souza, github.com/lyndonkl/claude@7fbde7f
- apply-mece, apply-insight-synthesis, apply-seven-step-problem-solving, design-issue-tree, apply-pyramid-principle: MIT, Copyright (c) 2026 Jeffrey Tse, github.com/jeffreytse/grimoire-core@425df8f
