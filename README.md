# Gryft

A gag ride app for the Krewe of Vaporwave's Mardi Gras 2027 chariot. Riders see the chariot on a map and hail it. The driver logs in and shares the chariot's location.

Nothing is online yet. It passes tests in two desktop browsers against a local copy of Firebase. It hasn't been tried on real phones or on the real street map.

| Page | Address once it's live |
|---|---|
| Riders (goes in the QR code) | `gryft.kreweofvaporwave.com` |
| Driver, with a login | `gryft.kreweofvaporwave.com/driver/` |
| Tipping, a joke, no real money | `gryft.kreweofvaporwave.com/tip/` |

## What's here

- `docs/` is the whole website. Plain HTML and JavaScript, no build step.
- `docs/config.js` is the only file to fill in.
- `database.rules.json` decides who can read and write locations.
- `test/` has the tests. They need Node, the Firebase command line tools and a headless Chromium. See the comment in `test/run.sh`.

## Set it up

It needs no payment card. The database and the pages can be set up separately. They meet in `docs/config.js`.

### The database

1. In the [Firebase console](https://console.firebase.google.com), create a project. Stay on the free Spark plan. Analytics can stay off.
2. Security > Authentication > Get started > turn on Email/Password.
3. Authentication > Users > Add user, for whoever carries the driver phone, with a long password. Copy the User UID. Never put the password in this repository.
4. Databases & Storage > Realtime Database > Create database, in locked mode.
5. Realtime Database > Rules: replace everything with `database.rules.json`, then Publish.
6. Realtime Database > Data: add a child called `drivers`. Inside it, add a child named with the User UID and the value `true`, without quotes. Without this, the login is refused.
7. Copy the database address from the top of that same Data tab. It ends in `firebaseio.com` or `firebasedatabase.app`.
8. Settings > General > Your apps > add a web app. Any nickname works. Then open the app's Config and copy the `apiKey` value. That's the Web API key.
9. To add another owner: Settings > Permissions > Add member, type their email, and pick Owner. They get an invitation and have to accept it.

### The pages

Until the database exists, riders see the "No chariots near you" screen and the driver page can't log in.

1. Settings > Pages > Deploy from a branch > `main` and `/docs`.
2. Settings > Pages > Custom domain. Do this before adding the domain record.
3. Add a `CNAME` record at the domain's registrar: host `gryft`, value `<owner>.github.io`, where `<owner>` is the account that holds this repository.
4. Turn on Enforce HTTPS when GitHub offers it. Phones only share a location with an https page.

### Where they meet

Put the database address (step 7) and the Web API key (step 8) in `docs/config.js`, as `database` and `webKey`. The web key isn't a password, and Google says it can sit in a page's code while it's restricted to Firebase services. The rules protect the data.

## Check that it works

- Open the rider page with no ride running. It says "No chariots near you".
- Log in on the driver page on one phone, allow location, press Start.
- The chariot appears on another phone. Hail it, then press the dot and Pickup on the driver phone.
- Press Stop. The chariot disappears from the rider page.
- Try an iPhone and an Android phone, outdoors, each as driver and rider. Leave the driver phone untouched for 30 minutes and see that it stays awake.

## Good to know

- The chariot shows only during a ride. A location older than 5 minutes is withheld.
- Only a listed driver can see riders, and only while they hail.
- The free plan allows 100 phones connected at once (Firebase's pricing page, Dec 28, 2026).
- Text rule for any new screen: no prose, no slogans, 5 words a screen.
