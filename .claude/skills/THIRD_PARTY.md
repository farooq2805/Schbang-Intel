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
