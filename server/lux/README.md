# Gryft Lux for members

A member opens `gryft.kreweofvaporwave.com/lux/`, types their email and presses Send. If they are in good standing, they get a mail with a link of their own. The link marks the phone that opens it. A marked phone sees the real chariot any time, and rides free.

After Send there is an envelope, whoever typed whatever, and it takes the same time. So nobody can find out from the page who is on the list.

## The list

One private Google Sheet that the krewe keeps, in the account that owns the Firebase project. The script only reads it. Its page is named `Good standing`, and one of its first ten lines has the headings Email, Good standing and Good until. Capitals don't matter, and `heads` in `Lux.gs` has the other names that they may go by. More columns, such as the name and why, are fine.

- Somebody is in when Good standing is `yes`, or a ticked box, and Good until is empty or not over yet. The last day counts whole. It's a date, or typed as 2027-02-10 or 2/10/2027.
- A line with no email is skipped. Capitals in an email don't matter.
- A person with two emails has two lines, and either one works. To take them off, change both.
- A changed list counts within ten minutes. Off the list: the phone stops seeing the chariot, and goes back to the box for an email. Back on it within 30 days: the same phone works again by itself.
- Columns may be moved and added. The three headings have to stay, and so does the page's name. If one is missing, nothing changes for anybody, and the script's log says why.
- Whoever can edit the sheet can also edit the script in it. Share it with nobody, or to look at only.
- It never goes in this repository, which is public.

## How it holds

- The script, `Lux.gs`, lives in that sheet, apart from Gryft's other server, which has the Stripe keys. It may open that one sheet and no other, send mail and not read any, and use Gryft's database.
- In the database a member is a scrambled name. There is no email in it, in the log, or in an answer.
- A link works for a day, on up to five phones for each email. A phone is any browser, on a computer too. A sixth puts out the one that was last used longest ago. Five links a day at most go to one email, and everybody together can ask 200 times in ten minutes.
- All marked phones share one place in the database where the chariot is shown, the door. It gets a new name when somebody who knew it comes off the list, and once a day while no chariot is out. The driver's page notices within a minute.
- Only seeing the chariot is locked. A request for a ride isn't tied to a member: see Requests in the README of the whole repository.

## How long a phone stays marked

Until it's off the list, or its browser forgets. [Safari does](https://webkit.org/tracking-prevention/) after 7 days in use without a tap on the site, so on an iPhone a tap a week keeps it. A web page can't ask Safari for longer. A phone that has forgotten gets the box for an email at `/lux/`, and so does any old link from the mail. The site's first address can't tell it was a member's, and shows the ride app that everybody gets.

The mark belongs to the browser that opened the link. An icon on an iPhone's Home Screen is a browser of its own, so it doesn't have Safari's mark, and a link from the mail opens in Safari.

## Put it in place

It needs the database rules with `doors` and `chariot` to be published first.

1. In that Google account, open the list. Don't make another. Then Extensions > Apps Script, and name the project `Gryft Lux`.
2. The code is what `node tools/lux.mjs pack` prints. The manifest is `appsscript.json` from this folder (Project Settings has a box that shows it).
3. Run `start`, and allow what Google asks. The log says what works, how many are in good standing, and which lines it can't read. It writes nothing in the list. If it finds no headings, add the list's own names for them to `heads`, here first. Its first line, `code:`, matches the one that `node test/lux-local.mjs` prints when the code there is the code here. It sends no mail.
4. Deploy > New deployment > Web app, run as yourself, open to anyone.
5. `node tools/lux.mjs <the deployment's address>`, then a pull request and `tools/publish.mjs`. The driver's page has to be loaded again once.
6. Run `mail_on`. Until then nobody gets a mail. `mail_off` stops it at once.

## The two shared links from December 2026

They go on working until they are switched off, in this order, once members can get their own:

1. Where Stripe's $100 page sends people after paying: `https://gryft.kreweofvaporwave.com/lux/`. It is set to one of the shared links.
2. `node tools/lux.mjs shared off`, then a pull request and `tools/publish.mjs`. Phones marked by those links get the box for an email.
3. Run `shared_off` in the script. It shuts their doors in the database, so a copy of a link shows nothing either.

## Tests

`node test/lux-local.mjs` for the server, and `test/lux.html` in a browser for the pages, with a pretend list, pretend mail and a pretend database.
