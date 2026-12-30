/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only

  /* The first page charges nobody and sends nothing anywhere. Its price, in cents, by how many are
     waiting: from this many on, about this price, give or take. Who is waiting: lib/surge.js. */
  surge: [{ from: 0, price: 1, noise: 1 }, { from: 3, price: 500, noise: 10 }, { from: 6, price: 1000, noise: 20 }],
  /* Gryft's server, an address that starts with https://script.google.com/macros/s/. While it is
     empty, everybody gets the pretend ride and nobody can be charged. Put it in and take it out with
     tools/live.mjs, which also opens and shuts the two pages for it, and for Stripe. */
  server: '',

  /* Real rides, for phones that opened the krewe link: after Ride the driver sees where they are, and
     can pick them up. false: nothing leaves the phone. tools/live.mjs rides on. */
  rides: true,

  /* The two fees, in cents, once each at most: for Cancel, and for not walking. Not walking is
     standing still for `still` seconds, with the page open and the phone's location shared. */
  fees: { cancel: 500, still: 500 }, still: 120,

  /* Gryft Lux for members in good standing: the server in server/lux/, an address like the one above, and
     nothing to do with it. Empty: nobody can ask for a link of their own. tools/lux.mjs puts it in. */
  lux: '',

  /* Gryft Lux: phones that get the real thing, in lux/. The shared links, from before members had their own. tools/lux.mjs shared off. Whoever bought the season pass, and guests. Each has one
     private link, the site's address with ?pass= and a long random code. These are
     fingerprints (SHA-256) of the codes, which can't be turned back into them. Never put
     a code or a link itself in this repository: anyone who has it can call the chariot.
     Take a line out, and every phone that used that link gets the first page again. */
  passes: [
    '750085cb3e95334f78433df10954888019b8a62bfcc2fc5bb7d5dd8980ee88fb',     // buyers
    '8574ec3555e49e72bb0605d4dbdbf904a271331c6883b4e9996455c89042e676',     // guests
  ],
};
