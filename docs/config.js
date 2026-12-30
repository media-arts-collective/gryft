/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only

  /* The payment for one ride, $10: a payment company's https page. The price is on
     that page and nowhere on this site, so a new price is a new link here. It has to
     send people back to https://gryft.kreweofvaporwave.com/?paid after they pay.
     Empty, and nobody is asked to pay. Never put a secret key or a card number here:
     everyone can read this file. */
  pay: 'https://buy.stripe.com/14A00lcf37fm6V330e9IQ04',
};
