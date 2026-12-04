export const EXTRA_THEMES = ["cinema-noir", "technicolor", "cine-marrocos"] as const;
export const THEMES = ["light", "dark", ...EXTRA_THEMES] as const;
export type ProfileTheme = typeof THEMES[number];
export function isProfileTheme(value: unknown): value is ProfileTheme {
  return typeof value === "string" && THEMES.some(theme => theme === value);
}
export function allowedTheme(value: unknown, premium: boolean, enabled: boolean): ProfileTheme {
  if (!isProfileTheme(value)) return "light";
  return EXTRA_THEMES.some(theme => theme === value) && (!premium || !enabled) ? "dark" : value;
}
export function canRenderAd(premium: boolean, loading: boolean, hasAd: boolean) {
  return hasAd && !premium && !loading;
}
export function isFeedAdPosition(index: number) { return (index + 1) % 8 === 0; }