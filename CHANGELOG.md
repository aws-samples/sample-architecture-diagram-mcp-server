# Changelog

All notable changes to the AWS Architecture Diagram MCP server are documented here.

## [Unreleased]

- **Rich doc-tab blocks.** A `kind: 'doc'` section can now carry, besides
  `body` / `bullets` / `code`: `stats[]` (KPI tiles), `callout` (toned note),
  `table` (columns with align/width/nowrap, cells as text, number or
  `{ text, tone, glyph, mono, bold }` pills; `caption`, `striped`, `compact`, and
  a search filter on by default above 15 rows), `images[]` (figures with caption
  and a click-to-zoom lightbox), `timeline[]`, and `progress[]` bars. Tones:
  `info`, `success`, `warn`, `danger`, `neutral`, `accent`. Sections holding a
  table, images or a timeline span the full width (`wide` overrides). A blank
  line in `body` now starts a new paragraph.
- **Animated workflow tabs.** A `typed` workflow tab honours `autoplay` and
  `stepMs`: the walkthrough plays on its own and loops, the control pill gains
  Play/Pause (Previous/Next pause it), and the active edges march (off under
  `prefers-reduced-motion`).
- **App-style sidebar for tabbed documents.** `caption.placement: 'sidebar'`
  drops the header band: the caption title and eyebrow become the sidebar brand
  (gradient tile, light/dark toggle), the rail reads "Navigation", the text and
  `Label: value` meta become a collapsible summary card at the bottom, and each
  page repeats the eyebrow above its title. Default stays `'band'`.
- **Self-contained images.** `render_from_spec` / `generate_html_diagram` read
  every local doc image through the Workspace (same sandbox as other reads) and
  inline it as a data URI, so the HTML stays one file; data URIs pass through,
  http(s) URLs are kept with a warning. Caps: 12 MB per image, 60 MB per
  document. The written `<name>.spec.json` keeps the authored paths.

## [2.5.0] — 2026-11-21

- **`diagram-core` 1.8.0: a hexagonal core.** `packages/diagram-core/src` is laid
  out as `domain/` (the pure vocabulary, schemas, typed specs, layouts — moved
  unchanged), `ports/` (`LayoutEngine`, `LayeredLayoutEngine`, `UrlState`,
  `Clipboard`, `FileSaver`, `Environment`), `application/` (layout orchestration
  over the `LayoutEngine` port with the layered fallback, the walkthrough step
  machine, the `#env` / `#page` deep links, export payloads, editor ops) and
  `adapters/` (`layout/` elk + dagre, `browser/`, `react/`), with a dependency
  rule enforced by `test/core-architecture.test.ts`. Every entry keeps its
  exports and component props (the API golden only gained names), the "source"
  export condition stays valid, and the generated pages are unchanged (HTML
  outside the bundled script, DOM per walkthrough beat, and screenshots in light
  and dark — `scripts/core-parity.mjs`).
- **`CoreHostProvider` (`/react`)**: hosts and tests can inject the ports the
  components use (URL hash, clipboard, downloads, reduced motion / fullscreen,
  the layout engines); without a provider the components use the browser
  adapters and ELK/dagre as before. New additive exports: the port types, the
  use cases (`createCompoundLayout`, `reduceWalkStep`, `createCostEnvLink`,
  `shareCardLayout`, …) on `.`, the engines (`elkLayoutEngine`,
  `dagreLayeredEngine`, `dagreLayoutEngine`) on `/layout-engine`, and
  `CoreHostProvider`, `useCoreHost`, `useCompoundLayout` and the browser adapters
  on `/react`.
- **Tests:** unit tests for every domain module and all 15 typed specs, the
  application with fake ports, one `LayoutEngine` contract suite run against
  the elk and dagre adapters and an in-memory fake, the browser adapters, and
  React components with injected ports (server-rendered, and in headless
  Chromium when Playwright is available).

## [2.4.0] — 2026-11-21

- **The server is TypeScript, in a hexagonal layout** (`server/`: domain →
  application use cases → inbound/outbound adapters → composition roots; strict
  mode, `erasableSyntaxOnly`, one import convention — see
  [docs/architecture.md](docs/architecture.md)). `lib/` is gone: the server ships
  as an esbuild bundle in `dist/server/` (committed; the core inside it) and the
  root `mcp-server.js` is a two-line shim to it, so existing client configs, git
  installs and the npm package keep working without a build step. The 57 tools,
  their input schemas, their result text (golden-tested), the CLI (commands,
  flags, output, exit codes) and `exports["./render"]` are unchanged;
  `./render` also exports `generateSequenceHtml` / `generateFlowHtml`, and
  `./service-registry.json` now resolves to `server/assets/`.
- **HTTP mode: a sandboxed output folder.** In streamable-HTTP mode (Amazon
  Bedrock AgentCore Runtime) every path a call names — outputs, diagrams and
  specs it reads, layout CSS and images — is confined to `MCP_OUTPUT_DIR`
  (default: the working directory; `/tmp/diagrams` in the image). Absolute
  paths outside it, `..` traversal and symlinks that escape it are rejected
  with a clean tool error. stdio and the CLI are unchanged (any path).
- **HTTP mode: a result embeds only what the call wrote.** Use cases report
  the files they wrote, and only those are attached (before, sidecar names were
  guessed from `outputPath`, so an unrelated `<name>.drawio` next to it could be
  attached). Media from `render_diagram_media` is now attached too (PNG/GIF as
  base64 blobs, SVG as text). HTTP mode no longer creates an MCP server that is
  never connected.
- **`registerTool` / `registerResource`** replace the deprecated `tool()` /
  `resource()` registrations; `tools/list` and `resources/list` are unchanged.
- **Dependencies:** hono 4.13.19 / @hono/node-server 2.1.11 (GHSA-qv5m-9pm6-hqp3,
  GHSA-jpvv-r467-5p4w; 97d7d42).
- **`diagram-core` 1.7.0:** the core is strict TypeScript with a typed public
  surface (`.`, `/typed`, `/layout-engine`, `/react`, `/typed-react`) and a
  `"source"` export condition that points those entries at the TypeScript
  sources (used for type-checking, the tests and the server bundle).
- **Build and CI:** `npm run build:server`, `npm run build:inline`;
  `npm run typecheck` covers the core, the server and the standalone app; CI
  also checks that `dist/server/`, the inlined core scripts and `schema/` match
  their sources.
- Writing an output file creates its missing parent folders (before, only
  `render_from_spec` / `render` did; the other tools failed with ENOENT).

## [2.3.0] — 2026-10-31

- **Icon catalogs and resolver in the core** (`diagram-core` 1.6.0):
  `SERVICE_ICONS`, `SHAPE_ICONS`, `iconForService`, `iconForShape`,
  `withServiceIcon`, `iconFilterKind`. `lib/service-icons.json` and
  `lib/shape-icons.json` move into the core as data; the MCP keeps only the
  fuzzy layer over the icon files on disk. `LiveDiagram`, `SequencePlayer` and
  `FlowPlayer` fill a missing `icon` from `service`, so a host no longer has to.
- **Document schemas in the core**: `diagramSchema`/`validateDiagram`
  (architecture) and `sequenceDocSchema`/`validateSequence` (UML sequence) —
  JSON Schema + dependency-free validators with referential integrity. A new
  test keeps them in step with the MCP's zod tool schemas; it found and fixed
  two gaps: the MCP now accepts `fragments[].tone` (the player already drew it),
  and the core schema accepts `{ en, pt }` text where the MCP does.
- **Canvas theme in the core**: `DIAGRAM_THEME` + `diagramThemeCss()` /
  `diagramBaseCss()` — the light/dark tokens of `LiveDiagram` (the MCP's HTML
  and the slides host each kept their own copy).
- **Fix: `Icon` no longer inverts colored `Res_*` glyphs in dark mode** (only
  the navy ones without a `*_Dark` sibling, `MONO_INVERT_RES`); it also swaps
  pathed diagram icons and host-listed logos (`brandDarkVariants`) and takes
  named sizes (`sizes`) — the slides deck's Icon is now a wrapper around it.
- **Accessible descriptions**: `describeArchitecture` / `describeSequence`
  (en/pt/es, i18n text); `LiveDiagram` and `SequencePlayer` render as a figure
  described by a visually hidden summary (`describe={false}` to opt out).
- **One inline mini-markdown grammar**: `parseInline` / `inlineHtml` /
  `safeHref` (`**` / `__` bold, `*` / `_` italic at word boundaries,
  `` `code` ``, links through `safeHref`, linear on hostile input). The card
  text, the flow player and the slides deck's RichText and blog text all parse
  with it; each keeps its own styling.

## [2.2.2] — 2026-10-31

- **Fix: the installed MCP starts.** Run through `npx` or from a release
  tarball, the server crashed with `ERR_MODULE_NOT_FOUND` for
  `@aws-sample-live-diagram/core` (only present in a clone's workspace). The
  runtime now imports the core's sources by path, ships them all in `files`,
  and `dagre` (pulled by the shared layout engine) moved to `dependencies`. A
  test walks the runtime's imports so this cannot regress.
- **Fix** — `serverInfo.version` is read from `package.json` (it said 2.1.0);
  the plugin and marketplace manifests were still at 2.1.3. A test keeps them
  in sync with the package.

## [2.2.1] — 2026-10-30

- **One sequence layout.** `diagram-core` 1.5.0 exports `layoutSequence` (pure):
  the React `SequencePlayer` and the self-contained sequence HTML player both
  lay out from it (the generator inlines it, as it already does for the flow
  layout). Output is unchanged — the SVG is identical element for element.
- **Examples** — the account-vend sequence example and two code comments no
  longer name a customer environment.

## [2.2.0] — 2026-10-30

- **Typed diagrams in the core and in the MCP's HTML.** The 15 typed diagram
  kinds (ER, Gantt, swimlane, tree, timeline, Kanban, journey, quadrant, Venn,
  layers, fishbone, Wardley, flywheel, UML class, and the new decision
  `workflow`) move into `diagram-core` 1.4.0: specs, validator and registry in
  `./typed` (pure, also exportable as JSON contracts for a server-side
  validator) and the SVG views in `./typed-react`. A multi-tab document gains
  `kind: "typed"` tabs (`diagram: { kind, … }`), validated with the same specs
  before rendering.
- **Fix** — the sequence player sets its own text color (it inherited the
  host's, unreadable on a light card inside a dark page); flow and sequence
  players keep a `.light` / `.force-light` island light inside a dark page.

## [2.1.4] — 2026-10-30

- **`diagram-core` 1.3.0 — the players move into the core.** `FlowPlayer`
  (workflow / data-flow / lifecycle) and `SequencePlayer` (UML sequence) are now
  core React components, alongside `LiveDiagram`. The MCP's sequence tab renders
  with `SequencePlayer`; apps (e.g. a slides deck) import both directly, so a
  flow or sequence reads exactly as in the MCP's HTML.
- **One layout, one palette.** The flow layout (`layoutFlow`), the player
  palette (`PLAYER_TONES`, `DIAGRAM_TONES`) and light/dark tokens
  (`PLAYER_THEME`, `playerThemeCss`) live in the core; the self-contained flow
  and sequence HTML players inline them instead of carrying copies. Edge labels
  sit at the arc-length midpoint in both renderers. Also new: `AWS_ORANGE`,
  `STATUS_COLORS`, and the UI chrome strings (`UI_STRINGS`, `makeUi`).
- **Build** — one file per core entry (no hashed chunks); the pure vocabulary
  is bundled once, in `dist/index.js`. `packages/diagram-core/dist/` is no longer
  committed: `npm test` and `build:standalone` build it first, and the release
  workflow builds it before `npm pack`.
- **Fix** — the dagre fallback layout emitted nested groups innermost-first,
  so an outer container was drawn over its inner ones.
- **Types** — optional component props are typed optional; `npm run typecheck`
  runs in CI.
- **Cleanup** — removed the pre-core copies under `src/components/` and
  `src/lib/` (codegen, codeview, drawio/PNG export, compound layout, tone/group
  shims) and the tests that only exercised them; the group and membership tests
  now run against the core.

## [2.1.3] — 2026-10-30

- The shared render package is renamed `@aws-live-diagram/core` →
  `@aws-sample-live-diagram/core` (same entry points: `.`, `./react`,
  `./layout-engine`).
- `diagram-core` 1.2.0 is attached to each GitHub Release as an npm tarball
  (`aws-sample-live-diagram-core-<version>.tgz` + `.sha256`), so apps can depend on a
  pinned release URL instead of vendoring `dist/`.
- `diagram-core`: `stepLayout: "below"` stacks the walkthrough card under the
  canvas. The `attached` and `below` layouts keep step zoom and refit whenever
  the canvas box changes, so the focused nodes are no longer clipped behind
  the card track.

## [2.1.2] — 2026-10-30

- **Security** — dependency advisories cleared: `@modelcontextprotocol/sdk`
  1.32.2, `zod` 4 (memory exhaustion on oversized collections), `hono`,
  `proxy-addr`, `body-parser`, `qs`, `fast-uri`, `ip-address`, `vite`,
  `source-map-js` and `vitest`. `npm audit` reports 0 vulnerabilities. The tool
  schemas move to the two-argument `z.record(key, value)` form that zod 4 requires.
- **Fix** — `setup_icons` / `scripts/fetch-icons.sh` find the renamed AWS icon
  package (`Icon-package_<date>.zip`), gain `--latest` to download it, and refresh
  a stale shared icon cache.
- **Hardening** — the bullet lead split (`Lead — detail`), the caption stat split
  (`Label: value`) and the inline-markdown link pattern no longer backtrack
  quadratically on long author text (CodeQL `js/polynomial-redos`); icon `src`
  values are escaped in the flow and sequence players and limited to inlined
  `data:image/` or same-origin paths in the React renderer (`js/xss-through-dom`).

## [2.1.1] — 2026-09-28

- The doc tab gets a document layout and the walkthrough a sidebar.
- Long names and pills read in full; the author can pick the pill side.
- **Fix** — the icon for Users and the other external actors resolves.

## [2.1.0] — 2026-09-28

- Optional `caption` header band so a diagram explains itself when opened cold.
- Icons install once per machine into the shared `~/.aws-architecture-icons`.
- Ships the skill, Claude Code plugin and marketplace manifests.

- **Multi-tab documents** — `generate_html_diagram` accepts `sequence` (shortcut) or
  an explicit `tabs[]`, turning the single self-contained HTML into a small document
  with a tab rail (Architecture / Sequence / free-form doc tabs), modeled on the
  cost-calculator app chrome. Tabs deep-link through the URL hash; with fewer than
  two tabs the output is byte-for-byte the previous single-canvas diagram.
- **The sequence tab IS the published player** — the multi-tab document reuses the
  standalone sequence renderer (`lib/sequence-template.html`) as a faithful React
  port, so `sequence` takes exactly the schema `generate_sequence_diagram` validates
  (`lib/sequence-schemas.js`): discriminated `events[]` (`message` | `note`, each with
  a stable `id`), a separate id-anchored `fragments[]`
  (`alt`/`opt`/`loop`/`par`/`break`/`critical`/`ref`/`neg`/`assert` + `dividers`),
  participant `groups[]`, auto or explicit activation bars, UML
  create/destroy/found/lost, and narration cards with `tone`/`badge`/`code` and
  structured `proof` links. A flow authored as a standalone file embeds unchanged.
- The embedded player keeps the full standalone chrome: per-step camera framing,
  pinned headers, participant search, zoom/pan, and PNG / SVG export (the SVG export un-scopes its CSS and pins the theme tokens so the file
  renders on its own).
- New draft tools `diagram_add_sequence` and `diagram_add_doc_tab`; participant and
  tab icons are inlined as data-URIs like every other icon.
- **Fix** — `export_pricing_json` referenced an out-of-scope `readFileSync` and threw
  on every call; the import is consolidated and the tool now works end to end. It also
  guards a missing file and passes `region` into each estimate line.
- Pricing handoff confirmed on the **AWS Pricing Calculator MCP**
  (`sample-aws-pricing-calculator-mcp`), which needs no AWS credentials; the browser
  payload now also emits `build_estimate` before `export_estimate`.

## [2.0.0]

- **Interactive HTML diagrams** — self-contained single file (React Flow), icons
  inlined as base64 so it works from `file://` and as an email attachment.
- **Data-driven containers** — declare arbitrary groups (`vpc`, `region`,
  `account`, `availability-zone`, `auto-scaling-group`, `on-premises`, …) with
  any nesting depth; models multi-VPC, multi-account, and hybrid architectures.
  Falls back to a derived single-VPC tree from each service's `subnet`.
- **Three layouts** — top-bottom, left-right, and radial (hub-and-spoke).
- **Architecture rationale** — attach ADRs (context/decision/consequences) and
  AWS Well-Architected pillar notes; shown in a Decisions panel and woven into
  the IaC handoff.
- **Typed connections** — `network` / `iam` / `event` / `data`, each styled
  distinctly; per-service `role` shown on click.
- **Flow execution** — play/step through ordered steps with speed control.
- **Exports** — PNG and editable `.drawio` from the browser; IaC handoff to the
  AWS IaC MCP and pricing handoff to the AWS Pricing Calculator MCP.
- **Icon resolution** — 347 AWS services mapped to official icons by name; icons
  are fetched at setup (not bundled — AWS Architecture Icons Terms of Use).
- 57 unit tests; CI on Node 18/20.
