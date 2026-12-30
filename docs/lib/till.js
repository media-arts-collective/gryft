/* Paying inside the page. The card form is Stripe's own, in a frame of theirs, so no card
   number ever reaches this site. The price is the server's: see server/Code.gs. */
'use strict';
/* One question to the server. Throws when it is away, switched off, or not set up. */
async function server(what, more = {}, ms = 25000) {
  if (!window.GRYFT.server) throw new Error('no server');
  const r = await fetch(window.GRYFT.server, { method: 'POST', body: JSON.stringify({ do: what, ...more, ...window.GRYFT.trial }), signal: within(ms) });
  if (!r.ok) throw new Error('server ' + r.status);
  const a = await r.json();
  if (!a || a.off || a.error) throw new Error('server ' + (a && a.error || 'off'));
  return a;
}

let stripeJs = null;
const getStripe = () => window.Stripe ? Promise.resolve() : stripeJs ||= new Promise((ok, no) => {
  const s = document.createElement('script'), fail = () => { stripeJs = null; s.remove(); no(new Error('no Stripe')); };
  s.src = 'https://js.stripe.com/endive/stripe.js'; s.onload = () => window.Stripe ? ok() : fail(); s.onerror = fail; setTimeout(() => { if (!window.Stripe) fail(); }, 12000);
  document.head.append(s);
});
/* Puts the form in `box`. press() pays: call it straight from the button, or Apple Pay won't
   open. send(token) gives the token to the server, and send() asks how it went. Answers the
   server's last word, or null when nothing was paid. held: only a hold on the card, see ride() in the server. */
async function till({ key, cents, box, no, button, held, send }) {
  await getStripe();
  const stripe = window.Stripe(key), elements = stripe.elements({ mode: 'payment', amount: cents, currency: 'usd', allowedPaymentMethodTypes: ['card'], ...(held && { captureMethod: 'manual' }),
    appearance: { variables: { colorPrimary: '#0b7f7a', colorText: '#2a0a48', borderRadius: '14px', fontSizeBase: '17px' } } });
  const form = elements.create('payment', { layout: { type: 'accordion', defaultCollapsed: false, radios: 'auto', spacedAccordionItems: true }, wallets: { applePay: 'auto', googlePay: 'auto', link: 'never' }, terms: { card: 'never' } });
  form.mount(box);
  let busy = false;
  const wrong = t => { no.textContent = t || ''; no.hidden = !t; };
  /* The answer can get lost. Then ask how it went: the server never takes the money twice. */
  async function sure(token) {
    for (let n = 0; ; n++) { try { return await send(n ? undefined : token); } catch (e) { if (n > 4) throw e; await new Promise(r => setTimeout(r, 1500 + n * 1500)); } }
  }
  return {
    get busy() { return busy; },
    set(c) { elements.update({ amount: c }); },
    async press() {
      if (busy) return null;
      busy = button.disabled = true; wrong();
      try {
        const a = await elements.submit(); if (a.error) { if (a.error.type !== 'validation_error') wrong(a.error.message); return null; }
        const t = await stripe.createConfirmationToken({ elements, params: { return_url: location.href.split(/[?#]/)[0] } }); if (t.error) { wrong(t.error.message); return null; }
        let r = await sure(t.confirmationToken.id), why = '';
        if (r.action) { const n = await stripe.handleNextAction({ clientSecret: r.action }); why = n.error ? n.error.message : ''; r = await sure(); }       // the bank asks the rider something
        if (r.no || why && !r.ok) wrong(r.no || why);
        return r;
      } catch { return null; } finally { busy = button.disabled = false; }
    },
    close() { wrong(); try { form.destroy(); } catch { /* gone already */ } box.replaceChildren(); },
  };
}

/* What a ride came to goes to the server at the end, again and again until it has it. Kept on the
   phone as gryft.owed: [{ id, fees }]. */
let paying = 0;
const owed = () => { try { return JSON.parse(localStorage.getItem('gryft.owed')) || []; } catch { return []; } };
async function pay_up() {
  clearTimeout(paying);
  for (const o of owed()) try { await server('end', o); localStorage.setItem('gryft.owed', JSON.stringify(owed().filter(p => p.id !== o.id))); } catch { paying = setTimeout(pay_up, 8000); return; }
}
