# Gryft

A gag ride app for the Krewe of Vaporwave's Mardi Gras 2027 chariot. Riders request the chariot and see it on a map once it's out. The driver logs in and shares the chariot's location.

**One kind of ride.** One word, one press, three pages. The first page looks like any ride app: where you are, where you're going, a price, Ride. What it really is stands only in the terms, folded away beside Ride, with a box to tick before Ride works. After that the server runs the ride (`server/Code.gs`), and the page shows what it says. With a chariot out, the chariot is the pickup location. With none out, the app leads you to where you're going, one spot at a time, and getting there is free. Canceling never is. At the end, and after a cancel, a loot box opens by itself. It only asks.

Two kinds of phones ride, and the ride is the same for both:

- One that opened the krewe link. It pays: the price on the screen is held on a card when Ride is pressed.
- A member's, at `/lux/`. It costs $0: the price is struck out beside $0.00, and there's no card. Only the server decides that.

Any other phone goes to the box for an email, `/lux/in/`, and is never charged. The joke out in the open, for anyone, is at `/free`: every price there is pretend, and what you type stays on the phone.

**The pickup box fills itself in** with the nearest address, worked out on the phone from the lists in `docs/lib/`, all over New Orleans (`docs/lib/here.js`). Anywhere else the names and numbers come out of OpenStreetMap's vector map (`docs/lib/streets.js`): the page asks it for a square about two kilometres wide, less than the picture of the map already gives away, and works out the rest itself. The position goes nowhere. Every answer of the phone counts, the sharper ones more, so the spot settles. Within 50 metres it's a house number, within 3 km a corner or a block. Rougher than that leaves the box empty, its dot crossed out. An empty box asks again when it's tapped, and so does Ride. A ride can start and end anywhere, at any distance.

**The walk.** From the French Quarter to the Industrial Canal it goes by the corners in `docs/lib/corners.js`, checked for rails and water. Everywhere else it goes by the open map's streets and footpaths: no motorway, no way that says no walking, no long bridge meant for cars, no stop beside rails. With no answer from the map there is no way on the screen.

**Standing still.** While there's a way to go the ride says "Head to the pickup location". After a minute on one spot away from it, a pop-up counts down: "Ride will automatically cancel in 60s". 25 metres on, or at the spot, it's gone. At zero the server cancels the ride and charges the full price, if it finds the same itself from the places it has, and the countdown was on the screen for the whole minute. A phone that isn't sharp, has no signal, was asleep, or has no way to follow is never counted down, and neither is a ride with a typed start.

**Cancel** asks "Are you sure?", and what it costs stands on the button that does it. The amount is the server's.

**The words.** `tools/lint.mjs` lets three words on the pages, a tenth of what there was. Words that Guy asked for himself are marked in the page and counted apart, seven at most in one place. It was five until the pop-up, which has seven.

**The price** is what people book it at, see Real charging. It ends like a gas station's price or in a repeating bar, and a card is charged the plain cents. The made up one on `/free` goes up and down around $10 in steps of a tenth, by the clock (`docs/lib/surge.js`).

**The linter.** `node tools/lint.mjs` counts the words people see, the pages, and the buttons with words. More than a tenth of the 36 words there were on December 30, 2026, a fourth page or a second button, and it fails. `node tools/publish.mjs <pull request>` runs it on what would go live, and merges only if it passes. Publish no other way.

**Gryft Lux is the real thing.** A phone that opened a Lux link rides for $0, and sees where the chariot is before Ride too, once it's out. Members in good standing get a link of their own by email: `server/lux/README.md`. Switched off until `lux` in `docs/config.js` has an address.

It's the first page, not one of its own. `docs/lux/index.html` opens `docs/index.html` at the address `/lux/`, marked with `class="lux"`, and adds three files that only a member's phone needs. So a change to the first page is a change to Lux too. The ride is the same. What the mark changes stands in the first page, at `LUX` and `.lux`:

- It costs $0, whatever happens: no card, and no box to tick. The price is there, struck out. A Lux ride doesn't put the price up for others, and its record says `lux`.
- The real chariot is on the map before Ride (`docs/lib/hail.js`).
- Terms are Lux's own two lines, in the same file. They go away after the first Ride, like the first page's, until a word of them changes.
- A press on the rider shows the driver where they are, and under it, with a square, where they want to go. Of a paying rider the driver sees only where they are.

`test/lux-look.html` shows the page from a pretend place, and the driver's page with `&driver`.

Lux opens on a rainbow door, seven seconds long: the winged horse runs over the sky and leaves a rainbow, the word Lux stands in it for a second, it opens, and they step through onto the live map. A tap skips it. It draws over the page (`docs/lib/portal.js`), the page works underneath, and the phone asks for the location when it's over. It plays each time a member opens the page, right after a link has worked, and on the way in the moment an email is accepted, where it opens on the envelope. Not on a reload, on coming back to a tab that is still open, or during a ride. In a tab that nobody looks at yet it waits until somebody does. Where the graphics chip can't draw it, or the device asks for reduced motion, the same horse and door play as a moving picture on a card (`docs/lib/door.webp`, made by `tools/door.mjs`). `test/portal.html` plays both for anyone, the picture with `#calm`, and checks that they end, that a phone that can't have either gets the map, and that nothing in them flashes.

| Page | Address |
|---|---|
| The ride app | `gryft.kreweofvaporwave.com` |
| The joke, for anyone: every price pretend, nothing sent, and no way to the other pages. The address stays put: it's in the code projected on the wall. `#fast` at the end plays it fifteen times as fast | `gryft.kreweofvaporwave.com/free` |
| Lux, for marked phones. Every other phone is sent to the box for an email | `gryft.kreweofvaporwave.com/lux/` |
| Opens a ready-written email, for people who want to pedal. The page itself sends nothing | `gryft.kreweofvaporwave.com/pedal` |
| Driver, with a login | `gryft.kreweofvaporwave.com/driver/` |
| The loot box | `gryft.kreweofvaporwave.com/tip/` |

To show it without walking: `/free/#fast`, and type where to. The dot walks by itself, fifteen times as fast. `#reset` on either page starts over.

- The first page's terms are in `docs/lib/terms-paid.js`, and `/free`'s in `docs/lib/terms.js`. `tools/terms.mjs` makes both.
- `docs/lib/walks.js` has the streets between the corners, and the interstate, rail tracks and water that no walk crosses, except over the tracks at Press Street on the sidewalks of St Claude and Chartres. `docs/lib/walk.js` finds the way. These corners go from the French Quarter to the Industrial Canal and back to about North Broad. Past them `docs/lib/streets.js` finds the way, by the open map.
- Tests: `test/scam.html` in a browser for both pages and the pickup box, `test/charge.html` for charging with a pretend Stripe, `node test/server-local.mjs` for the server, `node test/driver-local.mjs` for the driver page, `node test/here-local.mjs` for the nearest address, and `node test/walk-local.mjs` for thousands of walks. `test/look.html` shows a page from a pretend place.

## Real rides

Any ride can really be picked up. From Ride until the pickup, or the end, the phone sends the driver where it is, or the place they typed (`rides: true` in `docs/config.js`; `node tools/live.mjs rides off`, then publish, stops that). Only the driver sees it, as a rider on the map. Two presses there: picked up. The terms say so. Once a ride is over the server takes it off the driver's page, and the database takes no more places for it.

The database checks the links itself. Each has a name worked out from the link's code (`door_of` in `docs/lib/gryft.js`), and only names that stand under `doors` in the database work: `'lux'` may see the chariot and send a rider, `'krewe'` may only send a rider. Put them there by hand, and take one out to shut that link. A phone that opened its Lux link before December 30, 2026 has to open it once more.

The driver's page shares by itself once it's logged in, unless Stop was pressed. The house on it, pressed once where the chariot is stored, keeps the place off every map within 300 metres of there. Until it has been pressed, sharing waits for Start. A web page shares only while it's open and the screen is on.

## Real charging

A phone is charged when all of these are true, and the server checks each one:

1. `OPEN` is `yes` in the server's settings.
2. The driver page's `$` switch is on. It stays on until somebody presses it again.
3. The phone has opened a krewe link. The server knows only the links' fingerprints.
4. The rider ticked the terms, exactly the version the server knows. The tick is kept with its time, in the database and in Stripe.

With `OPEN` or the switch off, a krewe phone's ride costs $0, like a member's. Only a real charge shows a card form. Its price comes from the server, and the price on the screen when Ride is pressed is the one that counts.

**The price is demand.** It has two parts, both in `server/Code.gs`.

- The line (`ahead`): each paid ride that isn't over yet makes the next one 35% dearer, counted on the price with nobody in line, and when it ends that comes off again. One chariot, so whoever books makes the next one wait. The rule is David W. Low's, [Optimal Dynamic Pricing Policies for an M/M/s Queue](https://ideas.repec.org/a/inm/oropre/v22y1974i3p545-561.html), Operations Research 22(3), 1974: the best price never falls as the line gets longer. `node tools/surge.mjs` works out the 35%, from three guesses that stand at its top: twenty minutes a ride, $10 for an hour of waiting, and how many people look, which hardly matters. It also plays a quiet and a busy night.
- The price with nobody in line (`open`, `step`): it opens at $10, each paid booking puts it up by a tenth, and each hour on sale takes a tenth off. While charging is off it stands still, and while no chariot is out it goes back toward $10 by a tenth an hour, from either side. The trigger that runs `beat` does the hours. A ride for $0 changes nothing.

No floor and no ceiling. Under 50 cents there is no hold and no charge, because Stripe takes no less, but the last screen shows the amount all the same. A price on a screen is good for ten minutes (`held`). At $100 (`stop`) no ride is sold: when it's the line, until it is shorter, and when the price with nobody in line is there, which only a fault should do, until a driver presses the red $100 on the driver page. Then it's $10 again.

Uber's application for a patent on surge pricing, US 2013/0246207, counts requests against free drivers. Google Patents lists it as abandoned. Two that Google lists as in force are for things that aren't here, and shouldn't be added without a look at them first: a screen that asks to confirm a high price (US 9,305,310 and US 10,402,841), and a price taken from the areas next door (US 10,460,411).

**A ride never costs more than the price at the press.** That much is held on the card.

- No chariot out: the app leads them to their destination. The price falls as they get closer, the hour below doesn't run, and getting there is free. When the phone is quiet for an hour, the hold is let go and nothing is charged.
- A chariot that comes out during that ride becomes the pickup only if it's nearer than what is left of their way. The price never goes up for it.
- With a chariot as the pickup they get where it is, from the server, and the walk to it. Half of the price is for the chariot coming to get them, by the share of that way that they didn't walk. The other half is for taking them there, by how much closer it took them. The price on the screen only falls.
- Picked up: within 40 metres for 12 seconds, or the driver's two presses. More than 90 metres away for 45 seconds, and the ride is over, with a countdown.
- Within 35 metres of the destination for 12 seconds: over, too, wherever the chariot is. Never picked up, and it's free.
- Canceling, standing still through the countdown, or an hour with a chariot out and neither of the two reached: the full price.
- The server works it all out from the two places, never from an amount that a page sends. A fix rougher than 100 metres, or a jump faster than any chariot that the next fix doesn't repeat, counts for nothing. A phone with no signal keeps its places and sends them later.
- A phone that goes dark: after two hours the ride ends, for what the chariot had done until then and never more than $5. The hour above runs only while the phone is heard from.
- A typed place has no real position, so only canceling costs anything.

Stripe's payment says the day, how the ride ended, and the driver's name as saved on the driver page (`day`, `end`, `driver`), so that the drivers can be paid by hand. No card is kept. The loot box is a payment of its own, with a press on its amount. The refund page gives back everything that was paid for a ride.

### Put the server in place

1. On [script.google.com](https://script.google.com), signed in as the account that owns the Firebase project: a new project, with what `node tools/pack.mjs` prints as its code, which is `server/Code.gs` without the comments, and `server/appsscript.json` as its manifest (Project Settings has a box that shows it). It's there since December 30, 2026, as "Gryft server".
2. Project Settings > Script properties: `TEST_KEY` and `TEST_PUBLIC`, Stripe's test pair, then `STRIPE_KEY` and `STRIPE_PUBLIC`, the live pair. The live secret key (it may start with `rk_live_` or `sk_live_`) is a limited one that can write PaymentIntents, Charges and Refunds, and Payment method domains, and do nothing else. No key goes anywhere but here.
3. Run `start`, and allow what Google asks. The log says what works. Its first line, `code:` and twelve letters and digits, is the last line but one of `node test/server-local.mjs` when the code in Google is the code here.
4. Deploy > New deployment > Web app, run as yourself, open to anyone. After a change to the code: Manage deployments > edit > New version, and the address stays.
5. Publish `database.rules.json`, which has lines for the switch and the price.

### Try it with Stripe's test cards

`test/real.html?at=<the server's address>` rides every kind of ride against the server and Stripe's test mode by itself. `test/pay.html` is the page itself, for typing test cards. Both work while real charging is off, and no real money moves.

### Switch it on, and off

- `node tools/live.mjs <the server's address>` sets the pages to use the server. Then a pull request and `tools/publish.mjs`. With `node tools/live.mjs off` nobody can ride.
- `always` in the script turns charging on, and it stays on. It writes `OPEN` and the switch.
- Off: `$` on the driver page, and it stops for new rides at once. The name for the loot boxes is there too. Rides under way go on as they began.
- `OPEN` = anything but `yes` in the script's properties stops it as well.
- `owed` in the script says in its log what each charity is owed. `beat` runs every hour by itself, and lets go of the hold of a phone that went away.
- A new version of the terms: `node tools/terms.mjs --paid <terms.json>`, which also tells the server's code. Then a new version of the deployment.

Everything below is about the real thing, Lux and the driver.

## What's here

- `docs/` is the whole website. Plain HTML and JavaScript, no build step.
- `docs/config.js` is the only file to fill in.
- `docs/lib/corners.js` lists 1,265 street corners and `docs/lib/addresses.js` the house numbers on 148 streets, both around the Marigny. `docs/lib/city.js` has the house numbers on every street in New Orleans, a little less exactly, and the names of bars, hotels and parks from the French Quarter to Bywater. All of it is from OpenStreetMap. `docs/lib/places.js` finds a typed place in them. `tools/places.html` and `tools/city.html` make the lists again. After changing one, raise the number after its name in the pages, because browsers keep the old file for ten minutes.
- `docs/lib/around.js` has the house numbers in Jefferson and St. Bernard, and on New Orleans streets where `city.js` lacks them. It is about 200 KB to fetch, so `docs/lib/places.js` asks for it only when a typed address or corner isn't surely in the city's lists. It is worked out from the state's open data, Louisiana Roadways, one number range for each block: 93% of the blocks land within 150 metres, and on long highways it can be farther off. `tools/around.html` makes it, and `node test/around-local.mjs` checks it.
- `database.rules.json` decides who can read and write locations.
- `test/` has the tests. `test/lux.html` has Lux and its way in, and `test/rehearse.html` the driver and members with bad signal, dead phones and closed pages. Both run in any browser with nothing to install: serve the repository and open them. `node test/rules-local.mjs` tests the rules against a stand-in for the database. `test/run.sh` tests them against Google's own emulator, and needs the Firebase command line tools.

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

Until the database and the server exist nobody can ride, and the driver page can't log in.

1. Settings > Pages > Deploy from a branch > `main` and `/docs`.
2. Settings > Pages > Custom domain. Do this before adding the domain record.
3. Add a `CNAME` record at the domain's registrar: host `gryft`, value `<owner>.github.io`, where `<owner>` is the account that holds this repository.
4. Turn on Enforce HTTPS when GitHub offers it. Phones only share a location with an https page.

### Where they meet

Put the database address and the Web API key in `docs/config.js`, as `database` and `webKey`. The web key isn't a password, and Google says it can sit in a page's code while it's restricted to Firebase services. The rules protect the data.

### Who the driver sees

A rider stands at `/riders/<door>/<the ride's name>` in the database from Ride until the pickup or the end, driver or no driver, so the driver has them within a few seconds of Start, also when the rider's phone is locked or the page is closed. It holds the typed words, or where the phone is, sent every six seconds while the page is on the screen.

- A pickup leaves a mark there with no place in it. The server reads it, also when the phone was in a pocket, and then it goes away.
- When a ride is over the server takes it out, and the rules take no more places for it. The server also ends a ride whose phone went away, see Real charging.
- Only the driver login can list riders. A rider's page reads and writes its own, by a long random name that nobody else knows.
- `/wait` and `/hails` are from before January 2027. Pages only take out what is left there.

The phone keeps its ride for 12 hours. A reload, or closing the page and opening it again, carries on with it. A cancel with no signal is finished the next time the page has one.

### The map and the location

Corners and addresses come from the lists in `docs/lib/`, so no outside service looks them up. The map pictures come from OpenStreetMap's servers. Inside the Marigny everyone asks for the same pictures. For a rider outside it, or a typed place, the map moves, so OpenStreetMap can tell roughly which area it shows.

If the rider edits the box, the driver gets the words, up to 40 characters, with the spot they name, and never the phone's own position, unless the phone is there. The driver page puts that spot on the map and shows the words when it's pressed once. A second press marks that rider picked up. For a shared location it shows the nearest corner.

## Check that it works

- Open Lux on a member's phone with no chariot out, type where to and press Ride. The way leads there. Lock the phone.
- Log in on the driver page on another phone, allow location, press Start. The page asks for the location right after the login.
- The chariot appears on the rider's phone within ten seconds, if it's nearer than where they're going, and the rider's dot on the driver phone, that one with the rider's phone still locked. Press the dot to see the corner, then press it again to mark them picked up.
- Do it again with a typed location. The words show up on the driver phone. Press them twice, a second apart.
- Press Stop. The chariot goes off the rider's map.
- Try an iPhone and an Android phone, outdoors, each as driver and rider. Leave the driver phone untouched for 30 minutes and see that it stays awake.

## Good to know

- The chariot shows only during a ride. A location older than 5 minutes is withheld.
- Only a listed driver can see riders, and only during their ride. A phone in a pocket sends nothing, so after a minute its dot is faded, and after 10 minutes it's back at the spot where Ride was pressed.
- Locations worse than 200 metres are ignored, because they put people in the wrong place. The driver page then shows the crossed pin, and the ride page sends the corner or block instead. On a phone, that's usually precise location switched off.
- The house on the driver's page hides the place where the chariot is stored. Until it has been pressed there once, press Start away from it.
- The `pass` setting in `database.rules.json` isn't used any more.
- If the driver phone dies, the page carries on by itself when it's opened within 30 minutes. Later than that it waits for Start.
- The free plan allows 100 phones connected at once (Firebase's pricing page, Dec 28, 2026).
- Text rule for any screen: a word is there only because the krewe asked for it or the page can't work without it. No slogans, no jokes, no made-up numbers, 5 words a screen at most.
- Trouble on the driver page is a red picture: a crossed pin for location off, crossed waves for no signal, a crossed lock for a wrong login, a moon when the phone may go to sleep.
