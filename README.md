# Gryft

A gag ride app for the Krewe of Vaporwave's Mardi Gras 2027 chariot. Riders request the chariot and see it on a map once it's out. The driver logs in and shares the chariot's location.

**The site charges nobody.** One word, one press, three pages. The first page looks like any ride app: where you are, where you're going, a price, Ride. What it really is stands only in the terms, folded away beside Ride, with a box to tick before Ride works. On page 2 a driver is on the way: the chariot on its map isn't real and never arrives, the clock runs later, and the pickup spot walks you to where you're going, one safe street corner at a time. The price falls with the walk, to $0.00 at the end of it. The X costs the full price, and says so in a number before it counts. Page 3 is a pretend loot box that opens by itself. The pages send nothing: their first lines forbid the browser any connection, and what you type stays on the phone. The same ride with the joke out in the open, a burst, a hand and a crossed out price, is at `/free`.

**The pickup box fills itself in** with the nearest address, worked out on the phone from the lists in `docs/lib/`, all over New Orleans (`docs/lib/here.js`). A rough position gives the nearest corner, or the block. Where the lists know no address it's latitude and longitude, and those can be typed too. Too rough, or turned down: the box stays empty and its dot is crossed out. An empty box asks again when it's tapped, and so does Ride. A ride can start and end anywhere, at any distance. A walk is shown only between the French Quarter and the Industrial Canal, where the streets are known to be safe to walk. A paid ride has one limit, the server's: latitude 29.8 to 30.2, longitude -90.4 to -89.8, in `place()` and in the database rules for paid rides.

**The price.** A charged ride costs what people book it at, see Real charging. The pretend one goes up and down around $10 in steps of a tenth, by the clock, the same on every phone (`docs/lib/surge.js`). Both end like a gas station's price or in a repeating bar, and a card is charged the plain cents.

**The linter.** `node tools/lint.mjs` counts the words people see, the pages, and the buttons with words. More than a tenth of the 36 words there were on December 30, 2026, a fourth page or a second button, and it fails. `node tools/publish.mjs <pull request>` runs it on what would go live, and merges only if it passes. Publish no other way.

**Gryft Lux is the real thing.** A phone that opened a Lux link calls the real chariot, any time, and sees where it is once it's out. Members in good standing get a link of their own by email: `server/lux/README.md`. Switched off until `lux` in `docs/config.js` has an address.

Its two boxes are the first page's: where from, which fills itself in the same way (`docs/lib/here.js`), and where to. Ride sends both. A press on the rider shows the driver where they are, and under it, with a square, where they want to go. Words that the lists don't know go to the driver as they were typed. A Lux request can come from anywhere, and go anywhere. `test/lux-look.html` shows the page from a pretend place, and the driver's page with `&driver`.

Lux opens on a rainbow door, five seconds long: the winged horse runs over the sky and leaves a rainbow, it opens, and they step through onto the live map. A tap skips it. It draws over the page (`docs/lib/portal.js`), the page works underneath, and the phone asks for the location when it's over. It plays each time a member opens the page, and right after a link has worked. Not on a reload, on coming back to a tab that is still open, or while a request is open on that phone. In a tab that nobody looks at yet it waits until somebody does. `test/portal.html` plays it for anyone, and checks that it ends, that a phone that can't draw it gets the map, and that nothing in it flashes.

| Page | Address |
|---|---|
| The ride app | `gryft.kreweofvaporwave.com` |
| The joke, for anyone: every price pretend, nothing sent, and no way to the other pages. The address stays put: it's in the code projected on the wall. `#fast` at the end plays it fifteen times as fast | `gryft.kreweofvaporwave.com/free` |
| Lux, for marked phones. Every other phone is sent to the first page | `gryft.kreweofvaporwave.com/lux/` |
| Opens a ready-written email, for people who want to pedal. The page itself sends nothing | `gryft.kreweofvaporwave.com/pedal` |
| Driver, with a login | `gryft.kreweofvaporwave.com/driver/` |
| The loot box, no real money | `gryft.kreweofvaporwave.com/tip/` |

To show it without walking, on either page: open the address with `#fast` at the end, and type where to. The dot walks by itself, fifteen times as fast. On the first page `#surge` does the same, and until Ride is pressed the price climbs and falls. `#reset` starts over.

- The terms are in `docs/lib/terms.js`, and the krewe's in `docs/lib/terms-paid.js`. `tools/terms.mjs` makes both.
- `docs/lib/walks.js` has the streets between the corners, and the interstate, rail tracks and water that no walk crosses, except over the tracks at Press Street on the sidewalks of St Claude and Chartres. `docs/lib/walk.js` finds the way. Walks go from the French Quarter to the Industrial Canal and back to about North Broad. Anywhere else there is none.
- Tests: `test/scam.html` in a browser for both pages and the pickup box, `test/charge.html` for charging with a pretend Stripe, `node test/server-local.mjs` for the server, `node test/driver-local.mjs` for the driver page, `node test/here-local.mjs` for the nearest address, and `node test/walk-local.mjs` for thousands of walks. `test/look.html` shows a page from a pretend place.

**The price study**, for a paper. On phones that pay, a box of its own, Study, never ticked for anybody. With it ticked, a coin decides after Ride whether the hold stays or the ride is free. `SET.study` in `server/Code.gs` turns it on, and `ready` stays false until the ethics review is settled and the plan is fixed: until then the coin falls for practice and nothing is noted. From then on eight facts are noted for each ride from February 5 to 9, 2027, under a random code, with no place, phone, name or payment. The words are in `docs/lib/study.js`. After changing them run `node tools/study.mjs`, which names them by their fingerprint there and in the server, so the page and the server have to go live together. `study` in the script prints the table, `forget` takes one ride out. `test/charge.html#study` shows it.

**Real charging is built and switched off.** `server` in `docs/config.js` is empty, so nobody is charged. `server/Code.gs`, `docs/refund/` and `tools/live.mjs` belong to it.

## Real rides

Paid rides can really be picked up. For phones that opened the krewe link, with `rides: true` in `docs/config.js` (`node tools/live.mjs rides on`, or `rides off`, then publish), whether charging is on or not:

- From Ride until the ride ends, the phone sends where it is, or the place they typed. Only the driver sees it, as a rider on the map. Two presses there: picked up. While nobody is charged that ends the ride.
- While nobody is charged the chariot on their map stays the made up one. A booking that is paid for buys the real one, see below. Their terms say all of this.

Lux phones (`/lux/`) see the real chariot whenever the driver's page shares it, and ride free. Any other phone, `/free`, `#fast` and `#surge` ask and send nothing.

The database checks the links itself. Each has a name worked out from the link's code (`door_of` in `docs/lib/gryft.js`), and only names that stand under `doors` in the database work: `'lux'` may see the chariot, `'krewe'` may send a rider. Put them there by hand, and take one out to shut that link. A phone that opened its Lux link before December 30, 2026 has to open it once more.

The driver's page shares by itself once it's logged in, unless Stop was pressed. The house on it, pressed once where the chariot is stored, keeps the place off every map within 300 metres of there. Until it has been pressed, sharing waits for Start. A web page shares only while it's open and the screen is on.

## Real charging

For the krewe only, and only while somebody has it switched on. A phone is charged when all of these are true, and the server checks each one:

1. `OPEN` is `yes` in the server's settings.
2. The driver page's `$` switch was pressed within the last hour, or the one 24 hour window is open. Both go off by themselves.
3. The phone has opened a krewe link. The server knows only the links' fingerprints.
4. The rider ticked the terms, exactly the version the server knows. The tick is kept with its time, in the database and in Stripe.

Everybody else gets the pretend ride on the same page, and so does the krewe while it's off. Only a real charge shows a card form. Its price comes from the server, and the price on the screen when Ride is pressed is the one that counts.

**The price is demand.** It has two parts, both in `server/Code.gs`.

- The line (`ahead`): each paid ride that isn't over yet makes the next one 35% dearer, counted on the price with nobody in line, and when it ends that comes off again. One chariot, so whoever books makes the next one wait. The rule is David W. Low's, [Optimal Dynamic Pricing Policies for an M/M/s Queue](https://ideas.repec.org/a/inm/oropre/v22y1974i3p545-561.html), Operations Research 22(3), 1974: the best price never falls as the line gets longer. `node tools/surge.mjs` works out the 35%, from three guesses that stand at its top: twenty minutes a ride, $10 for an hour of waiting, and how many people look, which hardly matters. It also plays a quiet and a busy night.
- The price with nobody in line (`open`, `step`): it opens at $10, each paid booking puts it up by a tenth, and each hour on sale takes a tenth off. While charging is off it stands still. The trigger that runs `beat` does the hours.

No floor and no ceiling. Under 50 cents there is no hold and no charge, because Stripe takes no less, but the last screen shows the amount all the same. A price on a screen is good for ten minutes (`held`). At $100 (`stop`) no ride is sold: when it's the line, until it is shorter, and when the price with nobody in line is there, which only a fault should do, until a driver presses the red $100 on the driver page. Then it's $10 again.

Uber's application for a patent on surge pricing, US 2013/0246207, counts requests against free drivers. Google Patents lists it as abandoned. Two that Google lists as in force are for things that aren't here, and shouldn't be added without a look at them first: a screen that asks to confirm a high price (US 9,305,310 and US 10,402,841), and a price taken from the areas next door (US 10,460,411).

**A ride never costs more than the price at the press.** That much is held on the card.

- No chariot out: they wait on the ride's page, and the ride begins when one starts sharing. After an hour of waiting the hold is let go, and everything is free from then on.
- Then they get where the chariot is, from the server and only now, and the walk to it. Half of the price is for the chariot coming to get them, by the share of that way that they didn't walk. The other half is for taking them there, by how much closer it took them. The price on the screen only falls.
- Picked up: within 40 metres for 12 seconds, or the driver's two presses. More than 90 metres away for 45 seconds, and the ride is over, with a countdown.
- Within 35 metres of the destination for 12 seconds: over, too, wherever the chariot is. Never picked up, and it's free.
- The X, or an hour with a chariot out and neither of the two reached: the full price.
- The server works it all out from the two places, never from an amount that a page sends. A fix rougher than 100 metres, or a jump faster than any chariot that the next fix doesn't repeat, counts for nothing. A phone with no signal keeps its places and sends them later.
- A phone that goes dark: after two hours the ride ends, for what the chariot had done until then and never more than $5. The hour above runs only while the phone is heard from.
- A typed place has no real position, so only the X or the hour costs anything.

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

- `node tools/live.mjs <the server's address>` sets the pages to use the server. Then a pull request and `tools/publish.mjs`. `node tools/live.mjs off` goes back to the prototype.
- `OPEN` = `yes` in the script's properties lets krewe phones be charged. Any other value stops it at once. `day` sets it.
- On the driver page, the name for the loot boxes, then `$`. Press again for off.
- One window of 24 hours, for testing with real cards: run `day` in the script. The log says until when. It ends by itself, or sooner with `$` or `OPEN`. It works once: `DAY` in the properties says when that was.
- The address with `#fast` or `#surge` always plays the pretend ride, fifteen times as fast, with charging on or off. It's for showing Gryft to somebody.
- `owed` in the script says in its log what each charity is owed. `beat` runs every hour by itself, and lets go of the hold of a phone that went away.
- A new version of the terms: `node tools/terms.mjs --paid <terms.json>`, which also tells the server's code. Then a new version of the deployment.

Everything below is about the real thing, Lux and the driver, as it stood when it was the first page. Its page tests in `test/` go with that version, commit 306f95b.

## What's here

- `docs/` is the whole website. Plain HTML and JavaScript, no build step.
- `docs/config.js` is the only file to fill in.
- `docs/lib/corners.js` lists 1,265 street corners and `docs/lib/addresses.js` the house numbers on 148 streets, both around the Marigny. `docs/lib/city.js` has the house numbers on every street in New Orleans, a little less exactly, and the names of bars, hotels and parks from the French Quarter to Bywater. All of it is from OpenStreetMap. `docs/lib/places.js` finds a typed place in them. `tools/places.html` and `tools/city.html` make the lists again. After changing one, raise the number after its name in the pages, because browsers keep the old file for ten minutes.
- `docs/lib/around.js` has the house numbers in Jefferson and St. Bernard, and on New Orleans streets where `city.js` lacks them. It is about 200 KB to fetch, so `docs/lib/places.js` asks for it only when a typed address or corner isn't surely in the city's lists. It is worked out from the state's open data, Louisiana Roadways, one number range for each block: 93% of the blocks land within 150 metres, and on long highways it can be farther off. `tools/around.html` makes it, and `node test/around-local.mjs` checks it.
- `database.rules.json` decides who can read and write locations.
- `test/` has the tests. Two run in any browser with nothing to install: serve the repository and open `test/where.html`, every page with a pretend phone and database, or `test/rehearse.html`, a driver and riders with bad signal, dead phones and closed pages. `node test/rules-local.mjs` tests the rules against a stand-in for the database. `test/run.sh` runs the rest against Google's own emulator and needs the Firebase command line tools and a headless Chromium: it was changed for one button a page and $10 a ride on December 29, 2026 and hasn't been run since.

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

Two pictures and no words. The person opens the ride page, the horse opens the driver page. The person is kept on that phone at once, and the next visit skips the pictures. The horse is kept only after a driver's login works, so somebody who pressed it by mistake goes Back, or opens the address again, to both pictures. To choose again, open the address with `#reset` on the end. That also clears the paid rides and logs the driver out.

The driver page still has one kind of login, for whoever carries the chariot's phone. Other workers stop at the login.

### One button on each page

Rider: the location box and Ride, then Cancel, then Tip after a pickup. Driver: the login, Start, Stop. No menus and no links but the map's credit. Back is the phone's own. The first page is the one with two choices.

### The payment

Each ride costs $10, paid when it's asked for. Ride opens the payment company's page, and there is no page of ours before it. The link is in `docs/config.js`, under `pay`, and takes real money. The price is on that page only. After paying, people come back to `https://gryft.kreweofvaporwave.com/?paid`, which is set on the payment company's side, and the request goes out by itself with the place they had set.

- Ride works all the time, also with no chariot out, once there's a place in the box. So somebody can pay on a day when nobody drives. The payment stays on their phone for another day, and refunds are made by hand on the payment company's side.
- One payment is one ride. The driver's pickup uses it up. After a cancel, or when nobody comes, it stays on that phone, and the next Ride skips the payment. 
- It's kept in that phone's browser only. Another phone, another browser or cleared website data doesn't have it. Refunds are made on the payment company's side.
- Coming back to `?paid` twice adds nothing. It counts after a press of Ride, or the first time ever in that browser. If the payment company can put its own number in the address, `?paid=cs_...`, each number counts exactly once.
- There is no server, so nothing checks the payment. Somebody who types the address after a press of Ride rides free. The payment company's own list says who paid.
- A phone with the season pass skips the payment every time, and a pickup uses nothing up. The pass is sold away from this site, for $100. Its payment page sends buyers back to a private link, `/?pass=` and a long code, and opening that link is what marks the phone. Guests have a link of their own. `docs/config.js` holds only fingerprints of the codes, under `passes`. Never put a code or such a link in this repository.
- The pass is kept in that phone's browser, like a paid ride. On a new phone, or in another browser, open the link again. iPhones clear what a website keeps after 7 days in use without a tap on that site, so buyers need the link again on ride days. It works any number of times, on any phone, so whoever gets it from a buyer rides free too.
- Phones that paid the $100 season pass before December 30, 2026, or opened `?paid` back then, still skip the payment. `#reset` clears that.

With an empty `pay`, nobody is asked to pay. To test without paying: press Ride, and when the payment page opens, go to `/?paid`.

### Requests

Every request waits in the database, driver or no driver, so the driver gets it within a few seconds of Start, also when the rider's phone is locked or the page is closed. It holds the typed words, or the spot where the phone was when Ride was pressed. While the rider has the page on the screen during a ride, the page also sends where they are now.

- It ends at Cancel or at the pickup. Stop leaves it for the next Start, because the rider may have paid.
- After 12 hours the driver page doesn't show it. The driver page deletes it during the next ride, and until then the next new request may take its place. Rules can't delete anything by themselves, so with no new request and no ride, an old one stays in the database, where only the driver login can read it. A rider who still has the page open is put in again.
- The database has 20 places for waiting requests, `/wait/a` to `/wait/t`, because rules can't count. With all of them taken, the rider's page holds the request, tries again every minute, and sends it during a ride while the page is on the screen.
- Only the driver login can list requests. A rider's page reads and deletes its own by a long random name that nobody else knows. Nobody can change a request or take its place until it ends or is 12 hours old.
- Nobody logs in to ask for a ride, so a stranger with some skill can fill all 20 places with made-up requests. Real riders then fall back to the paragraph above, and the driver has to clear the made-up ones, two presses each. The database can't check that anybody paid, either.

The phone keeps the open request for 12 hours, or 10 minutes if it could only be sent during a ride. A shared location is kept with it only until the database has it. A reload, or closing the page and opening it again, carries on with it. A Cancel with no signal is finished the next time the page has one.

A pickup leaves a mark in the database, with no place in it, so a phone that was in a pocket still learns about it after the ride. The rider's page clears it, or the driver's page after a day.

### The map and the location

The ride page opens on a map of the Marigny and the blocks around it, the same for everyone. When the phone shares its location, a dot goes on the map and the box fills in with the nearest corner, from the French Quarter to the Industrial Canal and as far back as about North Broad. Anywhere else it says "Current location". Nothing is sent until Ride is pressed.

Typing a corner or an address moves the map and the dot there: "frenchmen and chartres", "2405 port st", "3000 magazine st, new orleans, la", small slips included. Any address or corner in New Orleans works, and so do bars, hotels and parks from the French Quarter to Bywater by name. A number that a street hasn't got shades the street. A street by itself is shaded, not dotted. Enter only looks the place up. The Ride button asks for the ride. A place the page can't find leaves the map alone and still goes to the driver as words.

Computers often know their location only roughly. Worse than 200 metres is shaded as an area with no dot, and the box waits for words. Worse than 5 kilometres isn't shown.

Corners and addresses come from the lists in `docs/lib/`, so no outside service looks them up. The map pictures come from OpenStreetMap's servers. Inside the Marigny everyone asks for the same pictures. For a rider outside it, or a typed place, the map moves, so OpenStreetMap can tell roughly which area it shows.

If the rider edits the box, the driver gets the words, up to 40 characters, with the spot they name if the page found it, and never the phone's own position. The driver page puts that spot on the map and shows the words when it's pressed once. A second press marks that rider picked up. For a shared location it shows the nearest corner. Rules from before December 30, 2026 take words or a spot but not both, and then the page sends the spot alone.

## Check that it works

- Open the ride page with no ride running. Press Ride, pay, or go to `/?paid` instead. The button says Cancel. Lock the phone.
- Log in on the driver page on another phone, allow location, press Start. The page asks for the location right after the login.
- The chariot appears on the rider's phone within a few seconds, and the rider's dot on the driver phone, that one with the rider's phone still locked. Press the dot to see the corner, then press it again to mark them picked up.
- Do it again with a typed location. The words show up on the driver phone. Press them twice, a second apart.
- Press Stop. The chariot goes off the rider's map.
- Try an iPhone and an Android phone, outdoors, each as driver and rider. Leave the driver phone untouched for 30 minutes and see that it stays awake.

## Good to know

- The chariot shows only during a ride. A location older than 5 minutes is withheld.
- Only a listed driver can see riders, and only while their request is open. A phone in a pocket sends nothing, so after a minute its dot is faded, and after 10 minutes it's back at the spot where Ride was pressed.
- Locations worse than 200 metres are ignored, because they put people in the wrong place. The driver page then shows the crossed pin, and the ride page shades the area and waits for words. On a phone, that's usually precise location switched off.
- The house on the driver's page hides the place where the chariot is stored. Until it has been pressed there once, press Start away from it.
- The `pass` setting in `database.rules.json` isn't used any more.
- If the driver phone dies, the page carries on by itself when it's opened within 30 minutes. Later than that it waits for Start.
- The free plan allows 100 phones connected at once (Firebase's pricing page, Dec 28, 2026).
- Text rule for any screen: a word is there only because the krewe asked for it or the page can't work without it. No slogans, no jokes, no made-up numbers, 5 words a screen at most.
- Trouble on the driver page is a red picture: a crossed pin for location off, crossed waves for no signal, a crossed lock for a wrong login, a moon when the phone may go to sleep.
