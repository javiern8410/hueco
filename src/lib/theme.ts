// Light and dark mode. The choice lives in the visitor's browser only
// (localStorage, no cookie, nothing sent to the server); without a choice,
// the page follows the system setting.

export const THEME_KEY = "guardahora-theme";
export type Theme = "light" | "dark";

/**
 * Runs inline in <head>, before the first paint, so a dark page never flashes white.
 * Kept tiny and dependency-free: it is a string, not a module.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;
