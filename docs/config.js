/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only

  /* Gryft Lux, the season pass: one payment, asked for by the Ride button and remembered on
     that phone. Take the whole part out and nobody is asked to pay.
     link: a payment company's https page. It has to send people back to
           https://gryft.kreweofvaporwave.com/?paid after they pay.
     Never put a secret key or a card number here: everyone can read this file. */
  pass: {
    price: '$100',
    link: 'https://buy.stripe.com/6oUaEZ0wl2Z6gvDbwK9IQ03'
  },

  /* Gryft Plus, by the month. The switch on the driver page decides which of the
     two Ride asks for. While link is empty, the switch can't go to Plus and
     everyone gets Lux.
     link: the same kind of page as above, with the same way back.
     manage: the payment company's page to cancel or to change a card. */
  plus: {
    price: '$10',
    each: '/month',
    link: '',
    manage: 'https://billing.stripe.com/p/login/dRm00l4MB9nu7Z7dES9IQ00'
  }
};
