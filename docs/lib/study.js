/* The price study, for the economics paper. Its own box, beside the one for the terms and never ticked
   for anybody: without it a ride is the same as ever. Only on a phone that pays, and only while the
   server asks for exactly these words. What the server does with it: coin() and noted() in server/Code.gs.
   v is a fingerprint of the words: node tools/study.mjs writes it here and into the server. */
'use strict';
const STUDY = { v: 'study df2313b2cccac185', title: 'Price study', says: [
  'Tick this and a coin decides, after you press Ride, whether you pay or ride free. You never pay more than the price shown.',
  'We keep eight facts about a ride: a random code, the event, paid or free, the price, how many riders were ahead of you, how far the chariot was, how much of that way you walked, and how it ended and what you paid.',
  'We don\'t keep your name, phone, card, location or the time with them. We may publish what groups of riders did.',
  'Don\'t tick it, and your ride and its price stay the same. It\'s only for people 18 or older.',
  'To take a ride out again, send its code to gryft@kreweofvaporwave.com by February 28, 2027. Your codes are kept here, on this phone.'] };
const study_codes = () => { try { return JSON.parse(localStorage.getItem('gryft.codes')) || []; } catch { return []; } };
function study_keep(code) { if (!code || study_codes().includes(code)) return; try { localStorage.setItem('gryft.codes', JSON.stringify([...study_codes(), code].slice(-50))); } catch { /* private window */ } }
/* Puts the box above `before` and the words, folded away, above `under`. asks: what the server sent with
   the price. joined() is what goes along with Ride: the words' name, or nothing. */
function study_box({ before, under }) {
  const el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
  const tick = el('input', { type: 'checkbox', id: 'join' }), says = el('section', { id: 'study', hidden: true }), more = el('button', { type: 'button', id: 'what', textContent: 'Study' }), row = el('div', { id: 'joining', hidden: true }, tick, more);
  tick.setAttribute('aria-label', 'I am 18 or older and I agree to be in the price study'); more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'study');
  more.onclick = () => { says.hidden = !says.hidden; more.setAttribute('aria-expanded', !says.hidden); if (!says.hidden) { draw(); says.scrollIntoView({ block: 'nearest' }); } };
  tick.onchange = () => { if (tick.checked && says.hidden) more.onclick(); };      // nobody joins without the words on the screen
  const draw = () => says.replaceChildren(el('h2', { textContent: STUDY.title }), ...STUDY.says.map(t => el('p', { textContent: t })), ...(study_codes().length ? [el('p', { textContent: study_codes().join(', ') })] : []));
  before.before(row); under.before(says); draw();
  return { show(asks) { const on = asks === STUDY.v; row.hidden = !on; if (!on) { tick.checked = false; says.hidden = true; more.setAttribute('aria-expanded', 'false'); } }, joined: () => !row.hidden && tick.checked ? STUDY.v : undefined };
}
