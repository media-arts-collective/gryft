/* What tools/live.mjs changes, and what test/charge.html changes to try it. */
export const SHUT = "connect-src 'none'; form-action 'none'; frame-src 'none'; img-src 'self' data: https://tile.openstreetmap.org",
  OPEN = "connect-src https://script.google.com https://script.googleusercontent.com https://api.stripe.com; form-action 'none'; frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com; img-src 'self' data: https://tile.openstreetmap.org https://*.stripe.com";
export const page = (h, on) => h.replace(on ? SHUT : OPEN, on ? OPEN : SHUT).replace(/lib\/terms(-paid)?\.js/, on ? 'lib/terms-paid.js' : 'lib/terms.js');
export const config = (c, url) => c.replace(/^  server: '[^']*',/m, `  server: '${url}',`);
