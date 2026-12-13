export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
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
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function middleEllipsis(text: string, maxLen = 32): string {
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
  | { kind: 'code'; code: string; language?: string }
  | { kind: 'note' };

const FENCED_CODE_RE = /^```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)\r?\n?```$/;

const STRONG_CODE_LINE_RE =
  /^\s*(?:const|let|var|function|async\s+function|export\s+(?:default\s+)?(?:const|function|class|interface|type)|import\s+.+\s+from\s+|fn\s+\w+|pub\s+(?:fn|struct|enum|mod)|struct\s+\w+|impl\s+|def\s+\w+\s*\(|class\s+\w+|interface\s+\w+|type\s+\w+\s*=|SELECT\s+.+\s+FROM\s+|CREATE\s+TABLE|#!\/)/m;

const CODE_SYNTAX_RE = /(?:=>|::|!==|===|&&|\|\||->|\{\s*$|\}\s*$|;\s*$)/m;
const JSON_BLOCK_RE = /^\s*[\[{][\s\S]*[\]}]\s*$/;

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

  const fenceMatch = trimmed.match(FENCED_CODE_RE);
  if (fenceMatch) {
    return {
      kind: 'code',
      language: fenceMatch[1] || undefined,
      code: fenceMatch[2] ?? '',
    };
  }

  const lines = trimmed.split(/\r?\n/);
  if (lines.length >= 2) {
    if (JSON_BLOCK_RE.test(trimmed)) {
      try {
        JSON.parse(trimmed);
        return { kind: 'code', code: trimmed, language: 'json' };
      } catch {
        // not valid JSON
      }
    }

    const hasStrongDecl = STRONG_CODE_LINE_RE.test(trimmed);
    const hasSyntax = CODE_SYNTAX_RE.test(trimmed);
    const indentedLines = lines.filter((l) => /^(?:\t| {2,})\S/.test(l)).length;

    if (hasStrongDecl || (hasSyntax && indentedLines >= 1)) {
      return { kind: 'code', code: trimmed };
    }
  }

  return { kind: 'note' };
}

export function getExtensionLabel(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot > 0 && dot < filename.length - 1) {
    return filename.slice(dot + 1, dot + 6).toUpperCase();
  }
  return 'FILE';
}
