/**
 * Theme token map. Must stay identical to the colour values in styles/ui/tokens.css.
 * Each key maps to the CSS custom property `--<kebab-case key>`; a digit gets its own hyphen
 * (`surface2` -> `--surface-2`, `borderStrong` -> `--border-strong`).
 */
export type ThemeName = 'light' | 'dark'

export type ColorTokens = {
  bg: string
  surface: string
  surface2: string
  border: string
  borderStrong: string
  /** Outline of form controls; the only border that must reach 3:1 (WCAG 1.4.11). */
  controlBorder: string
  text: string
  textMuted: string
  /** Decorative only (placeholders in icons, separators). Never used for readable text. */
  textSubtle: string
  /** Links, focus ring, active nav. */
  accent: string
  /** Primary button background (white text on it). */
  accentStrong: string
  accentHover: string
  onAccent: string
  focus: string
  success: string
  warning: string
  danger: string
  /** Danger button background (white text on it). */
  dangerStrong: string
}

export const TOKENS: Record<ThemeName, ColorTokens> = {
  light: {
    bg: '#ffffff',
    surface: '#f8f9fa',
    surface2: '#f1f2f4',
    border: '#e6e7ea',
    borderStrong: '#d7d9de',
    controlBorder: '#80858e',
    text: '#111214',
    textMuted: '#5c6068',
    textSubtle: '#8a8f98',
    accent: '#4f5bd5',
    accentStrong: '#4f5bd5',
    accentHover: '#4450c0',
    onAccent: '#ffffff',
    focus: '#4f5bd5',
    success: '#167a45',
    warning: '#9a5b00',
    danger: '#c4343a',
    dangerStrong: '#c4343a',
  },
  dark: {
    bg: '#0b0c0e',
    surface: '#111214',
    surface2: '#17181b',
    border: '#23252a',
    borderStrong: '#2e3035',
    controlBorder: '#6b7078',
    text: '#edeef0',
    textMuted: '#8a8f98',
    textSubtle: '#62666d',
    accent: '#7c86ff',
    accentStrong: '#5e6ad2',
    accentHover: '#5560c7',
    onAccent: '#ffffff',
    focus: '#7c86ff',
    success: '#3fb97c',
    warning: '#e5a23b',
    danger: '#f0716f',
    dangerStrong: '#c4343a',
  },
}

export type ContrastPair = { fg: keyof ColorTokens; bg: keyof ColorTokens; min: number }

/**
 * Pairs that must meet WCAG AA in both themes: 4.5 for text, 3 for UI components and the focus ring.
 * `border` / `borderStrong` are decorative hairlines (the control outline is `controlBorder`).
 */
export const CONTRAST_PAIRS: ContrastPair[] = [
  { fg: 'text', bg: 'bg', min: 4.5 },
  { fg: 'text', bg: 'surface', min: 4.5 },
  { fg: 'text', bg: 'surface2', min: 4.5 },
  { fg: 'textMuted', bg: 'bg', min: 4.5 },
  { fg: 'textMuted', bg: 'surface', min: 4.5 },
  { fg: 'textMuted', bg: 'surface2', min: 4.5 },
  { fg: 'accent', bg: 'bg', min: 4.5 },
  { fg: 'accent', bg: 'surface', min: 4.5 },
  { fg: 'accent', bg: 'surface2', min: 4.5 },
  { fg: 'onAccent', bg: 'accentStrong', min: 4.5 },
  { fg: 'onAccent', bg: 'accentHover', min: 4.5 },
  { fg: 'onAccent', bg: 'dangerStrong', min: 4.5 },
  { fg: 'danger', bg: 'bg', min: 4.5 },
  { fg: 'danger', bg: 'surface', min: 4.5 },
  { fg: 'danger', bg: 'surface2', min: 4.5 },
  { fg: 'success', bg: 'bg', min: 4.5 },
  { fg: 'success', bg: 'surface', min: 4.5 },
  { fg: 'success', bg: 'surface2', min: 4.5 },
  { fg: 'warning', bg: 'bg', min: 4.5 },
  { fg: 'warning', bg: 'surface', min: 4.5 },
  { fg: 'warning', bg: 'surface2', min: 4.5 },
  { fg: 'controlBorder', bg: 'bg', min: 3 },
  { fg: 'controlBorder', bg: 'surface', min: 3 },
  { fg: 'controlBorder', bg: 'surface2', min: 3 },
  { fg: 'focus', bg: 'bg', min: 3 },
  { fg: 'focus', bg: 'surface', min: 3 },
  { fg: 'focus', bg: 'surface2', min: 3 },
]
