import { Marked, Tokens } from 'marked';
import {
  DOC_BY_FILE,
  SIGO_REPO_BLOB_BASE,
  SIGO_REPO_TREE_BASE,
} from './docs-catalog';

export interface DocTocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedDoc {
  html: string;
  toc: DocTocItem[];
  codeBlocks: string[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~]+/g, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

export function slugifyHeading(text: string): string {
  return stripInlineMarkdown(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

const GO_KEYWORDS = new Set([
  'break',
  'case',
  'chan',
  'const',
  'continue',
  'default',
  'defer',
  'else',
  'fallthrough',
  'for',
  'func',
  'go',
  'goto',
  'if',
  'import',
  'interface',
  'make',
  'map',
  'new',
  'package',
  'range',
  'return',
  'select',
  'struct',
  'switch',
  'type',
  'var',
]);

const GO_TYPES = new Set([
  'any',
  'bool',
  'byte',
  'error',
  'float32',
  'float64',
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'rune',
  'string',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'uintptr',
  'true',
  'false',
  'nil',
]);

function highlightGoCode(lines: string[]): string {
  let inRawString = false;
  return lines
    .map((line) => {
      let out = '';
      let pos = 0;
      while (pos < line.length) {
        if (inRawString) {
          const end = line.indexOf('`', pos);
          if (end === -1) {
            out += `<span class="tok-str">${escapeHtml(line.slice(pos))}</span>`;
            pos = line.length;
          } else {
            out += `<span class="tok-str">${escapeHtml(line.slice(pos, end + 1))}</span>`;
            pos = end + 1;
            inRawString = false;
          }
          continue;
        }
        const rest = line.slice(pos);
        const tick = rest.indexOf('`');
        const segment = tick === -1 ? rest : rest.slice(0, tick);
        if (segment.length > 0) {
          out += highlightGoLine(segment, pos === 0);
        }
        if (tick === -1) {
          pos = line.length;
        } else {
          const closeTick = rest.indexOf('`', tick + 1);
          if (closeTick === -1) {
            out += `<span class="tok-str">${escapeHtml(rest.slice(tick))}</span>`;
            inRawString = true;
            pos = line.length;
          } else {
            out += `<span class="tok-str">${escapeHtml(rest.slice(tick, closeTick + 1))}</span>`;
            pos += closeTick + 1;
          }
        }
      }
      return out;
    })
    .join('\n');
}

function highlightGoLine(line: string, atLineStart = true): string {
  if (atLineStart) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//sigo:') || trimmed.startsWith('//go:')) {
      return `<span class="tok-dir">${escapeHtml(line)}</span>`;
    }
    if (trimmed.startsWith('//')) {
      return `<span class="tok-cmt">${escapeHtml(line)}</span>`;
    }
  }

  let out = '';
  const regex =
    /(\/\/.*$)|("(?:\\.|[^"\\])*"|`[^`]*`)|(\b0x[0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;

  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      out += escapeHtml(line.slice(lastIndex, idx));
    }
    const text = match[0];
    if (match[1]) {
      out += `<span class="tok-cmt">${escapeHtml(text)}</span>`;
    } else if (match[2]) {
      out += `<span class="tok-str">${escapeHtml(text)}</span>`;
    } else if (match[3]) {
      out += `<span class="tok-num">${escapeHtml(text)}</span>`;
    } else if (match[4]) {
      if (GO_KEYWORDS.has(text)) {
        out += `<span class="tok-kw">${escapeHtml(text)}</span>`;
      } else if (GO_TYPES.has(text)) {
        out += `<span class="tok-type">${escapeHtml(text)}</span>`;
      } else {
        out += escapeHtml(text);
      }
    }
    lastIndex = idx + text.length;
  }

  if (lastIndex < line.length) {
    out += escapeHtml(line.slice(lastIndex));
  }
  return out;
}

function highlightShellLine(line: string): string {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return `<span class="tok-cmt">${escapeHtml(line)}</span>`;
  }

  let out = '';
  const regex =
    /(#.*$)|("(?:\\.|[^"\\])*"|'[^']*')|((?:^|\s)--?[A-Za-z0-9_-]+(?:=)?)|(\b(?:sigoc|go|git|claude|codex|cursor|make|curl|export|cd|mkdir|tar|unzip)\b)/g;
  let lastIndex = 0;

  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      out += escapeHtml(line.slice(lastIndex, idx));
    }
    const text = match[0];
    if (match[1]) {
      out += `<span class="tok-cmt">${escapeHtml(text)}</span>`;
    } else if (match[2]) {
      out += `<span class="tok-str">${escapeHtml(text)}</span>`;
    } else if (match[3]) {
      out += `<span class="tok-dir">${escapeHtml(text)}</span>`;
    } else if (match[4]) {
      out += `<span class="tok-kw">${escapeHtml(text)}</span>`;
    }
    lastIndex = idx + text.length;
  }

  if (lastIndex < line.length) {
    out += escapeHtml(line.slice(lastIndex));
  }
  return out;
}

function highlightYamlOrTomlLine(line: string): string {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return `<span class="tok-cmt">${escapeHtml(line)}</span>`;
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return `<span class="tok-dir">${escapeHtml(line)}</span>`;
  }

  const keyMatch = line.match(/^(\s*-?\s*)([A-Za-z0-9_.-]+)(\s*[:=])(.*)$/);
  if (keyMatch) {
    const [, indent, key, sep, rest] = keyMatch;
    return `${escapeHtml(indent)}<span class="tok-kw">${escapeHtml(key)}</span>${escapeHtml(sep)}${highlightValueFragment(rest)}`;
  }
  return highlightValueFragment(line);
}

function highlightJsonLine(line: string): string {
  let out = '';
  const regex =
    /("(?:\\.|[^"\\])*")(\s*:)?|(\b(?:true|false|null)\b)|(\b-?\d+(?:\.\d+)?\b)/g;
  let lastIndex = 0;

  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      out += escapeHtml(line.slice(lastIndex, idx));
    }
    if (match[1] && match[2]) {
      out += `<span class="tok-kw">${escapeHtml(match[1])}</span>${escapeHtml(match[2])}`;
    } else if (match[1]) {
      out += `<span class="tok-str">${escapeHtml(match[1])}</span>`;
    } else if (match[3]) {
      out += `<span class="tok-type">${escapeHtml(match[3])}</span>`;
    } else if (match[4]) {
      out += `<span class="tok-num">${escapeHtml(match[4])}</span>`;
    }
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < line.length) {
    out += escapeHtml(line.slice(lastIndex));
  }
  return out;
}

function highlightValueFragment(fragment: string): string {
  let out = '';
  const regex =
    /(#.*$)|("(?:\\.|[^"\\])*"|'[^']*')|(\b(?:true|false|null)\b)|(\b0x[0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?\b)/g;
  let lastIndex = 0;
  for (const match of fragment.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      out += escapeHtml(fragment.slice(lastIndex, idx));
    }
    const text = match[0];
    if (match[1]) {
      out += `<span class="tok-cmt">${escapeHtml(text)}</span>`;
    } else if (match[2]) {
      out += `<span class="tok-str">${escapeHtml(text)}</span>`;
    } else if (match[3]) {
      out += `<span class="tok-type">${escapeHtml(text)}</span>`;
    } else if (match[4]) {
      out += `<span class="tok-num">${escapeHtml(text)}</span>`;
    }
    lastIndex = idx + text.length;
  }
  if (lastIndex < fragment.length) {
    out += escapeHtml(fragment.slice(lastIndex));
  }
  return out;
}

export function highlightCode(code: string, lang: string): string {
  const normalized = lang.trim().toLowerCase();
  const lines = code.replace(/\n$/, '').split('\n');

  if (normalized === 'go' || normalized === 'golang') {
    return highlightGoCode(lines);
  }
  if (normalized === 'sh' || normalized === 'bash' || normalized === 'shell' || normalized === 'zsh') {
    return lines.map(highlightShellLine).join('\n');
  }
  if (normalized === 'yaml' || normalized === 'yml' || normalized === 'toml') {
    return lines.map(highlightYamlOrTomlLine).join('\n');
  }
  if (normalized === 'json' || normalized === 'jsonc') {
    return lines.map(highlightJsonLine).join('\n');
  }
  if (normalized === 'ld') {
    return lines.map(highlightLinkerLine).join('\n');
  }
  return lines.map(escapeHtml).join('\n');
}

function highlightLinkerLine(line: string): string {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('//')) {
    return `<span class="tok-cmt">${escapeHtml(line)}</span>`;
  }
  let out = '';
  const regex =
    /(\/\*[\s\S]*?\*\/|\/\/.*$)|(\b0x[0-9a-fA-F]+\b|\b\d+[KMG]?\b)|(\b(?:MEMORY|SECTIONS|ENTRY|ORIGIN|LENGTH|PROVIDE|KEEP|ALIGN|AT|INCLUDE)\b)/g;
  let lastIndex = 0;
  for (const match of line.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      out += escapeHtml(line.slice(lastIndex, idx));
    }
    if (match[1]) {
      out += `<span class="tok-cmt">${escapeHtml(match[1])}</span>`;
    } else if (match[2]) {
      out += `<span class="tok-num">${escapeHtml(match[2])}</span>`;
    } else if (match[3]) {
      out += `<span class="tok-kw">${escapeHtml(match[3])}</span>`;
    }
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < line.length) {
    out += escapeHtml(line.slice(lastIndex));
  }
  return out;
}

function resolveHref(href: string): {
  href: string;
  attrs: string;
} {
  if (!href) {
    return { href: '#', attrs: '' };
  }

  if (href.startsWith('#')) {
    const anchor = href.slice(1);
    return {
      href,
      attrs: ` data-doc-anchor="${escapeHtml(anchor)}"`,
    };
  }

  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
    return {
      href,
      attrs: ' target="_blank" rel="noopener"',
    };
  }

  const [rawPath, fragment = ''] = href.split('#');
  const cleanPath = rawPath.replace(/^\.\//, '');

  const docMatch = DOC_BY_FILE[cleanPath.toLowerCase()];
  if (docMatch) {
    const fragSuffix = fragment ? `#${fragment}` : '';
    const fragAttr = fragment ? ` data-doc-fragment="${escapeHtml(fragment)}"` : '';
    return {
      href: `/docs/${docMatch.slug}${fragSuffix}`,
      attrs: ` data-doc-slug="${escapeHtml(docMatch.slug)}"${fragAttr}`,
    };
  }

  if (cleanPath.startsWith('../')) {
    const repoPath = cleanPath.replace(/^\.\.\//, '').replace(/\/+$/, '');
    if (repoPath === 'examples' || repoPath.startsWith('examples/')) {
      const subPath = repoPath === 'examples'
        ? ''
        : repoPath
            .slice('examples/'.length)
            .replace(/\/[^/]+\.[A-Za-z0-9]+$/, '')
            .replace(/\/+$/, '');
      const route = subPath ? `/examples/${subPath}` : '/examples';
      return {
        href: route,
        attrs: ` data-app-route="${escapeHtml(route)}"`,
      };
    }
    const isFile = /\.[A-Za-z0-9]+$/.test(repoPath);
    const base = isFile ? SIGO_REPO_BLOB_BASE : SIGO_REPO_TREE_BASE;
    const fragSuffix = fragment ? `#${fragment}` : '';
    return {
      href: `${base}/${repoPath}${fragSuffix}`,
      attrs: ' target="_blank" rel="noopener"',
    };
  }

  const fragSuffix = fragment ? `#${fragment}` : '';
  return {
    href: `${SIGO_REPO_BLOB_BASE}/docs/${cleanPath}${fragSuffix}`,
    attrs: ' target="_blank" rel="noopener"',
  };
}

export function renderDocMarkdown(markdown: string): RenderedDoc {
  // Strip manual GitHub TOC blocks since the page renders a sticky TOC sidebar.
  const cleaned = markdown.replace(/<!--\s*toc\s*-->[\s\S]*?<!--\s*\/toc\s*-->/gi, '');

  const toc: DocTocItem[] = [];
  const codeBlocks: string[] = [];
  const usedIds = new Map<string, number>();

  const marked = new Marked({
    gfm: true,
    breaks: false,
  });

  marked.use({
    renderer: {
      heading(this, token: Tokens.Heading) {
        const innerHtml = this.parser.parseInline(token.tokens);
        const plainText = stripInlineMarkdown(token.text);
        const baseId = slugifyHeading(plainText) || 'section';
        const seen = usedIds.get(baseId) ?? 0;
        usedIds.set(baseId, seen + 1);
        const id = seen === 0 ? baseId : `${baseId}-${seen}`;

        if (token.depth === 2 || token.depth === 3) {
          toc.push({ id, text: plainText, level: token.depth });
        }

        if (token.depth === 1) {
          return `<h1 id="${escapeHtml(id)}" class="doc-h1">${innerHtml}</h1>\n`;
        }

        return `<h${token.depth} id="${escapeHtml(id)}" class="doc-heading doc-h${token.depth}">${innerHtml}<a class="doc-heading-anchor" href="#${escapeHtml(id)}" data-doc-anchor="${escapeHtml(id)}" aria-label="Link to ${escapeHtml(plainText)}">#</a></h${token.depth}>\n`;
      },

      code(token: Tokens.Code) {
        const lang = (token.lang ?? '').trim().split(/\s+/)[0] || '';
        const displayLang = lang || 'text';
        const blockIndex = codeBlocks.length;
        codeBlocks.push(token.text);
        const highlighted = highlightCode(token.text, lang);

        return `<div class="doc-code-block"><div class="doc-code-head"><span class="doc-code-lang">${escapeHtml(displayLang)}</span><button type="button" class="doc-copy-btn" data-copy-index="${blockIndex}" aria-label="Copy code block">Copy</button></div><pre class="doc-pre"><code>${highlighted}</code></pre></div>\n`;
      },

      table(this, token: Tokens.Table) {
        let headerHtml = '';
        for (const cell of token.header) {
          const align = cell.align ? ` style="text-align:${cell.align}"` : '';
          headerHtml += `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`;
        }
        let bodyHtml = '';
        for (const row of token.rows) {
          let rowHtml = '';
          for (const cell of row) {
            const align = cell.align ? ` style="text-align:${cell.align}"` : '';
            rowHtml += `<td${align}>${this.parser.parseInline(cell.tokens)}</td>`;
          }
          bodyHtml += `<tr>${rowHtml}</tr>`;
        }
        return `<div class="doc-table-wrap"><table class="doc-table"><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>\n`;
      },

      link(this, token: Tokens.Link) {
        const inner = this.parser.parseInline(token.tokens);
        const titleAttr = token.title ? ` title="${escapeHtml(token.title)}"` : '';
        const resolved = resolveHref(token.href);
        return `<a href="${escapeHtml(resolved.href)}"${titleAttr}${resolved.attrs}>${inner}</a>`;
      },

      html(token: Tokens.HTML | Tokens.Tag) {
        // Ignore pure HTML comments (like remaining markers); escape any other raw HTML safely.
        if (/^\s*<!--[\s\S]*-->\s*$/.test(token.text)) {
          return '';
        }
        return escapeHtml(token.text);
      },
    },
  });

  const html = marked.parse(cleaned) as string;
  return { html, toc, codeBlocks };
}
