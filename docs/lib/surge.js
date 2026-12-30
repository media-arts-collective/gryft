/* The price of the pretend ride: $10.00, going up and down in steps of 10%. Nobody books anything
   there, so the step comes from the clock and is the same on every phone at the same minute: a slow
   wave and a quicker one, between five steps down, about $6, and five up, about $16. The price ends in
   9/100 of a cent, or in a bar for digits that go on forever.
   With #surge it climbs by itself from $10.00 to eight steps up, about $21, and falls again, so that
   it can be watched. A real charge has its price from the server, where a booking really is one step
   up, and a day one step down. */
'use strict';
const surge_price = n => ({ cents: Math.round(1000 * 1.1 ** n), tail: n % 2 ? 'bar' : '9/100' });
const surge_step = ms => { const t = ms / 60000; return Math.max(-5, Math.min(5, Math.round(3 * Math.sin(t / 7) + 2.4 * Math.sin(t / 2.9 + 1)))); };
const surge_show = k => 8 - Math.abs(8 - k % 16);
