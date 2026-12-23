// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Single source of truth for the interactive-HTML diagram input shape. Both the
// MCP tools (generate_html_diagram + the diagram_add_* builders) and the local
// example generators (gen-*.mjs) import these Zod schemas, so anything a script
// builds is validated against the EXACT same contract the API exposes — no field
// can drift into the renderer without also being part of the public schema.
import { z } from "zod";
import { layoutRefSchema } from "./layout.ts";
import { specDataSchema, specMetricsSchema } from "./app.ts";
// The UML sequence shape is owned by the sequence player's own schema module;
// the `sequence` tab embeds it verbatim (see sequenceSchema below).
import {
  participantSchema as seqParticipantSchema,
  eventSchema as seqEventSchema,
  fragmentSchema as seqFragmentSchema,
  groupSchema as seqGroupSchema,
} from "./sequence.ts";

// Author-facing text is either a plain string OR a per-language map
// { en: '…', pt: '…' } (used when `languages` offers a toolbar switch). The
// renderer resolves it via tr(); encoding the union here keeps the schema honest
// about what the tools actually accept.
export const langText = z.union([z.string(), z.record(z.string(), z.string())]);

// An external link the viewer opens (cost estimate). http(s) only, so a
// `javascript:` or `data:` URL can never reach an href in the generated page.
export const httpUrl = z.string().regex(/^https?:\/\/\S+$/i, "must be an http(s) URL");

// A bullet is a plain string OR a styled object. Reused for step + section bullets.
export const bulletSchema = z.union([
  langText,
  z.object({
    text: langText.describe("Bullet body text."),
    strong: langText.optional().describe("Bold lead rendered before the text (e.g. a term being defined). If omitted, a 'Lead — rest' / 'Lead: rest' prefix in `text` is auto-bolded."),
    color: z.string().optional().describe("Hex colour for this bullet's marker + lead (overrides the card tone)."),
    icon: z.string().optional().describe("Icon reference used as the bullet marker (replaces the dot)."),
    glyph: z.string().optional().describe("Single-char marker instead of the dot: '✓' (green), '✕' (red), '≈'/'△' (amber), '→', etc."),
  }),
]);

// Reusable piece schemas — shared by the one-shot generate_html_diagram tool and
// the incremental diagram_add_* builder tools so both speak the exact same shape.
export const toneEnum = z.enum(["accent", "info", "success", "warn", "danger", "neutral", "survive", "degrade", "severed"]);

export const serviceSchema = z.object({
  id: z.string(),
  service: langText.describe("Canonical AWS service name — THIS DRIVES ICON RESOLUTION, so keep it a clean service name, NOT a free-text label. Use the official full name (e.g. 'Amazon Simple Storage Service', 'Amazon SageMaker', 'NAT Gateway'); short forms ('Amazon S3', 'Amazon EC2') are fine. Do NOT bury it in prose or a component nickname ('Frontend Next.js (ECS Fargate)', 'aigov_lexml_v2 runtime') — that fails to resolve and the node renders as a bare initial. Put the human-readable name in `label` and the description in `role`. For non-AWS/self-hosted components with no AWS icon (vLLM, a model, a 3rd-party app), pass an explicit `icon` (e.g. 'tech-icons/x.svg'). Every node must be labeled."),
  // Optional: the interactive HTML path resolves icons from `service` (or an
  // explicit `icon`), and AGENTS.md tells agents not to guess shape names — but a
  // valid AWS4 shape is still honoured as an icon fallback for free-text names.
  shape: z.string().optional().describe("Optional AWS4 shape name (see list_shapes). Only used as an icon fallback when `service` is free text; the .drawio tools are the ones that really key off shapes."),
  icon: z.string().optional().describe("Explicit icon reference — overrides name-based resolution. Bare name resolves under icons/ (e.g. 'Arch_Amazon-RDS_48.png'), prefixed path used as-is (e.g. 'aws-icons/custom.svg', 'tech-icons/postgresql.svg'). Set this whenever `service` is free-text or non-AWS so the node still gets a real icon instead of an initial. Call resolve_icon to discover valid names/filenames."),
  category: z.enum(["compute", "storage", "database", "networking", "security", "integration", "analytics", "ai", "management", "general"]),
  label: langText.optional().describe("Short human-readable display name shown under the node icon (e.g. 'Frontend Next.js', 'Runtime LexML'). Use this for the friendly/custom name so `service` can stay a clean, icon-resolvable AWS service name. Falls back to `service` when omitted."),
  role: langText.optional().describe("What this component DOES (the WHY). Shown as the description when the user CLICKS the node to open its detail modal. E.g. 'Authenticates API consumers via JWT', 'Stores order data with single-digit-ms reads'."),
  parentId: z.string().optional().describe("ID of the group this service belongs to (from the top-level `groups`). Enables arbitrary nesting: multi-VPC, AZs, accounts, on-prem. Takes precedence over `subnet`."),
  subnet: z.enum(["public", "private"]).optional().describe("Shortcut for single-VPC diagrams: auto-nests under AWS Cloud → VPC → public/private subnet when `groups` is not provided."),
  external: z.boolean().optional(),
  isApi: z.boolean().optional(),
  pill: langText.optional().describe("Short qualifier badge on the node (e.g. 'On-premises', 'In-Region', 'privado', 'GPU'). By default it renders beside the label; set `pillOverlay:true` to anchor it as a colored tag at the top edge of the node card (con18 style)."),
  pillOverlay: z.boolean().optional().describe("When true, the node's `pill` is drawn as a colored overlay tag inlaid in the top edge of the node card (like the 'On-premises'/'In-Region' badges), instead of inline next to the label."),
  pillSide: z.enum(["left", "right"]).optional().describe("Which end of the top edge the overlay pill sits on (only with `pillOverlay:true`). Default 'left'. Use 'right' to keep the node's tag clear of the tag on the container it sits in."),
  // Per-node detail modal content. Everything here is editable per service and
  // shown when the user clicks the node: role (above) + these key/value sections.
  config: z.object({
    iac: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe("Configuration rows shown under 'Configuração (IaC)' in the node modal: e.g. { instanceClass: 'db.m7g.xlarge', engine: 'PostgreSQL 15.2', storage: '45 GB gp3' }."),
    pricing: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe("Rows shown under 'Custo / dimensionamento' in the node modal: e.g. { replicas: 2, 'vCPU': 4, 'RAM': '16 GB', 'est. mensal': 'USD 320' }."),
    pricingByEnv: z.record(z.string(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))).optional().describe("Cost/sizing rows per environment of `costs` ({ prod: {…}, poc: {…} }): the node modal shows the selected environment's rows (falling back to `pricing`)."),
    label: langText.optional().describe("Short display label shown under the node icon (in the diagram, not the modal)."),
  }).optional().describe("Per-node detail-modal content (clicking the node opens it) + IaC/pricing handoff. Freely editable per service."),
});

export const connectionSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: langText.optional().describe("Short label rendered as a pill on the edge (e.g. a port/protocol like '5432' or 'HTTPS 443')."),
  type: z.enum(["network", "iam", "event", "data"]).optional().describe("Connection semantics, styled distinctly: network (solid), iam (dashed, auth/permission), event (dotted, async/pub-sub), data (solid, read/write)."),
  bidirectional: z.boolean().optional().describe("Draw an arrowhead at BOTH ends (e.g. sync replication, peering, request/response). Default false = single arrow source→target."),
  dashed: z.boolean().optional(),
});

export const groupSchema = z.object({
  id: z.string().describe("Group id referenced by services' parentId and by child groups' parent."),
  label: langText.describe("Display label, e.g. 'VPC A', 'us-east-1a', 'Prod Account'."),
  parent: z.string().optional().describe("Parent group id for nesting (arbitrary depth)."),
  variant: z.enum(["aws-cloud", "region", "vpc", "public-subnet", "private-subnet", "availability-zone", "account", "organization", "auto-scaling-group", "group", "corporate-data-center", "on-premises"]).optional().describe("Container type → official AWS group icon + color."),
  icon: z.string().optional().describe("Override the container's header glyph with a specific icon reference (e.g. 'Res_Amazon-Elastic-Kubernetes-Service_EKS-on-Outposts_48.png' to badge an 'EKS Cluster' group). Pass 'none' to show the label only (logical sub-groups like a Kubernetes namespace)."),
  pill: langText.optional().describe("Small secondary label rendered as a pill in the group header, beside the title (e.g. an instance type 'ml.g6.24xlarge', a count '4x L40S', or a status 'privado'). Use for the sidecar/qualifier that shouldn't crowd the main label."),
  pillOverlay: z.boolean().optional().describe("When true, the group's `pill` is drawn as a solid colored tag inlaid in the container's top border line (con18 style), instead of inline in the header row. Good for an instance type badge on an instance-group container."),
  pillSide: z.enum(["left", "right"]).optional().describe("Which end of the top border the overlay pill sits on (only with `pillOverlay:true`). Default 'right', because the header (icon + label) owns the top-left corner; use 'left' on a wide container with a short label, or to stop two nested containers stacking their tags on the same corner."),
});

// One estimate link (e.g. an AWS Pricing Calculator share URL) of `costs`.
export const costEntrySchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/, "letters, digits, _ . -"),
  env: z.string().max(40).optional().describe("Environment / scenario tag, e.g. 'prod', 'poc', 'dr'."),
  label: langText.describe("Button / pill / menu label, e.g. 'Production estimate'."),
  url: httpUrl,
  default: z.boolean().optional().describe("The estimate the page opens on (at most one)."),
}).strict();

// One file of a multi-file code panel on a walkthrough beat.
export const codeBlockSchema = z.object({
  id: z.string().max(60).optional(),
  label: langText.describe("File name or title on the block header, e.g. 'eks.tf'."),
  lang: z.string().max(30).optional().describe("Language tag on the header (default: from the label's extension)."),
  code: langText.describe("The file content (whitespace preserved)."),
  collapsed: z.boolean().optional().describe("Start collapsed (default: only the first block starts open)."),
  maxLines: z.number().int().min(3).max(500).optional().describe("Lines shown before 'Show more' (default 20, or the layout's stepCard.code maxLines)."),
}).strict();

export const stepSchema = z.object({
  tone: toneEnum.optional().describe("Named accent for this beat's highlight: accent (orange, default), info (blue), success (green), warn (amber), danger (red), neutral (slate). Resilience aliases survive/degrade/severed still work."),
  color: z.string().optional().describe("Arbitrary hex accent (e.g. '#8C4FFF') overriding `tone` for this beat's card + highlights."),
  cardSide: z.enum(["left", "right", "top", "full"]).optional().describe("Where the overlay card sits: right (default), left, top (flows above the canvas), or full (centered full-page modal with a dimmed backdrop — good for an intro/overview beat)."),
  nodes: z.array(z.string()).optional().describe("Service ids highlighted (tinted) in this beat."),
  edges: z.array(z.string()).optional().describe("Connection ids highlighted in this beat."),
  groups: z.array(z.string()).optional().describe("Group ids tinted (border+glow) in this beat."),
  tones: z.record(z.string(), toneEnum).optional().describe("Per-node tone override: { nodeId: tone } — use when a beat mixes tones (e.g. one node danger, rest accent)."),
  edgeTones: z.record(z.string(), toneEnum).optional().describe("Per-edge tone override: { edgeId: tone }."),
  groupTones: z.record(z.string(), toneEnum).optional().describe("Per-group tone override: { groupId: tone }."),
  zoom: z.array(z.string()).optional().describe("Node/group ids to frame the camera on this beat (requires stepZoom). Empty array = fit the whole diagram."),
  maxZoom: z.number().optional().describe("Max zoom level when framing this beat (default 2.2). Lower it (e.g. 1.4) to keep more context visible."),
  eyebrow: langText.optional().describe("Small uppercase label above the card title, e.g. '1 · Ingress'."),
  icon: z.string().optional().describe("Icon reference shown next to the card title (same resolution as service icon)."),
  title: langText.optional().describe("Card heading for this beat."),
  body: langText.optional().describe("Card description paragraph. Supports inline markdown: **bold**, `code`, *italic*."),
  code: langText.optional().describe("A fenced code/snippet block rendered under the body in monospace (e.g. an HTTP request, a CLI command, a YAML fragment). Preserves whitespace/newlines and scrolls horizontally."),
  codeLabel: langText.optional().describe("Small uppercase label shown on the code block's header bar (e.g. 'REQUEST', 'bash', 'JumpStartModel.yaml')."),
  codeBlocks: z.array(codeBlockSchema).max(20).optional().describe("Several files on this beat, each a collapsible block with its own header (label + language), copy button and chevron, plus expand/collapse all; long blocks show the first maxLines with 'Show more'. Default: the first block open, the rest collapsed. Use instead of code/codeLabel."),
  codeSplit: z.enum(["markers"]).optional().describe("Opt-in for existing specs: split `code` at '===== name =====' lines into collapsible blocks. Without it a single code string is never split (unchanged behavior)."),
  badge: z.union([langText, z.literal(false)]).optional().describe("Override the tone badge label; false hides it (recommended for architecture walkthroughs — the eyebrow already labels the beat)."),
  bullets: z.array(bulletSchema).optional().describe("Bullet list under the body. Each item is a plain string, or a styled object {text, strong?, color?, icon?, glyph?} for richer bullets."),
  process: z.array(z.object({
    label: langText.optional().describe("Bold colored step name (e.g. 'SCT', 'DMS full load')."),
    text: langText.optional().describe("Step description."),
    color: z.string().optional().describe("Hex accent for this step's number bubble + label (e.g. '#8C4FFF'). Defaults to the beat tone."),
    ok: z.boolean().optional().describe("If true, the numbered bubble shows a ✓ instead of the number (a completed step)."),
  })).optional().describe("A numbered process list rendered as colored numbered bubbles + label + description (like a migration runbook: SCT → DMS → Cutover). Use for an ordered sequence of stages inside one card."),
  chips: z.array(z.object({
    label: langText,
    ok: z.union([z.boolean(), z.literal("warn")]).optional().describe("Status glyph: true=green ✓, false=red ✗, 'warn'=amber ≈, omit=neutral dot."),
    icon: z.string().optional().describe("Icon reference shown inside the chip."),
  })).optional().describe("Status chips row at the bottom of the card."),
  cost: z.string().max(60).optional().describe("This beat's estimate: the id of an entry in the spec's `costs`, or \"@env\" for the selected environment's estimate. Shown as the card's cost pill (with its environment tag)."),
  costUrl: httpUrl.optional().describe("Link to an external cost estimate for this beat (e.g. an AWS Pricing Calculator share URL). Renders a clickable pill on the card that opens in a new tab. Only a link — this server does not price anything. Use one estimate per sizing scenario. The first step with a costUrl also feeds the dock button when the top-level `costUrl` is omitted."),
  costLabel: langText.optional().describe("Label for this beat's cost pill (default: the localized 'Cost estimate')."),
  sections: z.array(z.object({
    title: langText.optional().describe("Section heading (uppercase accent), e.g. 'Data', 'Integrations'."),
    body: langText.optional().describe("Section paragraph."),
    bullets: z.array(bulletSchema).optional().describe("Section bullet list (same string-or-styled-object format as step bullets)."),
  })).optional().describe("Rich documentation sections (title + body + bullets each). Mainly for a full-page overview beat (cardSide:'full') that reads like a system README — scrolls if long."),
});

// ── Sequence diagram (UML) ──
// A second view of the SAME system: who talks to whom, in order. The shape is
// NOT redefined here — it is the one the standalone sequence player already
// publishes in sequence-schemas.js (participants with actor/stereotype/sub,
// messages with sync/async/reply arrows, create/destroy, found/lost, activation
// bars, badges and a narration panel; alt/opt/loop/par/… fragments with
// dividers; participant grouping boxes). Embedding it as a TAB reuses that exact
// contract so the two entry points (generate_sequence_diagram and a `sequence`
// tab) can never drift, and `title` becomes optional (the tab supplies one).
export const sequenceSchema = z.object({
  title: z.string().optional().describe("Heading above the sequence canvas (defaults to the tab's title)."),
  subtitle: z.string().optional().describe("One-line context under the title."),
  participants: z.array(seqParticipantSchema).describe("Lifeline columns, in display order (left→right)."),
  events: z.array(seqEventSchema).describe("The flow, in order (kind: 'message' | 'note'). One reveal step each."),
  fragments: z.array(seqFragmentSchema).optional().describe("alt/opt/loop/par/break/critical/ref/neg/assert boxes anchored by event ids."),
  groups: z.array(seqGroupSchema).optional().describe("Participant grouping boxes (PlantUML `box`) drawn behind the lifelines."),
  autoActivate: z.boolean().optional().describe("Auto-derive execution/activation bars (default true). Ignored when any message sets activate/deactivate."),
  autoplay: z.boolean().optional().describe("Start playing as soon as the tab opens. Default false."),
  stepMs: z.number().int().optional().describe("Default ms per step when playing (default 1300; the slider still adjusts)."),
});

// ── Tabs ──
// ── Rich blocks of a doc-tab section ──
// A doc tab carries a whole written report next to the diagram (environment,
// test results, schedule, evidence), so a section can hold more than prose:
// KPI cards, a callout, a data table, images, a timeline and progress bars.
// Images given as a local path are read and embedded as data URIs at render
// time, so the HTML stays ONE self-contained file.
const docTone = z.enum(["info", "success", "warn", "danger", "neutral", "accent"]);
const docCellSchema = z.union([
  langText,
  z.number(),
  z.object({
    text: z.union([langText, z.number()]).describe("Cell text (inline markdown: **bold**, `code`, _em_)."),
    tone: docTone.optional().describe("Colours the cell as a status pill (success = OK, warn = pending, danger = failed/blocked)."),
    glyph: z.string().max(3).optional().describe("Single-char marker before the text, e.g. '✓', '✕', '△'."),
    mono: z.boolean().optional().describe("Monospace text (ids, versions, paths)."),
    bold: z.boolean().optional(),
  }),
]);
export const docTableSchema = z.object({
  columns: z.array(z.union([
    langText,
    z.object({
      label: langText,
      align: z.enum(["left", "center", "right"]).optional(),
      width: z.string().optional().describe("CSS width of the column, e.g. '120px' or '30%'."),
      nowrap: z.boolean().optional().describe("Keep the column on one line (dates, ids)."),
    }),
  ])).min(1).max(20).describe("Header cells: a label, or { label, align?, width?, nowrap? }."),
  rows: z.array(z.array(docCellSchema)).max(2000).describe("Body rows; each row is an array of cells aligned to `columns`."),
  caption: langText.optional().describe("Small caption under the table."),
  striped: z.boolean().optional().describe("Zebra rows (default true)."),
  compact: z.boolean().optional().describe("Denser rows for long registers."),
  filter: z.boolean().optional().describe("Show a search box that filters the rows (default: on when there are more than 15 rows)."),
});
export const docImageSchema = z.object({
  src: z.string().min(1).describe("Image source. A local path (relative to the output/spec folder, or absolute) is read and EMBEDDED as a data URI so the HTML stays self-contained; a data:image/… URI is kept; an https URL is kept as a link (not embedded, needs network). png, jpg, gif, webp or svg."),
  alt: langText.optional(),
  caption: langText.optional().describe("Caption under the image."),
  width: z.string().optional().describe("CSS max width of the image, e.g. '640px' or '50%'. Default: the section width."),
});
export const docStatSchema = z.object({
  label: langText.describe("What the number is (e.g. 'Atividades concluídas')."),
  value: z.union([langText, z.number()]).describe("The figure (e.g. '17/45', '37 %', '937k')."),
  sub: langText.optional().describe("Small line under the value (e.g. 'até 23/12')."),
  tone: docTone.optional(),
});
export const docTimelineItemSchema = z.object({
  date: langText.describe("Date or period label (e.g. '21–22/01')."),
  title: langText,
  text: langText.optional(),
  tone: docTone.optional().describe("success = done, accent = current, neutral = planned, danger = blocked."),
});
export const docProgressSchema = z.object({
  label: langText,
  value: z.number().min(0).describe("Current amount (e.g. 17)."),
  max: z.number().positive().optional().describe("Total (default 100, i.e. value is a percentage)."),
  tone: docTone.optional(),
});
export const docSectionSchema = z.object({
  title: langText.optional(),
  badge: langText.optional().describe("Short status chip next to the section title (e.g. 'Aprovada', 'Trade-off', 'Requer revisão')."),
  body: langText.optional().describe("Paragraphs (blank line = new paragraph; inline markdown)."),
  bullets: z.array(bulletSchema).optional(),
  code: langText.optional(),
  codeLabel: langText.optional(),
  stats: z.array(docStatSchema).max(12).optional().describe("KPI cards in a row (value large, label and sub small)."),
  callout: z.object({
    tone: docTone.optional().describe("info (default), success, warn, danger, neutral, accent."),
    title: langText.optional(),
    text: langText,
  }).optional().describe("Highlighted note box (decision, risk, pending item)."),
  table: docTableSchema.optional().describe("A data table (test results, inventory, schedule, register). Sections with a table span the full width."),
  images: z.array(docImageSchema).max(40).optional().describe("Screenshots, figures or evidence; local files are embedded. Click opens the image full screen."),
  timeline: z.array(docTimelineItemSchema).max(60).optional().describe("Vertical timeline of dated milestones."),
  progress: z.array(docProgressSchema).max(30).optional().describe("Labelled progress bars (e.g. activities done per workstream)."),
  wide: z.boolean().optional().describe("Span the full width of the document (default: true when the section has a table, images or a timeline)."),
});

// Multi-view template: the generated HTML gets a tab rail (same chrome idea as
// the cost-calculator app) so ONE self-contained file can carry the architecture,
// its UML sequence and prose sections instead of shipping three files.
export const tabSchema = z.object({
  id: z.string().describe("Tab id (also the URL hash slug unless `slug` is set)."),
  label: langText.optional().describe("Tab button text. Defaults to a bilingual built-in per kind ('Architecture'/'Arquitetura', 'Sequence'/'Sequência')."),
  kind: z.enum(["architecture", "sequence", "doc", "typed"]).describe("architecture = the live diagram (exactly one tab may use it); sequence = the animated UML sequence (requires `sequence`); doc = prose sections; typed = a typed diagram (requires `diagram`)."),
  icon: z.string().optional().describe("Icon reference for the tab button; falls back to a built-in glyph per kind."),
  slug: z.string().optional().describe("URL hash for deep-linking this tab (default: the id)."),
  title: langText.optional().describe("Heading shown at the top of this tab's panel (doc/sequence)."),
  subtitle: langText.optional(),
  sequence: sequenceSchema.optional().describe("Required when kind='sequence'."),
  diagram: z.object({ kind: z.string() }).passthrough().optional().describe("Required when kind='typed': a typed diagram document — { kind, title?, … } with kind one of er, gantt, swimlane, tree, timeline, kanban, journey, quadrant, venn, layers, fishbone, wardley, flywheel, class, workflow. Each kind's fields follow its spec in @aws-sample-live-diagram/core (packages/diagram-core/src/domain/typed/<kind>.ts); the body is validated before rendering."),
  sections: z.array(docSectionSchema).optional().describe("Content when kind='doc' — rendered as a document: a masthead plus one numbered card per section (title + optional badge + body + bullets + code, and the richer blocks: stats, callout, table, images, timeline, progress)."),
});

// Optional header band above the canvas. A diagram opened cold (an email
// attachment, a wiki link) otherwise gives the reader nodes and arrows with no
// framing — the title lives only in the small floating dock.
export const captionSchema = z.union([
  langText.describe("Shorthand: just the description paragraph."),
  z.object({
    eyebrow: langText.optional().describe("Small uppercase label above the headline, in AWS orange (e.g. 'Arquitetura alvo', 'Reference architecture', 'RFP anexo II')."),
    title: langText.optional().describe("Headline shown above the description (e.g. 'Portal do Cidadão — target architecture')."),
    text: langText.optional().describe("One paragraph saying what this diagram shows and for whom."),
    meta: z.array(langText).optional().describe("Small dot-separated facts under the text: version, date, environment, author, ticket."),
    placement: z.enum(["band", "sidebar"]).optional().describe("Tabbed documents only. 'band' (default): header band above the tab rail. 'sidebar': app-style shell — title and eyebrow become the sidebar brand, text and meta a summary card at the bottom of the sidebar, and each page repeats the eyebrow above its own title."),
  }),
]);

// Full input to generate_html_diagram — the composite the one-shot tool validates
// and the local generators parse before calling generateHtml().
export const htmlDiagramInputSchema = z.object({
  title: langText,
  subtitle: langText.optional(),
  caption: captionSchema.optional().describe("Optional header band above the canvas describing what the diagram is. Omit for the bare canvas."),
  services: z.array(serviceSchema),
  connections: z.array(connectionSchema),
  groups: z.array(groupSchema).optional().describe("Explicit containers for arbitrary topologies. When omitted, a single AWS Cloud → VPC → public/private subnet tree is derived from each service's `subnet`."),
  direction: z.enum(["LR", "TB"]).optional().describe("Layout flow direction: LR (left→right, default) or TB (top→bottom)."),
  lang: z.string().optional().describe("Language the content is authored in (ISO 639-1, e.g. 'en', 'pt', 'es'). Default 'en'. The UI chrome (modal headings, tooltips) adapts to it."),
  languages: z.array(z.string()).optional().describe("Offer a language switch in the toolbar. List every language you provide text for — ANY ISO 639-1 code works, not just en/pt (e.g. ['en','es','ja','fr']). When set with >1 entry, ALL author text fields (title, subtitle, service/role, group label, step title/eyebrow/body/badge, bullets, chips, sections) may be a per-language map { en: '…', ja: '…' } instead of a plain string, and the toolbar lets the viewer switch. Omit for single-language diagrams."),
  uiStrings: z.record(z.string(), z.record(z.string(), z.string())).optional().describe("Localize the built-in UI chrome (toolbar tooltips + node-modal headings) for languages beyond the built-in en/pt/es — keyed by UI key then language, e.g. { cost: { ja: '料金見積もり' }, restart: { ja: 'ウォークスルーを再開' }, theme: { ja: 'テーマ切替' } }. Keys: iac, pricing, architecture, restart, play, pause, theme, collapse, expand, language, cost. Any (key,lang) you omit falls back to the built-in table, then English. Only needed when you use a language the built-in chrome doesn't cover."),
  langLabels: z.record(z.string(), z.string()).optional().describe("Display label for each language's toolbar switch button, e.g. { en: 'EN', ja: '日本語', 'zh-CN': '中文' }. Defaults to a built-in for en/pt/es/fr/de, else the uppercased code."),
  steps: z.array(stepSchema).optional().describe("Guided walkthrough beats. Arrow keys / the dock's play button step through them; each shows an overlay card and can tint+zoom a subset of the diagram."),
  stepZoom: z.boolean().optional().describe("When steps are present, glide the camera onto each beat's `zoom` (or `nodes`). Default off."),
  startStep: z.number().int().optional().describe("Which beat the diagram opens on: -1 (default) shows the whole-diagram overview first; 0+ opens directly on that beat, so a wide/dense diagram lands already zoomed into a legible region instead of a tiny fit-all view (requires stepZoom to actually frame it)."),
  startCardScale: z.number().int().min(0).max(3).optional().describe("Initial text-size step (0–3, default 0) the walkthrough card opens at — set 1–3 to start with a LARGER card; the A−/A+ toolbar buttons still adjust from there."),
  stepFocus: z.boolean().optional().describe("When steps are present, hide non-active nodes each beat to isolate it. Default off (dim instead of hide)."),
  flowDots: z.boolean().optional().describe("Animate a dot travelling along each connection to convey flow direction. Default true. Set false for a static, print-friendly look (arrowheads only, no motion)."),
  collapsible: z.boolean().optional().describe("Show a fold toggle (▸/▾) on every group header so the viewer can collapse/expand containers (d3-zoomable-treemap style); collapsing a group hides its children, shrinks it to a small box, and re-runs the layout. Default true."),
  tabs: z.array(tabSchema).optional().describe("Turn the output into a MULTI-TAB document (tab rail + panels, like the cost-calculator app) instead of a bare canvas: one tab holds the live architecture (kind='architecture'), others hold the animated UML sequence (kind='sequence') or prose (kind='doc'). Omit for the classic single-view diagram."),
  sequence: sequenceSchema.optional().describe("Shortcut for the common two-view document: pass the architecture as usual plus a `sequence`, and a two-tab rail (Architecture + Sequence) is generated automatically — no `tabs` needed."),
  defaultCollapsed: z.array(z.string()).optional().describe("Group ids that start COLLAPSED on load — good for a dense diagram whose overview should read clean, letting the viewer expand only what they need (e.g. ['vpcdados'])."),
  flowPeriod: z.number().positive().optional().describe("Uniform flow-dot period in seconds: every edge's dot shares this exact period (instead of the default staggered timing) so a GIF captured over `flowPeriod` seconds via render_diagram_media loops seamlessly."),
  costUrl: httpUrl.optional().describe("Link to an external cost estimate (e.g. an AWS Pricing Calculator share URL). Adds a 'Cost estimate' button to the toolbar dock that opens it in a new tab. Only a link — this server does not price anything. When omitted, the first walkthrough step with a `costUrl` is used."),
  costLabel: langText.optional().describe("Label for the dock's cost button (default: the localized 'Cost estimate')."),
  titleBehavior: z.object({
    mode: z.enum(["always", "hidden", "auto"]).optional().describe("always (default): the title stays; hidden: never shown; auto: hidden after the trigger."),
    trigger: z.enum(["interaction", "timeout", "walkthrough"]).optional().describe("auto mode: first pointer/wheel/key interaction (default), a timeout, or while a walkthrough beat is active."),
    timeoutMs: z.number().int().min(500).max(120000).optional().describe("timeout trigger delay (default 4000)."),
    target: z.array(z.enum(["dock", "caption"])).min(1).max(2).optional().describe("What hides: the dock title and/or the caption band (default ['dock']). The presentation mode (F) hides both."),
    restoreOnHover: z.boolean().optional().describe("Show the dock title again while the pointer is over the dock."),
  }).strict().optional().describe("Let the title get out of the way: hide the dock title and/or the caption band always, or after an interaction / a timeout / while the walkthrough runs."),
  dock: z.object({
    startCollapsed: z.boolean().optional().describe("Open with the dock collapsed to its small ▲ button."),
  }).strict().optional(),
  costs: z.array(costEntrySchema).max(20).optional().describe("Several estimate links — one per environment or sizing scenario. The dock shows the selected environment's (the `default` entry first) as a split button whose menu lists the others and switches the environment (step pills with cost \"@env\" and the node modal's per-environment pricing follow; the choice is kept in the URL as #env=…). costUrl/costLabel stay as a shortcut for a single entry. Links only — nothing is priced."),
  showTitle: z.boolean().optional().describe("Show the title/subtitle in the toolbar dock. Default true. false hides them in the dock only; the HTML <title>, the share-card PNG and the sidecar JSON keep them (useful when a `caption` band or the host page already shows the title)."),
  data: specDataSchema.optional().describe("App-shell inputs (layout shell 'app'): initial values form cards edit and formulas read. Ignored by the document page."),
  metrics: specMetricsSchema.optional().describe("App-shell formulas by name over `data` and other metrics: JSON expressions ({ ref } / { op, args }), never code. Ignored by the document page."),
  layout: layoutRefSchema.optional().describe("Which components the page shows, where, and how it looks: a preset ('default', 'cost'), a saved layout name (see list_layouts), or an inline layout { extends?, slots?, patch?, theme?, branding? }. Omit for the standard page (identical to before layouts existed)."),
});

// ── Inferred types (parsed output of the schemas above) ──
export type LangText = z.infer<typeof langText>;
export type Bullet = z.infer<typeof bulletSchema>;
export type Tone = z.infer<typeof toneEnum>;
export type Service = z.infer<typeof serviceSchema>;
export type Connection = z.infer<typeof connectionSchema>;
export type Group = z.infer<typeof groupSchema>;
export type CostEntry = z.infer<typeof costEntrySchema>;
export type CodeBlock = z.infer<typeof codeBlockSchema>;
export type Step = z.infer<typeof stepSchema>;
export type SequenceTabBody = z.infer<typeof sequenceSchema>;
export type Tab = z.infer<typeof tabSchema>;
export type Caption = z.infer<typeof captionSchema>;
/** A parsed architecture spec (generate_html_diagram input, <name>.spec.json). */
export type ArchitectureSpec = z.infer<typeof htmlDiagramInputSchema>;
/** What callers may pass before parsing (identical today: no transforms/defaults). */
export type ArchitectureSpecInput = z.input<typeof htmlDiagramInputSchema>;
