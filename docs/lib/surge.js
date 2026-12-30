/* The price of a ride by how many people are waiting, from `surge` in config.js: about 1 cent with
   nobody much around, about $5 from 3 waiting, about $10 from 6. Each price is drawn with a little
   noise, two decimals, and ends in 9/100 of a cent or in a bar for digits that go on forever.
   Nobody really waits, since no ride comes. The number waiting is made up from the clock, the same
   on every phone at the same minute: a slow wave and a quicker one, so it's quiet about half of the
   time. With #surge it climbs from 0 to 8 and back down, so that the whole model can be watched.
   Only the pretend ride uses this. A real charge has its price from the server. */
'use strict';
const surge_step = (list, n) => list.filter(s => n >= s.from).pop();
function surge_price(list, n) { const s = surge_step(list, n); return { cents: Math.max(1, s.price - s.noise + Math.floor(Math.random() * (2 * s.noise + 1))), tail: Math.random() < .5 ? '9/100' : 'bar' }; }
const surge_crowd = ms => { const t = ms / 60000; return Math.max(0, Math.min(8, Math.round(2.6 + 3 * Math.sin(t / 7) + 2.4 * Math.sin(t / 2.9 + 1)))); };
const surge_show = k => [0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1][k % 16];
