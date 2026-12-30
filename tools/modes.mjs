/* What tools/live.mjs changes, and what test/charge.html changes to try it. A page may talk to nobody
   but the ones named in its first lines. rides: the database, for the real chariot and krewe riders.
   on: the server and Stripe, for real charging. */
const DB = 'https://gryft-afb35-default-rtdb.firebaseio.com', MAP = 'https://tile.openstreetmap.org';
export const rule = (on, rides) => `connect-src ${[rides && DB, on && 'https://script.google.com https://script.googleusercontent.com https://api.stripe.com'].filter(Boolean).join(' ') || "'none'"}; form-action 'none'; frame-src ${on ? 'https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com' : "'none'"}; img-src 'self' data: ${MAP}${on ? ' https://*.stripe.com' : ''}`;
const LINE = /(<meta http-equiv="Content-Security-Policy" content=")[^"]*/;
/* first: only the first page talks to the database. */
export const page = (h, on, rides, first) => { if (!LINE.test(h)) throw new Error('no such line'); return h.replace(LINE, (all, a) => a + rule(on, rides && first)); };
export const config = (c, { url, rides }) => { if (url !== undefined) c = c.replace(/^  server: '[^']*',/m, `  server: '${url}',`); return rides === undefined ? c : c.replace(/^  rides: (true|false),/m, `  rides: ${rides},`); };
export const state = c => ({ on: /^  server: '[^']+',/m.test(c), rides: /^  rides: true,/m.test(c) });
