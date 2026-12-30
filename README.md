# Gryft

A gag ride app for the Krewe of Vaporwave's Mardi Gras 2027 chariot. Riders request the chariot and see it on a map once it's out. The driver logs in and shares the chariot's location.

This version passes a rehearsal in a page simulator: lost signal, dead phones, closed pages, locked screens, refused and rough locations. It hasn't been run in a real browser, on real phones or on the real street map.

| Page | Address once it's live |
|---|---|
| Rider or worker, two pictures (goes in the QR code) | `gryft.kreweofvaporwave.com` |
| Driver, with a login | `gryft.kreweofvaporwave.com/driver/` |
| Tipping, a joke, no real money | `gryft.kreweofvaporwave.com/tip/` |

## What's here

- `docs/` is the whole website. Plain HTML and JavaScript, no build step.
- `docs/config.js` is the only file to fill in.
- `docs/lib/corners.js` lists 1,265 street corners and `docs/lib/addresses.js` the house numbers on 148 streets, both from OpenStreetMap. `docs/lib/places.js` finds a typed place in them. `tools/places.html` makes the lists again.
- `database.rules.json` decides who can read and write locations.
- `test/` has the tests. They need Node, the Firebase command line tools and a headless Chromium. See the comment in `test/run.sh`. `test/where.html` tests the map and location in any browser: serve the repository and open it. The rehearsal needs only Node and the `jsdom` package: `MODS=<folder where jsdom is installed> node test/rehearse.mjs`, about 40 seconds.

## Set it up

It needs no payment card. The database and the pages can be set up separately. They meet in `docs/config.js`.

### The database

1. In the [Firebase console](https://console.firebase.google.com), create a project. Stay on the free Spark plan. Analytics can stay off.
2. Build > Authentication > Get started > turn on Email/Password.
3. Authentication > Users > Add user, for whoever carries the driver phone, with a long password. Copy the User UID. Never put the password in this repository.
4. Build > Realtime Database > Create database, in locked mode.
5. Realtime Database > Rules: replace everything with `database.rules.json`, then Publish.
6. Realtime Database > Data: add a child called `drivers`. Inside it, add a child named with the User UID and the value `true`, without quotes. Without this, the login is refused.

### The pages

Until the database exists, the Ride button is grayed out, because nothing could be sent, and the driver page can't log in.

1. Settings > Pages > Deploy from a branch > `main` and `/docs`.
2. Settings > Pages > Custom domain. Do this before adding the domain record.
3. Add a `CNAME` record at the domain's registrar: host `gryft`, value `<owner>.github.io`, where `<owner>` is the account that holds this repository.
4. Turn on Enforce HTTPS when GitHub offers it. Phones only share a location with an https page.

### Where they meet

Put the database address and the Web API key in `docs/config.js`, as `database` and `webKey`. The web key isn't a password, and Google says it can sit in a page's code while it's restricted to Firebase services. The rules protect the data.

### The first page

Two pictures and no words. The person opens the ride page, the horse opens the driver page. The choice is kept on that phone only, and the next visit skips the pictures. A way to switch belongs in a settings menu, which isn't built. While testing, open the address with `#reset` on the end.

The driver page still has one kind of login, for whoever carries the chariot's phone. Other workers stop at the login.

### Gryft Lux and Gryft Plus

The first press of Ride opens one of two passes. Gryft Lux is the season pass, one payment. Gryft Plus is paid by the month. Riders see one or the other, never both.

The driver page has the switch, Lux or Plus, on the screen after the login. It changes one setting in the database, `pass`, that every rider's page reads when Ride is pressed. Whoever is on the driver list can change it. Never set, unreadable or slower than two seconds means Lux. The setting needs the `pass` lines in `database.rules.json`.

Prices and payment links are in `docs/config.js`, Lux under `pass` and Plus under `plus`. While the Plus link is empty, the switch can't go to Plus and everyone gets Lux. The links take real money. Both have to send people back to `https://gryft.kreweofvaporwave.com/?paid`, which is set on the payment company's side. For Plus, `?paid=plus` is better: it brings Manage up even when paying ended in another browser. The prices shown are only text, so change both together.

Plus's pay screen has a link to the payment company's page for canceling or changing a card. The phone's "paid" mark doesn't expire, so a phone that paid for Plus once keeps riding after the plan is canceled, and a phone that paid for either isn't asked again after a switch. A phone that paid for Plus keeps the same link, Manage, under the Ride button, also after the switch goes back to Lux. It's a second mark on that phone, so someone with a new phone or a cleared browser needs the `manage` link from `docs/config.js` sent to them.

To turn payment off, take the whole `pass` part out. With `test: true` and an empty `link`, it's a pretend prompt marked "Test" that charges nothing.

These pages never see a card. A payment company's page takes it and sends the rider back to `?paid`. The phone then keeps a "paid" mark, which anyone can fake, so it proves nothing to the driver. The payment company's own list says who paid.

### Requests

Ride asks for a chariot whether or not one is out. The database takes requests only during a ride, so before that the rider's own page holds the request and sends it when the driver presses Start. So the page has to be on the screen after Start is pressed.

The phone keeps the open request for 10 minutes, with no position in it. A reload, a look at the tip page, or closing the page and opening it again carries on with it. Closing the page takes the rider off the driver's map until then.

### The map and the location

The ride page opens on a map of the Marigny and the blocks around it, the same for everyone. When the phone shares its location, a dot goes on the map and the box fills in with the nearest corner, from the French Quarter to the Industrial Canal and as far back as about North Broad. Anywhere else it says "Current location". Nothing is sent until Ride is pressed.

Typing a corner or an address moves the map and the dot there: "frenchmen and chartres", "2405 port st", small slips included. Corners that fit are listed under the box. A street by itself is shaded, not dotted. Enter only looks the place up. The Ride button asks for the ride. A place the page can't find leaves the map alone and still goes to the driver as words.

Computers often know their location only roughly. Worse than 200 metres is shaded as an area with no dot, and the box waits for words. Worse than 5 kilometres isn't shown.

Corners and addresses come from the lists in `docs/lib/`, so no outside service looks them up. The map pictures come from OpenStreetMap's servers. Inside the Marigny everyone asks for the same pictures. For a rider outside it, or a typed place, the map moves, so OpenStreetMap can tell roughly which area it shows.

If the rider edits the box, the driver gets the words, up to 40 characters, with the spot they name if the page found it, and never the phone's own position. The driver page puts that spot on the map and shows the words when it's pressed. For a shared location it shows the nearest corner. Rules from before December 30, 2026 take words or a spot but not both, and then the page sends the spot alone.

## Check that it works

- Open the ride page with no ride running and press Ride. The button turns to "Cancel" and the page stays as it is. Keep it open.
- Log in on the driver page on another phone, allow location, press Start.
- The chariot appears on the rider's phone, and the rider's dot on the driver phone. Press the dot, then Pickup.
- Do it again with a typed location. The words show up on the driver phone. Press them, then Pickup.
- Press Stop. The map goes away on the rider's phone.
- Try an iPhone and an Android phone, outdoors, each as driver and rider. Leave the driver phone untouched for 30 minutes and see that it stays awake.

## Good to know

- The chariot shows only during a ride. A location older than 5 minutes is withheld.
- Only a listed driver can see riders, and only while they hail. A phone in a pocket sends nothing, so after a minute its dot is faded, and after 10 minutes it's gone.
- Locations worse than 200 metres are ignored, because they put people in the wrong place. The driver page then shows the crossed pin, and the ride page shades the area and waits for words. On a phone, that's usually precise location switched off.
- If the driver phone dies, the page carries on by itself when it's opened within 30 minutes. Later than that it waits for Start.
- The free plan allows 100 phones connected at once (Firebase's pricing page, Dec 28, 2026).
- Text rule for any screen: a word is there only because the krewe asked for it or the page can't work without it. No slogans, no jokes, no made-up numbers, 5 words a screen at most.
- Trouble on the driver page is a red picture: a crossed pin for location off, crossed waves for no signal, a crossed lock for a wrong login, a moon when the phone may go to sleep. A house means the location is hidden near storage.
