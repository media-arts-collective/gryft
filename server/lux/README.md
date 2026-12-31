# Gryft Lux for members

A member opens `gryft.kreweofvaporwave.com/lux/`, types their email and presses Send. If they are in good standing, they get a mail with a link of their own. The mail says in a few words what it is and who it's from, because a mail that was only a link went to spam. The link marks the phone that opens it. A marked phone sees the real chariot any time, and rides free.

Somebody who isn't in good standing goes on to `/pedal/#dues` instead: Pay your dues, over the box and the button to pedal. The code and its log call that the dues page. Until December 30, 2026 it was the $100 page, which is still on, but nothing leads there. So whoever types an email can tell from that whether it's in good standing. That's the krewe's choice. The page says nothing more, such as a name.

Their email is kept, so the krewe knows who asked: see [The emails that aren't on the list](#the-emails-that-arent-on-the-list). The terms on that page say so.

Nobody is sent there by mistake. It takes a list that was read well within the last hour, with somebody in good standing on it, where every email can be read, and no line that leaves this email open: a word other than yes or no, an empty box, a day that can't be read, or two lines that disagree. In every other case, and on any error, the box turns red and they can try again.

- **A member whose line has no email** can't be told from a stranger, and is sent to pedal. The log of `start` says how many there are.
- **Somebody who paid** comes back marked, by the shared link that the $100 page returns to. That lasts as long as the phone remembers. Put their email on the list soon, or the page sends them to pedal once the phone has forgotten.

## Pedal

`gryft.kreweofvaporwave.com/pedal` is one email box, which the browser offers to fill in, and one button. The page keeps nothing. The script mails the sign-up to Gryft's own address: the subject is always "I want to pedal the Gryft!", and an answer goes to whoever signed up.

- Nothing is ever mailed to the typed address, because anybody can type anybody's. The answer is the same for every email, so it doesn't tell who is on the list.
- One mail a day for each email, and a hundred in all: `pedals` in `SET`. The same email again shows the tick, with no second mail.
- When the script can't take it, because of no signal, an error or a full day, the page opens a ready-written email instead. So does every further press.

## The list

One private Google Sheet that the krewe keeps, in the account that owns the Firebase project. The script only reads that page. It is named `Good standing`, and one of its first ten lines has the headings Email, Good standing and Good until. Capitals don't matter, and `heads` in `Lux.gs` has the other names that they may go by. More columns, such as the name and why, are fine.

- Somebody is in when Good standing is `yes`, or a ticked box, and Good until is empty or not over yet. The last day counts whole. It's a date, or typed as 2027-02-10 or 2/10/2027.
- A line with no email is skipped. Capitals in an email don't matter, nor do dots and + in a Gmail one.
- A person with two emails has two lines, and either one works. To take them off, change both.
- A changed list counts within ten minutes. Off the list: the phone stops seeing the chariot, and goes back to the box for an email. Back on it within 30 days: the same phone works again by itself.
- Columns may be moved and added. The three headings have to stay, and so does the page's name. If one is missing, nothing changes for anybody, and the script's log says why.
- Whoever can edit the sheet can also edit the script in it. Share it with nobody, or to look at only.
- It never goes in this repository, which is public.

For now, the script that runs also lets in any email with a certain word in it, on the list or not. That is one line in `SET`, `also:`. It's empty in this repository, which is public, and filled in by hand in Google's editor. So the live script's code mark differs from the one that `node test/lux-local.mjs` prints. To end it, empty the line there, or paste this repository's version, then run `start` and deploy a new version. Within ten minutes, whoever only came in by it is out.

## The emails that aren't on the list

Whoever types an email that isn't in good standing is kept in the same private sheet, on a page of its own, `Not on the list`: the email, and when it was typed last, in New Orleans time. The script makes that page, and fills it every ten minutes.

- One line for each email. A link that was mailed, an email the script isn't sure about, and anything that isn't a plain email are never kept.
- Fifty new ones in ten minutes at most, and a thousand lines in all. More aren't kept.
- Whether it's kept or not, and whatever goes wrong, they go on to pedal.
- Delete a line, or all but the headings, whenever you like. Columns may be moved and added.
- `save_on` starts it and `save_off` stops it, in the list of functions. It's off to begin with, and only goes on once the terms at `/lux/in/` say that we keep it.

## How it holds

- The script, `Lux.gs`, lives in that sheet, apart from Gryft's other server, which has the Stripe keys. It may open that one sheet and no other, send mail and not read any, and use Gryft's database.
- The mail comes from Gryft's own address, `from` in `SET`. The account's Gmail settings have to have that address under Send mail as. If Gmail refuses, the mail goes out from the account's own address, and the log says so. Three hundred links go out in a day at most.
- In the database a member is a scrambled name. There is no email in it, in the log, or in an answer. An email that isn't on the list waits in the script's own settings, ten minutes at most, until it's in the sheet.
- A link works for a day, on up to five phones for each email. A phone is any browser, on a computer too. A sixth puts out the one that was last used longest ago. Eight links a day at most go to one email. In ten minutes one email can be typed ten times, and everybody together can ask 200 times.
- All marked phones share one place in the database where the chariot is shown, the door. It gets a new name when somebody who knew it comes off the list, and once a day while no chariot is out. The driver's page notices within a minute.
- Only seeing the chariot is locked. A request for a ride isn't tied to a member: see Requests in the README of the whole repository.

## How long a phone stays marked

Until it's off the list, or its browser forgets. [Safari does](https://webkit.org/tracking-prevention/) after 7 days in use without a tap on the site, so on an iPhone a tap a week keeps it. A web page can't ask Safari for longer. A phone that has forgotten gets the box for an email at `/lux/`, and so does any old link from the mail. The site's first address can't tell it was a member's, and shows the ride app that everybody gets.

The mark belongs to the browser that opened the link. An icon on an iPhone's Home Screen is a browser of its own, so it doesn't have Safari's mark, and a link from the mail opens in Safari.

## Put it in place

It needs the database rules with `doors` and `chariot` to be published first.

1. In that Google account, open the list. Don't make another. Then Extensions > Apps Script, and name the project `Gryft Lux`.
2. The code is what `node tools/lux.mjs pack` prints. The manifest is `appsscript.json` from this folder (Project Settings has a box that shows it).
3. Run `start`, and allow what Google asks. The log says what works, how many are in good standing, and which lines it can't read. It writes nothing on the list's page. If it finds no headings, add the list's own names for them to `heads`, here first. Its first line, `code:`, matches the one that `node test/lux-local.mjs` prints when the code there is the code here. It sends no mail.
4. Deploy > New deployment > Web app, run as yourself, open to anyone.
5. `node tools/lux.mjs <the deployment's address>`, then a pull request and `tools/publish.mjs`. The driver's page has to be loaded again once.
6. Run `mail_on`. Until then nobody gets a mail. `mail_off` stops it at once.

## The two shared links from December 2026

They stay. The $100 page sends people back by the one for buyers, so whoever pays has Lux at once. Take the other one out of `passes` in `docs/config.js` whenever nobody needs it, and its door out of `/doors` in the database.

## Tests

`node test/lux-local.mjs` for the server, and `test/lux.html` in a browser for the pages, with a pretend list, pretend mail and a pretend database.
