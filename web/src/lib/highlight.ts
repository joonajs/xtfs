export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'comment'
  | 'number'
  | 'type'
  | 'property';

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  'abstract', 'as', 'async', 'await', 'bool', 'break', 'case', 'catch', 'char', 'class',
  'const', 'continue', 'crate', 'default', 'def', 'defer', 'del', 'delete', 'do', 'dyn',
  'elif', 'else', 'enum', 'except', 'export', 'extends', 'extern', 'false', 'finally',
  'fn', 'for', 'from', 'func', 'function', 'go', 'if', 'impl', 'import', 'in', 'instanceof',
  'int', 'interface', 'is', 'lambda', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'new',
  'nil', 'none', 'not', 'null', 'or', 'package', 'pass', 'private', 'protected', 'pub',
  'public', 'raise', 'range', 'readonly', 'ref', 'return', 'select', 'self', 'Self',
  'static', 'str', 'struct', 'super', 'switch', 'this', 'throw', 'trait', 'true', 'try',
  'type', 'typeof', 'undefined', 'unsafe', 'use', 'var', 'void', 'where', 'while', 'with',
  'yield', 'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'ORDER', 'BY', 'GROUP', 'LIMIT',
  'AND', 'OR', 'NOT', 'NULL', 'AS', 'DISTINCT', 'DROP', 'ALTER', 'INDEX',
]);

const EXT_TO_LANG: Record<string, string> = {
  ts: 'ts',
  tsx: 'tsx',
  js: 'js',
  mjs: 'js',
  jsx: 'jsx',
  rs: 'rust',
  py: 'python',
  go: 'go',
  json: 'json',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  sql: 'sql',
  css: 'css',
  html: 'html',
  htm: 'html',
  xml: 'xml',
  md: 'markdown',
};

export function detectLanguageFromFilename(filename: string): string | undefined {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot >= filename.length - 1) return undefined;
  const ext = filename.slice(dot + 1).toLowerCase();
  return EXT_TO_LANG[ext];
}

export function tokenizeLine(line: string, language?: string): CodeToken[] {
  const lang = (language ?? '').toLowerCase();
  const isHashComment =
    lang === 'python' ||
    lang === 'py' ||
    lang === 'bash' ||
    lang === 'sh' ||
    lang === 'yaml' ||
    lang === 'yml' ||
    lang === 'toml';
  const isSqlComment = lang === 'sql';
  const isJson = lang === 'json';

  const tokens: CodeToken[] = [];
  let i = 0;
  const len = line.length;

  const push = (kind: TokenKind, text: string) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) {
      prev.text += text;
    } else {
      tokens.push({ kind, text });
    }
  };

  while (i < len) {
    const ch = line[i]!;
    const next = line[i + 1];

    // Line comments
    if (
      (ch === '/' && next === '/') ||
      (isHashComment && ch === '#') ||
      (isSqlComment && ch === '-' && next === '-')
    ) {
      push('comment', line.slice(i));
      break;
    }

    // Block comment on same line
    if (ch === '/' && next === '*') {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        push('comment', line.slice(i));
        break;
      }
      push('comment', line.slice(i, end + 2));
      i = end + 2;
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\' && j + 1 < len) {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = line.slice(i, j);
      if (isJson) {
        const rest = line.slice(j).trimStart();
        push(rest.startsWith(':') ? 'property' : 'string', raw);
      } else {
        push('string', raw);
      }
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]!))) {
      let j = i + 1;
      while (j < len && /[0-9a-fA-FxXoObB._]/.test(line[j]!)) {
        j += 1;
      }
      push('number', line.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers & keywords
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_$]/.test(line[j]!)) {
        j += 1;
      }
      const word = line.slice(i, j);
      if (KEYWORDS.has(word) || (lang === 'sql' && KEYWORDS.has(word.toUpperCase()))) {
        push('keyword', word);
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word.length > 1) {
        push('type', word);
      } else if ((lang === 'yaml' || lang === 'yml' || lang === 'toml') && line.slice(j).trimStart().startsWith(':') || (lang === 'toml' && line.slice(j).trimStart().startsWith('='))) {
        push('property', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    push('plain', ch);
    i += 1;
  }

  return tokens;
}

export const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-[var(--text)]',
  keyword: 'text-[var(--syn-keyword)] font-medium',
  string: 'text-[var(--syn-string)]',
  comment: 'text-[var(--text-subtle)] italic',
  number: 'text-[var(--syn-number)]',
  type: 'text-[var(--syn-type)]',
  property: 'text-[var(--syn-property)]',
};
