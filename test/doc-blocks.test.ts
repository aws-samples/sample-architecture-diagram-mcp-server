// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Rich doc-tab blocks (stats, callout, table, images, timeline, progress) and the
// image embedding that keeps the HTML one self-contained file.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve, dirname, isAbsolute } from 'path';
import { tabSchema } from '#domain/schemas/architecture.ts';
import { embedDocImages } from '#application/use-cases/doc-assets.ts';
import type { Workspace } from '#application/ports/index.ts';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

function fsWorkspace(root: string): Workspace {
  const r = (p: string, base?: string) => (isAbsolute(p) ? p : resolve(base ?? root, p));
  return {
    resolve: r,
    exists: (p) => existsSync(p),
    isFile: (p) => existsSync(p) && statSync(p).isFile(),
    size: (p) => statSync(p).size,
    readText: (p) => readFileSync(p, 'utf8'),
    readBytes: (p) => new Uint8Array(readFileSync(p)),
    writeText: (p, t) => writeFileSync(p, t),
    writeBytes: (p, b) => writeFileSync(p, b),
    remove: () => {},
    dirname: (p) => dirname(p),
  } as unknown as Workspace;
}

const richTab = {
  id: 'report', kind: 'doc', label: 'Report',
  sections: [{
    title: 'Results',
    stats: [{ label: 'Targets', value: '76/76', tone: 'success' }],
    callout: { tone: 'warn', title: 'Pending', text: 'One item left.' },
    table: {
      columns: ['Test', { label: 'Result', align: 'center' }],
      rows: [['SSH', { text: 'OK', tone: 'success' }], ['RDP', 1]],
      caption: 'Validated', filter: true,
    },
    images: [{ src: 'shot.png', alt: 'Lock screen', caption: 'Boot' }],
    timeline: [{ date: '08/01', title: 'Kickoff', tone: 'info' }],
    progress: [{ label: 'Workstream A', value: 3, max: 4 }],
  }],
};

describe('doc-tab rich blocks', () => {
  it('schema accepts stats, callout, table, images, timeline and progress', () => {
    const r = tabSchema.safeParse(richTab);
    expect(r.success, JSON.stringify(r.success ? '' : r.error.issues)).toBe(true);
  });

  it('schema rejects an unknown tone', () => {
    const bad = structuredClone(richTab) as any;
    bad.sections[0].callout.tone = 'purple';
    expect(tabSchema.safeParse(bad).success).toBe(false);
  });

  it('embeds a local image as a data URI and keeps data:/https sources', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ld-doc-'));
    writeFileSync(join(dir, 'shot.png'), PNG);
    const spec = { tabs: [{ ...richTab, sections: [{ title: 'x', images: [
      { src: 'shot.png' }, { src: 'data:image/png;base64,AAAA' }, { src: 'https://example.com/a.png' },
    ] }] }] };
    const out = embedDocImages(spec, fsWorkspace(dir), dir);
    const imgs = (out.spec as any).tabs[0].sections[0].images;
    expect(imgs[0].src).toBe(`data:image/png;base64,${Buffer.from(PNG).toString('base64')}`);
    expect(imgs[1].src).toBe('data:image/png;base64,AAAA');
    expect(imgs[2].src).toBe('https://example.com/a.png');
    expect(out.embedded).toBe(1);
    expect(out.warnings.some((w) => /https/i.test(w) || /remote|link/i.test(w))).toBe(true);
    // The authored spec is untouched.
    expect((spec as any).tabs[0].sections[0].images[0].src).toBe('shot.png');
  });

  it('fails loudly on a missing local image', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ld-doc-'));
    const spec = { tabs: [{ id: 'd', kind: 'doc', sections: [{ title: 'x', images: [{ src: 'nope.png' }] }] }] };
    expect(() => embedDocImages(spec, fsWorkspace(dir), dir)).toThrow();
  });
});
