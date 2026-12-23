// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Multi-tab chrome for the generated HTML — the same sidebar-and-content shell
// the cost-calculator app uses (a fixed left rail of views built with Tailwind
// utilities, a collapse toggle, the panel filling the rest), deep-linkable through
// the URL hash, so ONE self-contained file can carry the live architecture, its
// animated UML sequence, typed diagrams (gantt, ER, swimlane, workflow…) and
// prose sections instead of shipping several files.
//
// A LEFT rail rather than a top bar: view names are prose ("Fluxo de autorização
// do cidadão"), and a horizontal bar has no room for them — it truncates to an
// ellipsis. A column gives each entry a full line, which is also why a document
// can carry a dozen views without the rail turning into a scroll strip.
//
// Only the active panel is MOUNTED: the architecture canvas measures itself on
// mount (ELK layout + fitView), and a hidden container has zero size — so tab
// switching remounts it instead of leaving it laid out against a 0×0 box.
import { useEffect, useMemo, useState } from 'react';
import { tr } from '@aws-sample-live-diagram/core';
import { cardKit, FlowPlayer } from '@aws-sample-live-diagram/core/react';
import { TypedDiagramView } from '@aws-sample-live-diagram/core/typed-react';
import { resolveIcon } from '@/lib/icons';
import { McpIcon } from './McpIcon';
import { SequenceDiagram } from './SequenceDiagram';

type Any = any;

const slugOf = (t: Any) => String(t.slug || t.id);

// Caption in the sidebar (caption.placement 'sidebar'): the fields resolved for
// the active language, and "Label: value" meta split into a labelled row.
function sideCaption(c: Any, lang: string) {
  if (!c || typeof c !== 'object' || c.placement !== 'sidebar') return null;
  const meta = (Array.isArray(c.meta) ? c.meta : []).map((m: Any) => String(tr(m, lang) || '')).filter(Boolean).map((m: string) => {
    const i = m.indexOf(':');
    return i >= 2 && i <= 24 ? { label: m.slice(0, i).trim(), value: m.slice(i + 1).trim() } : { label: '', value: m };
  });
  return { eyebrow: tr(c.eyebrow, lang) || '', title: tr(c.title, lang) || '', text: tr(c.text, lang) || '', meta };
}
function SideCard({ cap, label }: Any) {
  const [open, setOpen] = useState(true);
  const [full, setFull] = useState(false);
  if (!cap || (!cap.text && !cap.meta.length)) return null;
  return (
    <div className={`ld-side-card${open ? ' open' : ''}`}>
      <button type="button" className="ld-side-card-hd" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span>{label}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m18 15-6-6-6 6" /></svg>
      </button>
      {open && <>
        {cap.text && <p className={`ld-side-card-txt${full ? ' full' : ''}`} title={cap.text} onClick={() => setFull(f => !f)}>{cap.text}</p>}
        {cap.meta.length > 0 && (
          <dl className="ld-side-card-meta">
            {cap.meta.map((m: Any, i: number) => (
              <div key={i}>{m.label && <dt>{m.label}</dt>}<dd>{m.value}</dd></div>
            ))}
          </dl>
        )}
      </>}
    </div>
  );
}
const Eyebrow = ({ text }: Any) => (text ? <span className="ld-doc-eyebrow">{text}</span> : null);

// Built-in glyph per tab kind, used when the author passes no `icon`.
const GLYPH: Record<string, string> = { architecture: '◫', sequence: '⇄', doc: '☰', typed: '▦' };

function Bullets({ items, lang }: Any) {
  if (!items?.length) return null;
  return (
    <ul className="ld-doc-ul">
      {items.map((b: Any, i: number) => {
        const obj = typeof b === 'object' && b && !Array.isArray(b) && (b.text || b.strong) ? b : null;
        const text = tr(obj ? obj.text : b, lang);
        return (
          <li key={i} style={obj?.color ? { ['--dot-c' as any]: obj.color } : undefined}>
            {obj?.glyph ? <span className="ld-doc-glyph" style={{ color: obj.color }}>{obj.glyph}</span> : <i />}
            <span>
              {obj?.strong ? <b>{tr(obj.strong, lang)} — </b> : null}
              {cardKit.mdInline(text)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}


// ── Rich section blocks (stats, callout, table, images, timeline, progress) ──
// Plain components with ld-doc-* classes (tabStyle.ts), so they render the same
// in the single-file build without a Tailwind content scan. Text cells accept
// the same inline markdown as bodies and bullets.
const TONES = ['info', 'success', 'warn', 'danger', 'neutral', 'accent'];
const toneCls = (t: Any, fallback = 'neutral') => `t-${TONES.includes(t) ? t : fallback}`;
const txt = (v: Any, lang: Any) => (typeof v === 'number' ? String(v) : tr(v, lang));

function Paragraphs({ text, lang }: Any) {
  const value = tr(text, lang);
  if (!value) return null;
  return <>{String(value).split(/\n\s*\n/).map((para: string, i: number) => <p key={i}>{cardKit.mdInline(para)}</p>)}</>;
}

function Stats({ items, lang }: Any) {
  if (!items?.length) return null;
  return (
    <div className="ld-doc-stats">
      {items.map((s: Any, i: number) => (
        <div key={i} className={`ld-doc-stat ${toneCls(s.tone, 'accent')}`}>
          <div className="ld-doc-stat-v">{txt(s.value, lang)}</div>
          <div className="ld-doc-stat-l">{cardKit.mdInline(tr(s.label, lang))}</div>
          {s.sub && <div className="ld-doc-stat-s">{cardKit.mdInline(tr(s.sub, lang))}</div>}
        </div>
      ))}
    </div>
  );
}

function Callout({ c, lang }: Any) {
  if (!c) return null;
  return (
    <div className={`ld-doc-callout ${toneCls(c.tone, 'info')}`} role="note">
      {c.title && <b>{tr(c.title, lang)}</b>}
      <span>{cardKit.mdInline(tr(c.text, lang))}</span>
    </div>
  );
}

function Cell({ v, lang }: Any) {
  if (v && typeof v === 'object' && !Array.isArray(v) && 'text' in v) {
    const inner = <>{v.glyph ? <span className="ld-doc-glyph">{v.glyph} </span> : null}{cardKit.mdInline(txt(v.text, lang))}</>;
    const cls = [v.mono ? 'mono' : '', v.bold ? 'bold' : ''].join(' ').trim();
    return v.tone ? <span className={`ld-doc-pill ${toneCls(v.tone)} ${cls}`}>{inner}</span> : <span className={cls}>{inner}</span>;
  }
  return <>{cardKit.mdInline(txt(v, lang))}</>;
}

const plain = (v: Any, lang: Any): string => (v && typeof v === 'object' && !Array.isArray(v) && 'text' in v ? txt(v.text, lang) : txt(v, lang)) || '';

function Table({ t, lang }: Any) {
  const [q, setQ] = useState('');
  if (!t?.columns?.length) return null;
  const cols = t.columns.map((c: Any) => (c && typeof c === 'object' && 'label' in c ? c : { label: c }));
  const rows: Any[][] = t.rows || [];
  const showFilter = t.filter ?? rows.length > 15;
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter(r => r.some(c => plain(c, lang).toLowerCase().includes(needle))) : rows;
  return (
    <div className="ld-doc-table-wrap">
      {showFilter && (
        <div className="ld-doc-filter">
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={lang === 'pt' ? 'Filtrar linhas…' : 'Filter rows…'} aria-label="filter" />
          <span>{shown.length}/{rows.length}</span>
        </div>
      )}
      <div className="ld-doc-table-scroll">
        <table className={`ld-doc-table${t.striped === false ? '' : ' striped'}${t.compact ? ' compact' : ''}`}>
          <thead><tr>{cols.map((c: Any, i: number) => <th key={i} style={{ textAlign: c.align, width: c.width, whiteSpace: c.nowrap ? 'nowrap' : undefined }}>{tr(c.label, lang)}</th>)}</tr></thead>
          <tbody>
            {shown.map((r, ri) => (
              <tr key={ri}>{cols.map((c: Any, ci: number) => <td key={ci} style={{ textAlign: c.align, whiteSpace: c.nowrap ? 'nowrap' : undefined }}><Cell v={r[ci] ?? ''} lang={lang} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {t.caption && <div className="ld-doc-caption">{cardKit.mdInline(tr(t.caption, lang))}</div>}
    </div>
  );
}

function Images({ items, lang }: Any) {
  const [open, setOpen] = useState<Any>(null);
  if (!items?.length) return null;
  return (
    <>
      <div className={`ld-doc-imgs${items.length > 1 ? ' multi' : ''}`}>
        {items.map((im: Any, i: number) => (
          <figure key={i} className="ld-doc-fig" style={im.width ? { maxWidth: im.width } : undefined}>
            <button type="button" onClick={() => setOpen(im)} aria-label={tr(im.alt, lang) || tr(im.caption, lang) || 'image'}>
              <img src={im.src} alt={tr(im.alt, lang) || ''} loading="lazy" />
            </button>
            {im.caption && <figcaption>{cardKit.mdInline(tr(im.caption, lang))}</figcaption>}
          </figure>
        ))}
      </div>
      {open && (
        <div className="ld-doc-lightbox" role="dialog" onClick={() => setOpen(null)} onKeyDown={e => e.key === 'Escape' && setOpen(null)} tabIndex={-1}>
          <img src={open.src} alt={tr(open.alt, lang) || ''} />
          {open.caption && <div>{cardKit.mdInline(tr(open.caption, lang))}</div>}
        </div>
      )}
    </>
  );
}

function Timeline({ items, lang }: Any) {
  if (!items?.length) return null;
  return (
    <ol className="ld-doc-tl">
      {items.map((it: Any, i: number) => (
        <li key={i} className={toneCls(it.tone, 'neutral')}>
          <i />
          <div>
            <span className="ld-doc-tl-d">{tr(it.date, lang)}</span>
            <b>{cardKit.mdInline(tr(it.title, lang))}</b>
            {it.text && <p>{cardKit.mdInline(tr(it.text, lang))}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Progress({ items, lang }: Any) {
  if (!items?.length) return null;
  return (
    <div className="ld-doc-prog">
      {items.map((it: Any, i: number) => {
        const max = it.max || 100;
        const pct = Math.max(0, Math.min(100, (it.value / max) * 100));
        return (
          <div key={i} className={`ld-doc-prog-row ${toneCls(it.tone, pct >= 100 ? 'success' : 'accent')}`}>
            <span className="ld-doc-prog-l">{cardKit.mdInline(tr(it.label, lang))}</span>
            <span className="ld-doc-prog-bar"><i style={{ width: `${pct}%` }} /></span>
            <span className="ld-doc-prog-v">{it.max ? `${it.value}/${it.max}` : `${Math.round(pct)}%`}</span>
          </div>
        );
      })}
    </div>
  );
}

// A doc tab reads as a document, not as a text dump: a masthead (accent rule +
// headline + lede) over one numbered card per section. The number is derived from
// the order — a decision register is referred to by number in review — and a
// section may carry an optional `badge` for its status ("Aprovada", "Trade-off").
// A typed diagram (the core's typed-react views). A workflow is a player — full
// bleed, with its own walkthrough controls; every other kind is a static SVG laid
// out like a document page under the tab's title.
function TypedPanel({ tab, lang, eyebrow }: Any) {
  const doc = tab.diagram;
  if (doc?.kind === 'workflow') {
    return <div className="ld-typed-flow"><FlowPlayer flow={doc} iconUrl={resolveIcon} controls /></div>;
  }
  return (
    <div className="ld-doc">
      <div className="ld-doc-inner">
        {(tab.title || tab.subtitle || doc?.title) && (
          <div className="ld-doc-head">
            <Eyebrow text={eyebrow} />
            <h2>{tr(tab.title, lang) || doc?.title}</h2>
            {(tab.subtitle || doc?.subtitle) && <p>{cardKit.mdInline(tr(tab.subtitle, lang) || doc?.subtitle)}</p>}
          </div>
        )}
        <TypedDiagramView doc={doc} iconUrl={resolveIcon} />
      </div>
    </div>
  );
}

function DocPanel({ tab, lang, eyebrow }: Any) {
  const sections: Any[] = tab.sections || [];
  return (
    <div className="ld-doc">
      <div className="ld-doc-inner">
        {(tab.title || tab.subtitle) && (
          <div className="ld-doc-head">
            <Eyebrow text={eyebrow} />
            {tab.title && <h2>{tr(tab.title, lang)}</h2>}
            {tab.subtitle && <p>{cardKit.mdInline(tr(tab.subtitle, lang))}</p>}
          </div>
        )}
        <div className="ld-doc-grid">
          {sections.map((s: Any, i: number) => (
            <section key={i} className={`ld-doc-sec${s.code ? ' has-code' : ''}${(s.wide ?? Boolean(s.table || s.images?.length || s.timeline?.length)) ? ' wide' : ''}`}>
              {(s.title || s.badge) && (
                <div className="ld-doc-sec-hd">
                  <span className="ld-doc-num">{i + 1}</span>
                  {s.title && <h3>{tr(s.title, lang)}</h3>}
                  {s.badge && <span className="ld-doc-badge">{tr(s.badge, lang)}</span>}
                </div>
              )}
              <Paragraphs text={s.body} lang={lang} />
              <Stats items={s.stats} lang={lang} />
              <Callout c={s.callout} lang={lang} />
              <Bullets items={s.bullets} lang={lang} />
              <Progress items={s.progress} lang={lang} />
              <Table t={s.table} lang={lang} />
              <Timeline items={s.timeline} lang={lang} />
              <Images items={s.images} lang={lang} />
              {s.code && (
                <div className="ld-doc-code">
                  {s.codeLabel && <span className="ld-doc-code-lbl">{tr(s.codeLabel, lang)}</span>}
                  <pre>{tr(s.code, lang)}</pre>
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * @param tabs     normalized tab descriptors (server/domain/render/html.ts → resolveTabs)
 * @param ArchSlot render-prop for the live architecture canvas (kind:'architecture')
 * @param title/subtitle  document identity, shown as the sidebar brand
 */
export function TabShell({ tabs, lang, ArchSlot, ui, title, subtitle, caption, dark, onTheme }: Any) {
  const list: Any[] = tabs || [];
  const fromHash = () => {
    const h = (typeof window !== 'undefined' ? window.location.hash : '').replace(/^#/, '');
    const hit = list.find(t => slugOf(t) === h);
    return hit ? hit.id : list[0]?.id;
  };
  const [activeId, setActiveId] = useState(fromHash);
  const [collapsed, setCollapsed] = useState(false);

  // Deep-linking: reflect the tab in the hash, and follow back/forward.
  useEffect(() => {
    const t = list.find(x => x.id === activeId);
    if (!t) return;
    const h = `#${slugOf(t)}`;
    if (window.location.hash !== h) window.history.replaceState(null, '', h);
  }, [activeId]);
  useEffect(() => {
    const onHash = () => setActiveId(fromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [tabs]);

  const active = list.find(t => t.id === activeId) || list[0];

  // The sequence payload carries its own title/subtitle; a tab that sets them
  // directly supplies the default. Memoized so the player's layout pass (and its
  // step/zoom state) survive re-renders of the shell.
  const seqPayload = useMemo(
    () => (active?.kind === 'sequence' ? { title: active.title, subtitle: active.subtitle, ...(active.sequence || {}) } : null),
    [active],
  );

  const t = (k: string, fb: string) => (ui ? (ui(k, lang) || fb) : fb);
  const cap = sideCaption(caption, lang);
  const brandTitle = cap ? (cap.title || tr(title, lang)) : tr(title, lang);
  const brandSub = cap ? (cap.eyebrow || tr(subtitle, lang)) : tr(subtitle, lang);
  const pt = String(lang || '').startsWith('pt');

  return (
    <div className={`ld-tabs-shell${collapsed ? ' sb-collapsed' : ''}${cap ? ' side-app' : ''}`}>
      <nav className="ld-side" aria-label={t('views', 'Views')}>
        {brandTitle && (
          <div className="ld-side-brand">
            <span className="ld-side-logo" aria-hidden>◫</span>
            <span className="ld-side-tt">
              <span className="ld-side-title">{brandTitle}</span>
              {brandSub && <span className="ld-side-sub">{brandSub}</span>}
            </span>
            {cap && onTheme && (
              <span className="ld-side-theme" role="group" aria-label="Theme">
                <button type="button" className={dark ? 'on' : ''} onClick={() => !dark && onTheme()} title={pt ? 'Escuro' : 'Dark'} aria-pressed={!!dark}>
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg></button>
                <button type="button" className={dark ? '' : 'on'} onClick={() => dark && onTheme()} title={pt ? 'Claro' : 'Light'} aria-pressed={!dark}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg></button>
              </span>
            )}
          </div>
        )}
        <span className="ld-side-sec">{cap ? (pt ? 'Navegação' : 'Navigation') : t('views', 'Views')}</span>
        <div className="ld-side-list">
          {list.map(tab => (
            <button key={tab.id} className={`ld-tab${tab.id === active?.id ? ' active' : ''}`}
              onClick={() => setActiveId(tab.id)}
              aria-current={tab.id === active?.id ? 'page' : undefined}>
              {tab.icon && tab.icon !== 'none'
                ? <McpIcon src={tab.icon} size={17} alt="" />
                : <span className="ld-tab-glyph">{GLYPH[tab.kind] || '•'}</span>}
              <span className="ld-tab-lbl">{tr(tab.label, lang)}</span>
            </button>
          ))}
        </div>
        <SideCard cap={cap} label={pt ? 'Resumo' : 'Summary'} />
      </nav>
      {/* Chevron parked on the sidebar's edge (it rides along when the rail
          collapses), so a dense canvas can reclaim the full width. */}
      <button className="ld-side-toggle" onClick={() => setCollapsed(c => !c)}
        title={collapsed ? t('expand', 'Expand') : t('collapse', 'Collapse')}
        aria-label={collapsed ? t('expand', 'Expand') : t('collapse', 'Collapse')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <div className="ld-tabs-panel">
        {active?.kind === 'architecture' && <ArchSlot key={active.id} />}
        {active?.kind === 'sequence' && (
          <SequenceDiagram key={active.id} seq={seqPayload} lang={lang} active ui={ui} />
        )}
        {active?.kind === 'doc' && <DocPanel key={active.id} tab={active} lang={lang} eyebrow={cap?.eyebrow} />}
        {active?.kind === 'typed' && <TypedPanel key={active.id} tab={active} lang={lang} eyebrow={cap?.eyebrow} />}
      </div>
    </div>
  );
}

export default TabShell;
