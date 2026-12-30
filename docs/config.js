/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only

  /* false: no chariot takes requests. The first page and the driver page are switched off, Ride
     costs nothing, and the page walks the rider to where they're going. Nothing is sent anywhere.
     true: a driver, requests, and a payment for each ride, as described below. */
  drive: false,

  /* The payment for one ride, $10: a payment company's https page. The price is on
     that page and nowhere on this site, so a new price is a new link here. It has to
     send people back to https://gryft.kreweofvaporwave.com/?paid after they pay.
     Empty, and nobody is asked to pay. Never put a secret key or a card number here:
     everyone can read this file. */
  pay: 'https://buy.stripe.com/14A00lcf37fm6V330e9IQ04',

  /* The server: a Google Apps Script on the krewe's account, whose code is server/Code.gs. While
     it answers, it sets the prices, and people pay and tip in the page. Switched off, away or
     empty, and Ride opens the page above, as before. The address is no secret, and holds none. */
  server: '',

  /* Phones that ride free: whoever bought the season pass, and guests. Each has one
     private link, the site's address with ?pass= and a long random code. These are
     fingerprints (SHA-256) of the codes, which can't be turned back into them. Never put
     a code or a link itself in this repository: anyone who has it rides free.
     Take a line out, and every phone that used that link pays again. */
  passes: [
    '750085cb3e95334f78433df10954888019b8a62bfcc2fc5bb7d5dd8980ee88fb',     // buyers
    '8574ec3555e49e72bb0605d4dbdbf904a271331c6883b4e9996455c89042e676',     // guests
  ],
};
