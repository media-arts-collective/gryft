# Gryft

A gag ride app for the Krewe of Vaporwave's Mardi Gras 2027 chariot. Riders request the chariot and see it on a map once it's out. The driver logs in and shares the chariot's location.

This version passes a rehearsal with stand-in phones in a real browser: lost signal, dead phones, closed pages, locked screens, refused and rough locations. It hasn't been tried on real phones. The same goes for the server, against a pretend Stripe.

| Page | Address once it's live |
|---|---|
| Rider or worker, two pictures (goes in the QR code) | `gryft.kreweofvaporwave.com` |
| Driver, with a login | `gryft.kreweofvaporwave.com/driver/` |
| Tipping, with a loot box | `gryft.kreweofvaporwave.com/tip/` |

## What's here

- `docs/` is the whole website. Plain HTML and JavaScript, no build step.
- `docs/config.js` is the only file to fill in.
- `docs/lib/corners.js` lists 1,265 street corners and `docs/lib/addresses.js` the house numbers on 148 streets, both around the Marigny. `docs/lib/city.js` has the house numbers on every street in New Orleans, a little less exactly, and the names of bars, hotels and parks from the French Quarter to Bywater. All of it is from OpenStreetMap. `docs/lib/places.js` finds a typed place in them. `tools/places.html` and `tools/city.html` make the lists again. After changing one, raise the number after its name in the pages, because browsers keep the old file for ten minutes.
- `server/` is the small server that takes the payments.
- `database.rules.json` decides who can read and write locations.
- `test/` has the tests. `node test/server-local.mjs` runs the server's own code with stand-ins for Google and Stripe, and `test/pay.html` is the real thing in Stripe's test mode. Two more run in any browser with nothing to install: serve the repository and open `test/where.html`, every page with a pretend phone and database, or `test/rehearse.html`, a driver and riders with bad signal, dead phones and closed pages. `node test/rules-local.mjs` tests the rules against a stand-in for the database. `test/run.sh` runs the rest against Google's own emulator and needs the Firebase command line tools and a headless Chromium: it was changed for one button a page and $10 a ride on December 29, 2026 and hasn't been run since.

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

Rider: the location box and Ride, which becomes the amount while the card form is open, then Cancel, then Tip after a pickup. Driver: the login, Start with a field for a name, Stop. No menus and no links but the map's credit. Back is the phone's own. The first page is the one with two choices.

### The server

`server/Code.gs` is a Google Apps Script web app on the krewe's Google account. It costs nothing and needs no card. It sets the price of a ride, takes payments through Stripe inside the page, checks each one before a request goes out, gives money back, draws the loot boxes and alerts the driver's phone.

1. At [script.google.com](https://script.google.com), make a project, paste in `server/Code.gs`, and in Project Settings show `appsscript.json` and paste that in too.
2. Project Settings > Script properties: add `STRIPE_KEY`, `STRIPE_PUBLIC`, `TEST_KEY` and `TEST_PUBLIC`. The file's first lines say which is which. The secret ones never go anywhere else. The live one is a restricted key: write for PaymentIntents and Charges and Refunds, read for Checkout Sessions and Confirmation Tokens, nothing more.
3. Pick `start` next to Run, press Run, and allow what Google asks. The log says what works.
4. Deploy > New deployment > Web app, run as yourself, open to anyone. Its address goes in `docs/config.js`, under `server`. For a later change, Deploy > Manage deployments > the pencil > New version keeps the address.
5. Triggers > Add trigger: `beat`, time-driven, every 5 minutes.
6. In Stripe, Settings > Payment method domains: add the site's domain, or Apple Pay and Google Pay don't show. Cards work without it.
7. Test with `test/pay.html`. Then set the property `OPEN` to `yes`. Taking it away switches the site back to the payment link.

Every number that may change is under `SET`, at the top of the file: the price steps, their noise, how a price ends, the loot box's limits and odds, who the loot is for, and NOMAC's fee.

`beat` writes the time into the database, under `/server`. While that is fresh, the rules take new requests from the server only, so nobody can make one up. When it's 15 minutes old, phones may write their own again, and Ride goes through the payment link.

### The payment

- The price is on the ride page: about a cent with fewer than 3 waiting, about $5 from 3, about $10 from 6. It's that phone's for an hour. A card is charged the whole cents, rounded down. Stripe charges nothing under 50 cents, so a cheaper ride is free. At most 10 free ones can wait, and at most 10 start in ten minutes, so the other 10 places are there for people who paid.
- The card form is Stripe's own, in a frame of theirs. No card number reaches this site or the server.
- It's charged at once, not at the pickup. After that the page shows a pickup time, which gets later faster than time goes by. Before it, next to the price, the page says that pickup isn't guaranteed.
- Cancel before the pickup, or no pickup in 12 hours, and the server gives the money back. Stripe keeps its own fee for a payment that is given back.
- If an answer gets lost, the page asks the server how it went. A ride can't be charged twice.
- A phone with the season pass rides free. The pass is sold away from this site, for $100. Its payment page sends buyers back to a private link, `/?pass=` and a long code, which marks the phone. Guests have a link of their own. `docs/config.js` and `server/Code.gs` hold only fingerprints of the codes, and the server wants the code itself. Never put a code or such a link in this repository. It works any number of times, on any phone. iPhones clear what a website keeps after 7 days in use without a tap on that site, so buyers need the link again on ride days.

With the server away, Ride opens the payment link in `docs/config.js`, under `pay`, for $10. People come back to `/?paid`, and the request goes out by itself. Nothing checks that, and money is given back by hand on Stripe's side. With an empty `pay`, nobody is asked to pay.

### The loot box

After a pickup, Tip draws an amount from $5 to $20, mostly near $20. A press on the amount lets the rider type their own, up to $100. It's a donation: 90 in 100 boxes to Media Arts Collective, 5 to the Lafitte Greenway Partnership and 5 to the Autism Society of Greater New Orleans, in the name of the driver, less a twelfth for NOMAC. The rider sees all of that before paying, and then the box opens. Closing the form and opening it again doesn't draw again. With the server away, the box is a pretend one and nothing is charged.

The driver's name is the field above Start on the driver page, kept on that phone.

Every payment is tagged in Stripe: `for`, `to`, `wish`, `to_cents`, `nomac_fee_cents`, `driver` and `ride`. To see what each charity is owed, open the script, pick `owed` next to Run, and press Run. The log has the sums, by charity and driver.

### Alerts

When the driver presses Start, the phone asks once whether Gryft may send notifications. Then each new request sounds on that phone, also when it's locked, until Stop. The alert says only "Ride". An iPhone allows it only from the home screen: open the driver page in Safari, Share > Add to Home Screen, open it from there and log in once more.

### Requests

Every request waits in the database, driver or no driver, so the driver gets it within a few seconds of Start, also when the rider's phone is locked or the page is closed. It holds the typed words, or the spot where the phone was when Ride was pressed. While the rider has the page on the screen during a ride, the page also sends where they are now.

- It ends at Cancel or at the pickup. Stop leaves it for the next Start, because the rider may have paid.
- After 12 hours the driver page doesn't show it. The driver page deletes it during the next ride, and until then the next new request may take its place. Rules can't delete anything by themselves, so with no new request and no ride, an old one stays in the database, where only the driver login can read it. A rider who still has the page open is put in again.
- The database has 20 places for waiting requests, `/wait/a` to `/wait/t`, because rules can't count. With all of them taken, the rider's page holds the request, tries again every minute, and sends it during a ride while the page is on the screen.
- Only the driver login can list requests. A rider's page reads and deletes its own by a long random name that nobody else knows. Nobody can change a request or take its place until it ends or is 12 hours old.
- Nobody logs in to ask for a ride, so a stranger with some skill can fill all 20 places with made-up requests. That is only while the server is away: otherwise nobody but the server can add one.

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
- Nothing hides the place where the chariot is stored. Press Start away from it, and Stop before getting back.
- The `pass` setting in `database.rules.json` isn't used any more.
- If the driver phone dies, the page carries on by itself when it's opened within 30 minutes. Later than that it waits for Start.
- The free plan allows 100 phones connected at once (Firebase's pricing page, Dec 28, 2026).
- Text rule for any screen: a word is there only because the krewe asked for it or the page can't work without it. No slogans, no jokes, no made-up numbers, 5 words a screen at most.
- Trouble on the driver page is a red picture: a crossed pin for location off, crossed waves for no signal, a crossed lock for a wrong login, a moon when the phone may go to sleep.
