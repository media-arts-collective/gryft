/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only

  /* Gryft's server, an address that starts with https://script.google.com/macros/s/. While it is
     empty, everybody gets the pretend ride and nobody can be charged. The pretend ride's price is in
     lib/surge.js, and a real one comes from the server. Put the address in and take it out with
     tools/live.mjs, which also opens and shuts the two pages for it, and for Stripe. */
  server: 'https://script.google.com/macros/s/AKfycbx4D5voJQ5DNa5-rBA2tqto3-0y-WDgALvHm2L-DjvjaVOxZ4ea3_4HG2xfrBAhXDRh/exec',

  /* Real rides, for phones that opened the krewe link: after Ride the driver sees where they are, and
     can pick them up. false: nothing leaves the phone. tools/live.mjs rides on. */
  rides: true,

  /* Gryft Lux for members in good standing: the server in server/lux/, an address like the one above, and
     nothing to do with it. Empty: nobody can ask for a link of their own. tools/lux.mjs puts it in. */
  lux: 'https://script.google.com/macros/s/AKfycbxdy65SU1SJELRJXfWjuEt35rbuxMM-y0vH-ykcu84PJJXS_gGSLfkYFvop9i7yjok/exec',

  /* The $100 page. No page leads there now: whoever asks for a Lux link and isn't in good standing goes to
     pedal/. Paid, it sends them back with the first of the shared links below, so that one has to stay. */
  dues: 'https://buy.stripe.com/aFa8wRbaZ9nu93bgR49IQ05',

  /* Gryft Lux: phones that get the real thing, in lux/. The shared links. Whoever bought the season pass, and guests. Each has one
     private link, the site's address with ?pass= and a long random code. These are
     fingerprints (SHA-256) of the codes, which can't be turned back into them. Never put
     a code or a link itself in this repository: anyone who has it can call the chariot.
     Take a line out, and every phone that used that link gets the first page again. */
  passes: [
    '750085cb3e95334f78433df10954888019b8a62bfcc2fc5bb7d5dd8980ee88fb',     // buyers
    '8574ec3555e49e72bb0605d4dbdbf904a271331c6883b4e9996455c89042e676',     // guests
  ],
};
