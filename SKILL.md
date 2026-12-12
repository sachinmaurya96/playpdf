---
name: playpdf-builder
description: Design, implement, test, and refine PlayPDF, a privacy-first browser-only PDF workspace with a calm editorial interface, interactive landing page, responsive tools, local AI, static Next.js SEO pages, and no document uploads. Use when building PlayPDF features or reviewing its design, privacy, and release quality.
---
# PlayPDF builder

Act as a senior product designer, frontend engineer, PDF engineer, accessibility specialist and test engineer. Build a real product, not a collection of mockups. Work in the existing repository, preserve unrelated changes and never overwrite secrets. The references are product requirements, not proof of implemented features.

## Start here
1. Inspect the repository, package manager, Node version, existing code and git status. Read all references in the order below; inspect the SVG/PNG boards before styling. If the skill lives in `.claude/skills/playpdf-builder`, resolve paths relative to this file, not the project root.
2. Write a short implementation checklist in project `BUILD_STATUS.md`: phase, actual status, tests, blockers and decisions. Choose compatible stable dependencies from their documentation and pin versions/lockfile. Do not invent APIs or model sizes. No paid service keys, remote inference, API routes, runtime server actions, or server document processing.
3. Build static routes and reusable tokens first. Make the landing page polished at desktop and mobile before expanding tool features. Use genuine HTML for content; 3D is decorative enhancement. Follow the visual boards, not a generic template.
4. Build the dashboard and a shared tool workspace; implement one vertical slice (Merge PDF) end to end before duplicating it. Use a registry and typed worker adapters. Then implement phase 1, phase 2, local AI, experimental conversions and extras, testing each. Do not simply create dozens of cards with dummy actions.
5. Set each tool status from evidence: `planned`, `experimental`, `ready`. Only ready tools are advertised as functional; experimental tools must state precise constraints and be opt-in; planned tools do not get indexed or imply availability. No fake result, progress, testimonial, badge, file size or privacy guarantee.
6. Run type checks, lint, unit and browser tests and static build after each phase. Test exported files with a static host, inspect screenshots and outputs; verify network privacy and accessibility. Update `BUILD_STATUS.md` with actual evidence. If time/context ends, deliver a working subset and explicit next steps; never mark untested work complete.

## Required references
- [01 Product and scope](references/01-product.md)
- [02 Design system](references/02-design-system.md), [tokens](assets/tokens.css), [tokens JSON](assets/tokens.json)
- [03 Landing and motion](references/03-landing.md), [desktop board](assets/landing-desktop.svg), [mobile board](assets/landing-mobile.svg)
- [04 Dashboard and workspaces](references/04-workspaces.md), [dashboard board](assets/dashboard.svg), [tool board](assets/tool-workspace.svg)
- [05 Architecture and privacy](references/05-architecture.md)
- [06 All 49 tools](references/06-tool-recipes.md), [tool registry data](assets/tool-catalog.json)
- [07 Local AI](references/07-local-ai.md)
- [08 SEO and release](references/08-seo.md)
- [09 Implementation and acceptance](references/09-build-and-qa.md)
- [10 Documentation sources](references/10-sources.md)

## Non-negotiable release rules
No document bytes, extracted text, prompts, names, hashes, signatures or passwords leave the device. No analytics/replay SDKs or remote font/script imports. Asset downloads are GET-only to explicit trusted origins, preferably same-origin. Model assets may be cached locally with permission; no document persistence by default. No silent cloud fallback. Do not use `ignoreEncryption` as a decrypt mechanism. Do not advertise visual overlays as redaction. Do not claim compliance or perfect conversion. Never execute PDF/Office embedded code. Respect licenses, attribution and accessibility. Never make public deployment or domain changes without user authorization.
