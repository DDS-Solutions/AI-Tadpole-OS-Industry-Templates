import type JSZip from 'jszip';

export function normalizeCanonicalBytes(input: Uint8Array | string): Uint8Array {
  if (typeof input === 'string') {
    return new TextEncoder().encode(input.replace(/\r\r\n/g, '\n').replace(/\r\n/g, '\n'));
  }
  const out: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    if (input[i] === 13 && input[i + 1] === 13 && input[i + 2] === 10) {
      out.push(10);
      i += 2;
    } else if (input[i] === 13 && input[i + 1] === 10) {
      out.push(10);
      i += 1;
    } else {
      out.push(input[i]);
    }
  }
  return new Uint8Array(out);
}

function stableJsonSort(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableJsonSort);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = stableJsonSort(record[key]);
    }
    return sorted;
  }
  return value;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function canonicalFileBytes(relPath: string, rawBytes: Uint8Array): Promise<Uint8Array> {
  const normalized = normalizeCanonicalBytes(rawBytes);
  if (relPath === 'swarm.json') {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(normalized));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const canonicalObj = { ...(parsed as Record<string, unknown>) };
        delete canonicalObj.content_sha256;
        return new TextEncoder().encode(JSON.stringify(stableJsonSort(canonicalObj)));
      }
    } catch {
      // Fall through to raw normalized bytes
    }
  }
  return normalized;
}

export async function computeTemplateDigestFromMap(files: Record<string, Uint8Array | string>): Promise<string> {
  const relPaths = Object.keys(files).sort();
  const lines: string[] = [];
  for (const rel of relPaths) {
    const raw = files[rel];
    const rawBytes = typeof raw === 'string' ? new TextEncoder().encode(raw) : raw;
    const canonical = await canonicalFileBytes(rel, rawBytes);
    const hex = await sha256Hex(canonical);
    lines.push(`${rel}\0${hex}`);
  }
  const payload = new TextEncoder().encode(lines.join('\n'));
  return `sha256:${await sha256Hex(payload)}`;
}

export async function computeArchiveDigest(zip: JSZip): Promise<string> {
  const files = Object.keys(zip.files).filter(name => !zip.files[name].dir);
  const fileMap: Record<string, Uint8Array> = {};
  for (const name of files) {
    fileMap[name] = await zip.file(name)!.async('uint8array');
  }
  return computeTemplateDigestFromMap(fileMap);
}
