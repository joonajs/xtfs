export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  const decimals = i === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[i]}`;
}

export function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '';
  return `${formatBytes(bps)}/s`;
}

export function formatRelativeTime(createdAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

export function middleEllipsis(text: string, maxLen = 30): string {
  if (text.length <= maxLen) return text;
  const dot = text.lastIndexOf('.');
  const ext = dot > 0 && text.length - dot <= 8 ? text.slice(dot) : '';
  const avail = maxLen - ext.length - 1;
  if (avail < 8) {
    const head = Math.ceil((maxLen - 1) / 2);
    const tail = Math.floor((maxLen - 1) / 2);
    return `${text.slice(0, head)}…${text.slice(text.length - tail)}`;
  }
  const head = Math.ceil(avail * 0.65);
  const tail = avail - head;
  return `${text.slice(0, head)}…${text.slice(text.length - ext.length - tail)}`;
}

export type TextClassification =
  | { kind: 'url'; url: URL; displayHost: string }
  | { kind: 'code' }
  | { kind: 'note' };

const CODE_SIGNAL_RE =
  /(\b(const|let|var|function|return|import|export|async|await|fn|pub|struct|impl|def|class|interface|type|SELECT|FROM|WHERE)\b|[{};]|=>|::|\t|^ {2,}\S)/m;

export function classifyText(raw: string): TextClassification {
  const trimmed = raw.trim();

  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return {
          kind: 'url',
          url,
          displayHost: url.hostname.replace(/^www\./i, ''),
        };
      }
    } catch {
      // fall through
    }
  }

  const lines = trimmed.split(/\r?\n/);
  if (lines.length >= 2 && CODE_SIGNAL_RE.test(trimmed)) {
    return { kind: 'code' };
  }

  if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
    return { kind: 'code' };
  }

  return { kind: 'note' };
}

const EXT_PALETTES = [
  { bg: 'rgba(124, 92, 255, 0.16)', fg: '#A894FF', border: 'rgba(124, 92, 255, 0.30)' },
  { bg: 'rgba(91, 140, 255, 0.16)', fg: '#8BB0FF', border: 'rgba(91, 140, 255, 0.30)' },
  { bg: 'rgba(43, 213, 118, 0.14)', fg: '#5CE497', border: 'rgba(43, 213, 118, 0.28)' },
  { bg: 'rgba(245, 165, 36, 0.15)', fg: '#F7C266', border: 'rgba(245, 165, 36, 0.28)' },
  { bg: 'rgba(243, 18, 96, 0.15)', fg: '#FF709D', border: 'rgba(243, 18, 96, 0.28)' },
  { bg: 'rgba(6, 182, 212, 0.15)', fg: '#5ADAF0', border: 'rgba(6, 182, 212, 0.28)' },
];

export function getExtensionBadge(filename: string): {
  ext: string;
  palette: { bg: string; fg: string; border: string };
} {
  const dot = filename.lastIndexOf('.');
  const ext =
    dot > 0 && dot < filename.length - 1
      ? filename.slice(dot + 1, dot + 6).toUpperCase()
      : 'FILE';
  let hash = 0;
  for (let i = 0; i < ext.length; i++) {
    hash = (hash * 31 + ext.charCodeAt(i)) | 0;
  }
  const palette = EXT_PALETTES[Math.abs(hash) % EXT_PALETTES.length]!;
  return { ext, palette };
}
