// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Doc-tab images are authored as local paths (a screenshot next to the spec) but
// the generated HTML must stay ONE self-contained file. Before rendering, every
// `tabs[].sections[].images[].src` that is a local path is read through the
// Workspace (so the HTTP composition's sandbox applies to these reads too) and
// replaced by a data URI. data: URIs pass through; http(s) URLs are kept as
// links. The spec the caller wrote is not modified (the copy is rendered), so the
// <name>.spec.json keeps the short paths.
import type { Workspace } from "#application/ports/index.ts";

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
};
/** Per image and per document caps: a report with a dozen screenshots fits; a video does not. */
export const DOC_IMAGE_MAX_BYTES = 12 * 1024 * 1024;
export const DOC_IMAGES_TOTAL_MAX_BYTES = 60 * 1024 * 1024;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function toBase64(bytes: Uint8Array): string {
  // Buffer-free (the application layer imports no Node API): chunked btoa.
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

export interface EmbeddedImages {
  /** The spec to render (a copy when something was embedded, else the input). */
  spec: unknown;
  /** How many local images were embedded, and their total size in bytes. */
  embedded: number;
  bytes: number;
  warnings: string[];
}

/**
 * Embed the local doc-tab images of `spec` (relative paths resolve from `baseDir`).
 * Throws on a missing file, an unsupported type or a size over the caps: a report
 * silently missing its evidence is worse than a clear render error.
 */
export function embedDocImages(spec: unknown, ws: Workspace, baseDir: string | undefined): EmbeddedImages {
  const warnings: string[] = [];
  if (!isRecord(spec) || !Array.isArray(spec.tabs)) return { spec, embedded: 0, bytes: 0, warnings };
  let embedded = 0;
  let bytes = 0;
  const cache = new Map<string, string>();
  const tabs = spec.tabs.map((tab: unknown, ti: number) => {
    if (!isRecord(tab) || !Array.isArray(tab.sections)) return tab;
    const sections = tab.sections.map((sec: unknown, si: number) => {
      if (!isRecord(sec) || !Array.isArray(sec.images)) return sec;
      const images = sec.images.map((img: unknown, ii: number) => {
        if (!isRecord(img) || typeof img.src !== "string") return img;
        const src = img.src.trim();
        const where = `tabs[${ti}].sections[${si}].images[${ii}]`;
        if (/^data:image\//i.test(src)) return img;
        if (/^https?:\/\//i.test(src)) {
          warnings.push(`${where}: ${src} is a remote URL and is NOT embedded (the HTML needs network to show it); use a local file to embed it.`);
          return img;
        }
        const ext = (src.split("?")[0].split(".").pop() || "").toLowerCase();
        const mime = MIME[ext];
        if (!mime) throw new Error(`${where}: unsupported image type '.${ext}' (${src}); use png, jpg, gif, webp or svg.`);
        const abs = ws.resolve(src, baseDir);
        let uri = cache.get(abs);
        if (!uri) {
          if (!ws.isFile(abs)) throw new Error(`${where}: image not found: ${abs}`);
          const size = ws.size(abs);
          if (size > DOC_IMAGE_MAX_BYTES) throw new Error(`${where}: ${abs} is ${(size / 1048576).toFixed(1)} MB; the limit per embedded image is ${DOC_IMAGE_MAX_BYTES / 1048576} MB (resize or compress it).`);
          bytes += size;
          if (bytes > DOC_IMAGES_TOTAL_MAX_BYTES) throw new Error(`embedded doc images exceed ${DOC_IMAGES_TOTAL_MAX_BYTES / 1048576} MB in total; compress them or split the document.`);
          uri = `data:${mime};base64,${toBase64(ws.readBytes(abs))}`;
          cache.set(abs, uri);
          embedded++;
        }
        return { ...img, src: uri };
      });
      return { ...sec, images };
    });
    return { ...tab, sections };
  });
  return embedded ? { spec: { ...spec, tabs }, embedded, bytes, warnings } : { spec, embedded, bytes, warnings };
}
