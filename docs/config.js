/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: '',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: '',     // used by the driver page only

  /* The season pass: one payment, asked for by the Ride button and remembered on
     that phone. Take the whole part out and nobody is asked to pay.
     link: a payment company's https page. It has to send people back to
           https://gryft.kreweofvaporwave.com/?paid after they pay.
     test: true shows a pretend prompt marked "Test" while link is empty. It charges nothing.
     Never put a secret key or a card number here: everyone can read this file. */
  pass: {
    price: '$100',
    link: '',
    test: true
  }
};
