/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only

  /* The payment: asked for by the Ride button, once per phone. Take the whole part
     out and nobody is asked to pay.
       price: the only place the price is written. It has to match the link, and say
              so when it repeats: '$10/month'.
       link:  a payment company's https page. It has to send people back to
              https://gryft.kreweofvaporwave.com/?paid after they pay.
     Never put a secret key or a card number here: everyone can read this file. */
  pass: { price: '$10/month', link: 'https://buy.stripe.com/28E5kFdj72Z6env44i9IQ02' },
};
