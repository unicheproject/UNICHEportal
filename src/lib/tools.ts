import { config } from '@/config'

/**
 * Web address of a tool in this environment, from the Portal's runtime config.
 *
 * @param slug - Catalogue tool slug
 * @param urls - slug → URL map; defaults to the runtime config (overridable for tests)
 * @returns the tool's home URL, or null when the tool isn't configured here (no "Open" button)
 */
export function toolUrl(slug: string, urls: Readonly<Record<string, string>> = config.toolUrls): string | null {
  return Object.hasOwn(urls, slug) ? urls[slug] : null
}

/**
 * Identity colours for authoring tools, keyed by the Catalogue tool slug. Each tool shows its colour
 * only in its own marks (project tiles and tool chips in the Portal), so users can tell at a glance
 * which tool owns a project. Colours are dark enough for white text (≥ 4.5:1) and avoid the
 * semantic status hues and uniche-violet.
 *
 * PROVISIONAL: proposed by the Portal; each tool team should confirm its own colour.
 */
const TOOL_COLOURS: Record<string, string> = {
  iguide: '#0e7490',
  museotekbox: '#c2410c',
  cospace: '#4d7c0f',
  storymaker: '#be185d',
  placemaker: '#a16207',
  'xr360-composer': '#4338ca',
  prototyper: '#1d4ed8',
  'media-editor': '#475569',
}

/** Neutral fallback for a tool the Portal doesn't know yet (gray-600). */
const FALLBACK = '#4b5563'

export function toolColour(slug: string): string {
  return TOOL_COLOURS[slug] ?? FALLBACK
}

/**
 * Two-letter monogram for a project or organisation tile: initials of the first two words,
 * skipping a leading "Demo"/"The" so similarly prefixed names still differ.
 */
export function monogram(name: string): string {
  const words = name
    .split(/[\s\-—–·:]+/)
    .filter(Boolean)
    .filter((w, i, all) => !(i === 0 && all.length > 2 && /^(demo|the)$/i.test(w)))
  const letters = (words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')
  return letters.toUpperCase() || '·'
}
