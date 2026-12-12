# PlayPDF | Claude build kit

This is an instruction and design-reference package, not the implemented Next.js website. It defines the full 49-tool roadmap, including intentionally gated tools. It includes original, code-drawn interface boards (SVG and PNG) and machine-readable starter tokens/catalog. No model weights, dependencies, commercial artwork, or deployed service included.

## Use with Claude Code (recommended)
1. Unzip the archive. Create or open the PlayPDF project repository.
2. Copy the entire `playpdf-builder/` folder into `.claude/skills/` so the path is `.claude/skills/playpdf-builder/SKILL.md`. Keep the `references` and `assets` folders beside it. Alternatively keep it in the repository root and explicitly tell Claude to read it; don't duplicate the instruction sources.
3. Open Claude Code at the project root. Paste `MASTER_PROMPT.md` (also provided separately). Ask it to use the skill and implement in phases, beginning with the landing page and Merge PDF. The prompt is intentionally independent of a particular model version.
4. Inspect screenshots and test artifacts after each phase. Approve tradeoffs if a feature needs a license or cannot meet the local-only contract. No need to upload actual private PDFs; use generated synthetic fixtures.

For Claude.ai: where custom skills are supported, upload this ZIP (one skill directory with `SKILL.md`) or attach the references in a project. Claude Code with filesystem and browser test access is the preferred environment for actual implementation. Skill availability depends on the product configuration. The kit does not configure Claude or deploy anything automatically.

## Design choice
Paper & Pine: warm neutral backgrounds, deep ink, muted evergreen accent, clean typography, restrained motion, and a custom paper sculpture. Light-first, optional independently accessible dark theme. No neon, generic SaaS gradients or clutter. The included boards communicate composition and proportions, not pixel-perfect layouts to trace. All UI text remains real HTML.

## Contents
- `SKILL.md`: entry point and execution rules.
- `MASTER_PROMPT.md`: paste into Claude.
- `references/`: detailed specifications, implementation recipes, QA and sources.
- `assets/`: original SVG/PNG design boards, theme tokens, and a 49-entry planning registry.

Domain and brand legal availability are not verified. Engine/model support, licensing, browser performance and all tool functionality require implementation-time validation. Static hosting is needed to serve assets; no application backend or database is intended.
