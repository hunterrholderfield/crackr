# CrackR

A daily trivia heist that runs in the browser. You crack a seven-lock vault by naming answers most people would not think of. Rarer answers pay more loot, and after each answer you bank it or turn the lock again with another one.

## Files

- `index.html` is the whole game: layout, styles and logic. There is no build step.
- `vaults.js` holds the content: twenty-eight vaults of seven prompts, played one a day in order, each with an answer list ordered from most common to rarest.
- `account.js` holds streaks and saved accounts. `ACCOUNT_API` at the top of the file points at the Supabase project; empty its URL to hide accounts.
- `landing.js` and `landing.css` are the front page: a looping cartoon of a safe being cracked in a bank full of lasers and cameras, drawn in code (`drawHeist(t)` draws any moment of it), and the "Begin Cracking..." button, which calls `openMenu()`.
- `menu.js` and `menu.css` are the menu behind that button: today's heist, the player's packs, and a room each for old vaults, the item shop, top heists, friends, the pack store and the account.
- The heist screens, end screen and item shop are in `index.html`. The menu and rooms place them.
- `polish.js` and `polish.css` hold the sound effects, animations and the how-to-play screen. `polish()` runs after every redraw and works out what just happened. Sounds are generated in the browser, so there are no audio files.
- `store.js` is the vault pack store: extra vaults sold for real money.
- `share.js` makes the shareable result: the text and the picture.
- `board.js` holds the daily top heists board and the word lists for player aliases.
- `friends.js` holds invite links and the friends panel.
- `privacy.html`, `terms.html` and `legal.css` are the privacy policy and terms. Keep them in step with what the game stores and who receives it.
- `stats.js` counts how far players get each day, and `stats.html` is the private page that shows the totals.
- `tools/rarity.js` reorders the answer lists by what players really answer. It is run by hand and is not part of the game.
- `og.png` is the preview shown when someone posts a crackr.io link.
- `supabase/migrations/` holds the database behind accounts, the board, friends, the pack store and visitor stats. The game can only reach it through the `crackr_` functions.
- `supabase/functions/stripe-webhook/` is where Stripe reports payments and refunds.

## Run it

Serve the folder with any static file server, for example `python3 -m http.server`, and open the address it prints.

## Hosting

The site runs on Cloudflare as a Worker named `crackr` that only serves static files. Every push to `main` publishes the repo's root folder.

- `wrangler.jsonc` is the setup Cloudflare reads. `.assetsignore` lists the files that stay unpublished, so add anything new that players should not be able to open.
- Addresses lose their `.html`: `/stats.html` forwards to `/stats`, keeping anything after `?` or `#`.
- `404.html` is shown for unknown addresses.
- `_headers` stops Cloudflare adding its own Web Analytics script to the pages. The game has its own anonymous stats.
- `crackr.io` is attached to the Worker in the Cloudflare dashboard, and a redirect rule there sends `www.crackr.io` to it.

To see the site exactly as Cloudflare serves it, run `npx wrangler dev`.

## How scoring works

Each answer falls in one of five tiers by its position in the list: Tin $10,000, Copper $25,000, Silver $50,000, Gold $80,000, Diamond $100,000. A lock takes up to three answers:

- A rarer answer lifts the lock to that answer's value times 1, 1.5 or 2 for the first, second or third turn.
- A more common answer is never penalized. It adds half its value to what the lock holds. Diamond then Tin holds $105,000.
- A wrong or repeated answer after the first turn trips the alarm, and the lock pays half of what it held. On the first turn it pays nothing.

`holds` in `index.html` and `crackr.run_loot` in the database both work this out, so change them together.

Small typos are forgiven, with two limits: an answer that exactly names something else in the game is never read as a typo (Australia is not a misspelt Austria), and numbers must match. If a common misspelling is also a real name, add it as an alias in `vaults.js`, as with Columbia for Colombia.

A vault opens for practice once its day has passed, or once the player has finished it as today's heist.

## Item shop

Loot from scored heists fills a bank that the shop spends. The shop opens after the first heist. Items live in `TOOLS` and `DIALS` in `index.html`, with their prices.

- Tools are used up, one of each per heist, and never work in practice: skeleton key (cancels an alarm), lock pick (retry a first-turn miss), stethoscope (first letter and length of a rarer answer), stopwatch (15 more seconds).
- Dial styles are bought once and only change the look of the dial.

## Progress, streaks and accounts

Bank balance, items and streak are stored in the player's browser. A streak counts scored daily heists finished on consecutive days.

A player can save their progress to an account, which gives them a private safe code. Entering the code on another device shares the same progress. Changes made on two devices are merged, and a day's heist only pays once. There is no email or password, so a lost code cannot be recovered.

The server trusts the save the game sends, so a player can edit their own bank. The board does not use the save.

## Top heists board

After the scored heist a player can post it under an alias picked from fixed word lists, so there is no typed text to moderate. The game sends what happened at each lock, never a total. The server rejects runs the rules do not allow, works out the loot itself, takes only the current day, and keeps one heist per player per day.

This stops made-up totals, not every cheat: the answer lists are public in `vaults.js`, and clearing the browser gives a new identity. To take an entry down, delete its row from `crackr.heists`.

## Friends

A player can send an invite link (`?friend=…`). Accepting it makes both players friends, and saves an account for anyone who has none. The game then shows each friend's loot for the day and the running count of days won.

Results shared with friends live in `crackr.results`, apart from the public board, so having friends never posts a heist publicly. The server works out the loot from the run, as it does for the board, and only sends friends' answers once the player's own heist for that day is in. Friends appear under the same two-word aliases as the board. A player can type their own name for a friend, which only they see. Links can be replaced, friends can be removed, and the limit is 50 friends.

## Vault pack store

Packs are sold through Stripe payment links and belong to a safe-code account. A player without an account gets one when they press Buy, and sees the code before paying. The store stays hidden until a product is active, so the game runs the same with or without it.

This repository is public, so **never commit the vaults in a paid pack**. They live only in `crackr.products` in the database, in the same shape as `VAULTS`, and the server sends them only to accounts that own the pack.

How a purchase works: the game asks the server for a payment address, which carries an order number and never the safe code. Stripe takes the payment, then calls `stripe-webhook`, which checks the call is genuine and records it. That unlocks the pack. A full refund locks it again.

To open the store:

1. Run `20261225233000_vault_pack_store.sql` on the Supabase project.
2. In Stripe, make a product and a payment link for each pack. After payment, redirect to `https://crackr.io/?paid`.
3. Deploy the `stripe-webhook` function with JWT verification off. In Stripe, add a webhook to its address for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded` with the snapshot payload, and save its signing secret in Supabase as `STRIPE_WEBHOOK_SECRET`.
4. Add a row to `crackr.products` with the vaults, the link's URL and its `plink_` id, then set `active` to true. Try it in a Stripe sandbox first: an order can be made and paid while the pack is still inactive, so players never see the test. A sandbox and the live account have different signing secrets and link ids.

If a player loses their safe code, find their payment in Stripe, take its client reference ID, and move the order to their new code: `update crackr.orders set code_hash = crackr.hash_code('NEW-CODE') where ref = 'the-reference-id';`

## Deleting a player's data

The privacy policy promises this on request. The player sends their safe code; run both lines in this order, since the second removes the save that names their board entries:

```sql
delete from crackr.heists where player_hash = (select crackr.hash_player(split_part(save->>'board', '.', 1)) from crackr.players where code_hash = crackr.hash_code('THE-CODE'));
delete from crackr.players where code_hash = crackr.hash_code('THE-CODE');
```

The second also removes their friends, results, invite link and orders. For a board entry made without an account, find its row in `crackr.heists` by day, alias and loot.

## Visitor stats

`stats.js` reports the steps a player reaches: opened the game, started today's heist, finished each lock, practiced, shared. Each browser reports a step at most once a day. The database keeps one total per step per day in `crackr.stats`, with no visitor ids, so a person who plays on three days counts three times and the totals cannot be traced to anyone.

The browser's own list of reported steps (`crackr.seen` in local storage) is never sent. Nothing is counted outside crackr.io, in automated browsers, or in browsers that send the Global Privacy Control signal. As with any public counter, someone determined could inflate the totals.

`stats.html` needs a private key. To make one, or to replace a key that got out, run `select crackr.new_stats_key();` in the Supabase SQL editor and open `https://crackr.io/stats.html#THE-KEY`. The page remembers the key, and stops counting your own visits in that browser unless you tick the box at the bottom.

## Rarity from real answers

The order of each answer list, and so its tiers, began as an estimate. To replace it with what players do, `stats.js` reports the first good answer a player gives at each lock of today's heist. The database keeps one total per answer per day in `crackr.answers`, with no visitor ids. It holds fingerprints of the prompt and the listed answer, never typed text. The same browsers are left out as for visitor stats, and so are practice runs and answers given after using the stethoscope.

Only first answers count because the bigger payouts push later ones toward the rare end: in simulated games, counting every turn made the order worse than the estimate.

Nothing changes in the game by itself, so all players of a day see the same tiers and nobody can shift them by sending false counts. To update the lists:

1. Run `select crackr.answer_totals();` in the Supabase SQL editor and save the result as `totals.json`. To leave out days that look tampered with, delete them from `crackr.answers` first.
2. Run `node tools/rarity.js totals.json` to see which answers would change tier. Add `--write` to reorder `vaults.js`.
3. Check the changes, then publish them like any other edit. Avoid a vault that is being played that day, since a heist in progress remembers answers by position.

A list is left alone until 100 players have answered it, and the current order still counts after that. In simulations a poor estimate clearly improved from about 300 players per list, while a good one needed 1,000 or more. Rewording a prompt starts its count again, as does renaming an answer without keeping the old name as an alias.
