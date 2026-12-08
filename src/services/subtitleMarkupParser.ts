/**
 * Safe, zero-DOM parser for SRT inline <font color=...>...</font> markup.
 *
 * Security notes:
 * - Never injects raw HTML into the DOM; produces structured plain-text segments
 *   rendered strictly through React text nodes.
 * - Validates color values against a strict allowlist (hex, rgb/rgba, and
 *   standard CSS named colors) to prevent CSS injection.
 */

export interface SubtitleTextSegment {
  text: string;
  /** Validated CSS color string from <font color=...>, or null to inherit style.fontColor */
  color: string | null;
}

const HEX_WITH_HASH_REGEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const BARE_HEX_REGEX = /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_RGBA_REGEX =
  /^rgba?\(\s*(?:100%|\d{1,2}%|\d{1,3})\s*,\s*(?:100%|\d{1,2}%|\d{1,3})\s*,\s*(?:100%|\d{1,2}%|\d{1,3})(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;

/** Complete set of standard CSS named colors (lowercase) */
const CSS_NAMED_COLORS = new Set<string>([
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black',
  'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse',
  'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan',
  'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta',
  'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink',
  'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen',
  'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow',
  'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender',
  'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
  'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon',
  'lightseagreen', 'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue',
  'lightyellow', 'lime', 'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine',
  'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen', 'mediumslateblue',
  'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
  'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange',
  'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred',
  'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple',
  'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen',
  'seashell', 'sienna', 'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow',
  'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet',
  'wheat', 'white', 'whitesmoke', 'yellow', 'yellowgreen',
]);

/** Matches opening <font ...> or closing </font> tags (case-insensitive) */
const FONT_TAG_REGEX = /<(\/?)font\b([^>]*)>/gi;

/** Matches color= attribute with double quotes, single quotes, or unquoted value */
const COLOR_ATTR_REGEX = /\bcolor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"'/]+))/i;

/**
 * Validates and normalizes an inline <font color=...> attribute value.
 * Supports:
 * - #RGB, #RGBA, #RRGGBB, #RRGGBBAA
 * - Bare hex without # (e.g. ff00aa, 0f8) -> normalized to #ff00aa
 * - Standard CSS named colors (e.g. yellow, cyan, gold)
 * - rgb(...) / rgba(...)
 * Returns null if the color value is invalid or unsafe.
 */
export function sanitizeInlineFontColor(rawValue: string): string | null {
  if (typeof rawValue !== 'string') return null;
  let cleaned = rawValue.trim();

  // Strip a single matching pair of quotes if still present
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (!cleaned || cleaned.length > 64) return null;

  if (HEX_WITH_HASH_REGEX.test(cleaned)) {
    return cleaned.toLowerCase();
  }

  const lower = cleaned.toLowerCase();
  if (CSS_NAMED_COLORS.has(lower)) {
    return lower;
  }

  if (BARE_HEX_REGEX.test(cleaned)) {
    return `#${lower}`;
  }

  if (RGB_RGBA_REGEX.test(cleaned)) {
    return cleaned;
  }

  return null;
}

function appendSegment(segments: SubtitleTextSegment[], text: string, color: string | null): void {
  if (text.length === 0) return;
  const last = segments[segments.length - 1];
  if (last && last.color === color) {
    last.text += text;
  } else {
    segments.push({ text, color });
  }
}

/**
 * Parses SRT subtitle text containing <font color=xx>...</font> tags into flat styled segments.
 * Supports nested tags, quoted/unquoted attributes, bare hex colors, CSS color names,
 * unclosed tags, and multi-line content. Any non-<font> markup stays literal plain text.
 */
export function parseSubtitleMarkup(rawText: string): SubtitleTextSegment[] {
  if (!rawText) return [];

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const segments: SubtitleTextSegment[] = [];
  const colorStack: (string | null)[] = [];

  FONT_TAG_REGEX.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = FONT_TAG_REGEX.exec(normalized)) !== null) {
    const matchStart = match.index;
    const isClosing = match[1] === '/';
    const rawAttrs = match[2] ?? '';
    const currentColor = colorStack.length > 0 ? colorStack[colorStack.length - 1] : null;

    if (matchStart > lastIndex) {
      appendSegment(segments, normalized.slice(lastIndex, matchStart), currentColor);
    }

    if (isClosing) {
      if (colorStack.length > 0) {
        colorStack.pop();
      }
    } else {
      const attrMatch = COLOR_ATTR_REGEX.exec(rawAttrs);
      const rawColor = attrMatch ? (attrMatch[1] ?? attrMatch[2] ?? attrMatch[3] ?? '') : '';
      const validColor = sanitizeInlineFontColor(rawColor);
      colorStack.push(validColor ?? currentColor);
    }

    lastIndex = FONT_TAG_REGEX.lastIndex;
  }

  if (lastIndex < normalized.length) {
    const currentColor = colorStack.length > 0 ? colorStack[colorStack.length - 1] : null;
    appendSegment(segments, normalized.slice(lastIndex), currentColor);
  }

  return segments;
}

/**
 * Strips <font ...> and </font> markup and returns only visible subtitle text.
 */
export function stripSubtitleMarkup(rawText: string): string {
  const segments = parseSubtitleMarkup(rawText);
  return segments.map((s) => s.text).join('');
}

/**
 * Returns the unique validated inline colors present in a subtitle block (up to maxColors).
 */
export function extractInlineFontColors(rawText: string, maxColors = 4): string[] {
  const segments = parseSubtitleMarkup(rawText);
  const seen = new Set<string>();
  const colors: string[] = [];

  for (const seg of segments) {
    if (seg.color && seg.text.trim().length > 0 && !seen.has(seg.color)) {
      seen.add(seg.color);
      colors.push(seg.color);
      if (colors.length >= maxColors) break;
    }
  }
  return colors;
}

/**
 * Splits parsed segments by newline into per-line segment lists while preserving
 * colors that span across line breaks.
 */
export function splitSegmentsIntoLines(segments: SubtitleTextSegment[]): SubtitleTextSegment[][] {
  const lines: SubtitleTextSegment[][] = [[]];

  for (const seg of segments) {
    const parts = seg.text.split('\n');
    for (let i = 0; i < parts.length; i += 1) {
      if (i > 0) {
        lines.push([]);
      }
      if (parts[i].length > 0) {
        lines[lines.length - 1].push({ text: parts[i], color: seg.color });
      }
    }
  }

  return lines;
}

/**
 * Reveals styled segments progressively by visible character ratio (0..1) for typewriter mode,
 * preserving inline <font color=...> styles without ever exposing raw tag characters.
 */
export function sliceSegmentsForTypewriter(
  segments: SubtitleTextSegment[],
  visibleCharRatio: number,
): SubtitleTextSegment[] {
  if (visibleCharRatio >= 0.999) return segments;
  if (visibleCharRatio <= 0 || segments.length === 0) return [];

  const totalChars = segments.reduce((sum, seg) => sum + Array.from(seg.text).length, 0);
  if (totalChars === 0) return [];

  let remaining = Math.max(1, Math.ceil(totalChars * visibleCharRatio));
  const sliced: SubtitleTextSegment[] = [];

  for (const seg of segments) {
    if (remaining <= 0) break;
    const chars = Array.from(seg.text);
    if (chars.length <= remaining) {
      sliced.push(seg);
      remaining -= chars.length;
    } else {
      sliced.push({ text: chars.slice(0, remaining).join(''), color: seg.color });
      remaining = 0;
    }
  }

  return sliced;
}
