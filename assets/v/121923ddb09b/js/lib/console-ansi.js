/**
 * ANSI + Paper-log colouring for the Mightycraft console, ported from the live viewer.
 *
 * Wings sends SGR codes in the log stream. The live page keeps them and paints
 * spans; stripping first is why our console used to render as grey soup.
 */
import { h, Fragment } from '../vendor/preact.mjs';
import htm from '../vendor/htm.mjs';

const html = htm.bind(h);

const FG = {
  30: '#1e1e1e',
  31: '#e74856',
  32: '#16c60c',
  33: '#f9f1a5',
  34: '#3b78ff',
  35: '#b4009e',
  36: '#61d6d6',
  37: '#cccccc',
  90: '#767676',
  91: '#ff5c5c',
  92: '#13a10e',
  93: '#c19c00',
  94: '#0066ff',
  95: '#e700e7',
  96: '#3bc9db',
  97: '#f2f2f2',
};

const BG = {
  40: '#1e1e1e',
  41: '#e74856',
  42: '#16c60c',
  43: '#f9f1a5',
  44: '#3b78ff',
  45: '#b4009e',
  46: '#61d6d6',
  47: '#cccccc',
  100: '#767676',
  101: '#ff5c5c',
  102: '#13a10e',
  103: '#c19c00',
  104: '#0066ff',
  105: '#e700e7',
  106: '#3bc9db',
  107: '#f2f2f2',
};

const CUBE = ['#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0', '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff'];

const LEVELS = [
  { regex: /\[[\d:]+\s+WARN(?:ING)?\]/, color: '#e5c07b' },
  { regex: /\[[\d:]+\s+ERROR\]/, color: '#e06c75', bold: true },
  { regex: /\[[\d:]+\s+FATAL\]/, color: '#e06c75', bold: true },
  { regex: /\[[\d:]+\s+INFO\]/, color: '#56b6c2' },
  { regex: /\[[\d:]+\s+DEBUG\]/, color: '#7f848e' },
  { regex: /\*{3}\s.*\s\*{3}/, color: '#e5c07b', bold: true },
];

const LEVEL_LINE = /(\[[\d:]+\s+\w+\]):(\s*\[[\w.]+\]\s*)(.*)|(\[[\d:]+\s+\w+\]):(\s*)(.*)/;
const URLS = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;

export const DAEMON_PREFIX = '\x1b[1m\x1b[33mcontainer@Mightycraft \x1b[0m';
export const ERROR_PREFIX = '\x1b[1m\x1b[41m\x1b[37m ERROR \x1b[0m ';

export function stripAnsi(text) {
  return String(text ?? '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}

/** Drop cursor noise, rebrand Pterodactyl, keep SGR. */
export function preprocess(raw) {
  let t = String(raw ?? '');
  t = t.replace(/\u001b\[[0-9;]*[ABCDEFGJKST]/g, '');
  t = t.replace(/\u001b\[K/g, '');
  t = t.replace(/\u001b\[\?[0-9;]*[hl]/g, '');
  t = t.replace(/\u001b\][0-9];[^\u0007]*\u0007/g, '');
  t = t.replace(/\u001b[=>]/g, '');
  t = t.replace(/\u001b\([B0]/g, '');
  t = t.replace(/\r\n/g, '\n');
  t = t.replace(/\r(?!\n)/g, '\n');
  t = t.replace(/^[=>]+\.+\s*/gm, '');
  t = t.replace(/^>\s/gm, '');
  t = t.replace(/^>\.+$/gm, '');
  t = t.replace(/\n\[m\s*$/g, '');
  t = t.replace(/\[m\s*\n/g, '\n');
  t = t.replace(/\[m$/gm, '');
  t = t.replace(/\[Pterodactyl Daemon\]/gi, '[Mightycraft]');
  t = t.replace(/Pterodactyl/gi, 'Mightycraft');
  return t;
}

function ansi256(n) {
  if (n < 16) return CUBE[n];
  if (n >= 16 && n <= 231) {
    const s = n - 16;
    const to = (x) => (x === 0 ? 0 : 55 + x * 40);
    return `rgb(${to(Math.floor(s / 36))}, ${to(Math.floor((s % 36) / 6))}, ${to(s % 6)})`;
  }
  if (n >= 232 && n <= 255) {
    const v = 8 + (n - 232) * 10;
    return `rgb(${v}, ${v}, ${v})`;
  }
  return '#cccccc';
}

function applySgr(codes, prev) {
  const next = { ...prev };
  const parts = String(codes || '0').split(';').map((p) => p.trim());
  let i = 0;
  while (i < parts.length) {
    const code = parts[i];
    switch (code) {
      case '0':
      case '':
        next.color = undefined;
        next.backgroundColor = undefined;
        next.bold = false;
        next.dim = false;
        next.italic = false;
        next.underline = false;
        next.strikethrough = false;
        next.inverse = false;
        break;
      case '1':
        next.bold = true;
        break;
      case '2':
        next.dim = true;
        break;
      case '3':
        next.italic = true;
        break;
      case '4':
        next.underline = true;
        break;
      case '7':
        next.inverse = true;
        break;
      case '9':
        next.strikethrough = true;
        break;
      case '22':
        next.bold = false;
        next.dim = false;
        break;
      case '23':
        next.italic = false;
        break;
      case '24':
        next.underline = false;
        break;
      case '27':
        next.inverse = false;
        break;
      case '29':
        next.strikethrough = false;
        break;
      case '39':
        next.color = undefined;
        break;
      case '49':
        next.backgroundColor = undefined;
        break;
      case '38':
        if (parts[i + 1] === '5' && parts[i + 2]) {
          next.color = ansi256(parseInt(parts[i + 2], 10));
          i += 2;
        } else if (parts[i + 1] === '2' && parts[i + 4]) {
          next.color = `rgb(${parseInt(parts[i + 2], 10)}, ${parseInt(parts[i + 3], 10)}, ${parseInt(parts[i + 4], 10)})`;
          i += 4;
        }
        break;
      case '48':
        if (parts[i + 1] === '5' && parts[i + 2]) {
          next.backgroundColor = ansi256(parseInt(parts[i + 2], 10));
          i += 2;
        } else if (parts[i + 1] === '2' && parts[i + 4]) {
          next.backgroundColor = `rgb(${parseInt(parts[i + 2], 10)}, ${parseInt(parts[i + 3], 10)}, ${parseInt(parts[i + 4], 10)})`;
          i += 4;
        }
        break;
      default:
        if (FG[code]) next.color = FG[code];
        else if (BG[code]) next.backgroundColor = BG[code];
        break;
    }
    i += 1;
  }
  return next;
}

export function parseAnsi(raw) {
  const text = preprocess(raw);
  const out = [];
  const re = /\u001b\[([0-9;]*)m/gi;
  let last = 0;
  let style = {};
  let match;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      const slice = text.slice(last, match.index);
      if (slice) out.push({ text: slice, ...style });
    }
    style = applySgr(match[1] || '0', style);
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    const slice = text.slice(last);
    if (slice) out.push({ text: slice, ...style });
  }
  if (!out.length && text) out.push({ text });
  return out;
}

function styled(seg) {
  return Boolean(seg.color || seg.backgroundColor || seg.inverse);
}

function paperLine(text, key) {
  const hit = text.match(LEVEL_LINE);
  if (hit) {
    const tag = hit[1] || hit[4];
    const mid = hit[2] || hit[5];
    const rest = hit[3] || hit[6];
    let color = '#7f848e';
    let bold = false;
    for (const level of LEVELS) {
      if (level.regex.test(tag)) {
        color = level.color;
        bold = Boolean(level.bold);
        break;
      }
    }
    return html`
      <${Fragment}>
        <span style=${{ color, fontWeight: bold ? 'bold' : undefined }}>${tag}:</span>
        <span style=${hit[1] !== undefined ? { color: '#7f848e' } : undefined}>${mid}</span>
        <span>${rest}</span>
      <//>
    `;
  }
  if (/\*{3}\s.*\s\*{3}/.test(text)) {
    return html`<span key=${key} style=${{ color: '#e5c07b', fontWeight: 'bold' }}>${text}</span>`;
  }
  if (/^container@\S+/.test(text)) {
    const cut = text.indexOf(' ');
    if (cut === -1) return html`<span key=${key} style=${{ color: '#61afef', fontWeight: 'bold' }}>${text}</span>`;
    return html`
      <${Fragment}>
        <span style=${{ color: '#61afef', fontWeight: 'bold' }}>${text.slice(0, cut)}</span>
        <span style=${{ color: '#98c379' }}>${text.slice(cut)}</span>
      <//>
    `;
  }
  return html`<span key=${key}>${text}</span>`;
}

function segmentStyle(seg) {
  const style = {};
  if (seg.inverse) {
    // Inverse swaps fg and bg, so unstyled text takes the colour of the log
    // surface itself (`.mcsh-con-log`) and not whatever the page behind it is.
    style.color = seg.backgroundColor || '#0c0c0c';
    style.backgroundColor = seg.color || '#cccccc';
  } else {
    if (seg.color) style.color = seg.color;
    if (seg.backgroundColor) style.backgroundColor = seg.backgroundColor;
  }
  if (seg.bold) style.fontWeight = 'bold';
  if (seg.dim) style.opacity = 0.5;
  if (seg.italic) style.fontStyle = 'italic';
  if (seg.underline || seg.strikethrough) {
    style.textDecoration = [seg.underline && 'underline', seg.strikethrough && 'line-through']
      .filter(Boolean)
      .join(' ');
  }
  return style;
}

function paint(raw) {
  const segs = parseAnsi(raw);
  return segs.map((seg, i) => {
    if (!styled(seg) && !seg.bold && !seg.dim) return html`<${Fragment} key=${i}>${paperLine(seg.text, i)}</${Fragment}>`;
    return html`<span key=${i} style=${segmentStyle(seg)}>${seg.text}</span>`;
  });
}

function linkify(raw) {
  URLS.lastIndex = 0;
  const parts = [];
  let last = 0;
  let match;
  const re = new RegExp(URLS.source, 'g');
  while ((match = re.exec(raw)) !== null) {
    if (match.index > last) parts.push(raw.slice(last, match.index));
    parts.push({ href: match[0] });
    last = re.lastIndex;
  }
  if (last < raw.length) parts.push(raw.slice(last));
  if (!parts.length) return paint(raw);
  return parts.map((part, i) => {
    if (typeof part === 'string') return html`<span key=${i}>${paint(part)}</span>`;
    return html`
      <a
        key=${i}
        href=${part.href}
        target="_blank"
        rel="noopener noreferrer"
        class="mcsh-con-link"
        onClick=${(e) => e.stopPropagation()}
      >${part.href}</a>
    `;
  });
}

export function renderConsoleLine(raw) {
  URLS.lastIndex = 0;
  return URLS.test(raw) ? linkify(raw) : paint(raw);
}
