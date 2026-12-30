/* The only file you fill in. Both values are in the Firebase console, under
   Project settings and Realtime Database. README.md says where.

   The web key is not a password: Google says it may sit in a page's code, as
   long as it is restricted to Firebase services. The rules in
   database.rules.json decide who can read and write.
   Never put the driver's password here. */
window.GRYFT = {
  database: 'https://gryft-afb35-default-rtdb.firebaseio.com',   // https://something.firebaseio.com or ...firebasedatabase.app
  webKey: 'AIzaSyCg9ETL7UsXwATeHdzJqUQYeMYsLIhCkzw',     // used by the driver page only
};
