import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const sourceRoot = path.resolve('src');
const tailwindTheme = fs.readFileSync(path.resolve('node_modules/tailwindcss/theme.css'), 'utf8');
const pageBackground = [17 / 255, 24 / 255, 39 / 255]; // Prep404 dark canvas #111827

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(entryPath) : entryPath.endsWith('.tsx') ? [entryPath] : [];
  });
}

function linearize(channel) {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb) {
  const [red, green, blue] = rgb.map(linearize);
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function slateRgb(tone) {
  const token = tailwindTheme.match(new RegExp(`--color-slate-${tone}:\\s*oklch\\(([^)]+)\\)`));
  assert.ok(token, `Tailwind slate-${tone} color token must exist`);
  const [lightness, chroma, hue] = token[1].trim().split(/\s+/).map((value) => Number.parseFloat(value));
  const L = token[1].includes('%') ? lightness / 100 : lightness;
  const angle = hue * Math.PI / 180;
  const a = chroma * Math.cos(angle);
  const b = chroma * Math.sin(angle);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((channel) => Math.max(0, Math.min(1, channel)));
  return linear.map((channel) => channel <= 0.0031308
    ? channel * 12.92
    : 1.055 * channel ** (1 / 2.4) - 0.055);
}

function contrastRatio(foreground, background) {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

test('Admin slate text utilities meet WCAG AA contrast on the dark surface', () => {
  const usages = [];
  for (const file of sourceFiles(sourceRoot)) {
    const source = fs.readFileSync(file, 'utf8');
    const expression = /(?:placeholder:)?text-slate-((?:4|5|6|7)\d{2})(?:\/(\d+))?/g;
    for (const match of source.matchAll(expression)) {
      const line = source.slice(0, match.index).split('\n').length;
      usages.push({ file: path.relative(sourceRoot, file), line, tone: match[1], opacity: Number(match[2] ?? 100) / 100 });
    }
  }

  assert.ok(usages.length > 0, 'expected to find Admin slate text utilities');
  const failures = usages.flatMap(({ file, line, tone, opacity }) => {
    const rgb = slateRgb(tone).map((channel, index) => channel * opacity + pageBackground[index] * (1 - opacity));
    const ratio = contrastRatio(rgb, pageBackground);
    return ratio >= 4.5 ? [] : [`${file}:${line} text-slate-${tone}${opacity < 1 ? `/${opacity * 100}` : ''} (${ratio.toFixed(2)}:1)`];
  });

  assert.deepEqual(failures, [], failures.join('\n'));
});
