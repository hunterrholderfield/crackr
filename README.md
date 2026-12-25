# CrackR

A daily trivia heist that runs in the browser. You crack a seven-lock vault by naming answers most people would not think of. Rarer answers pay more loot, and after each answer you bank it or turn the lock again with a rarer one.

## Files

- `index.html` is the whole game: layout, styles and logic. There is no build step.
- `vaults.js` holds the content: seven vaults of seven prompts, each with an answer list ordered from most common to rarest.
- `account.js` holds streaks and saved accounts. `ACCOUNT_API` at the top of the file points at the Supabase project; empty its URL to hide accounts.
- `friends.js` holds invite links and the friends panel.
- `supabase/migrations/` holds the database behind accounts: one table of saves and the three functions the game calls.

## Run it

Serve the folder with any static file server, for example `python3 -m http.server`, and open the address it prints.

## How scoring works

Each answer falls in one of five tiers by its position in the list: Tin $10,000, Copper $25,000, Silver $50,000, Gold $80,000, Diamond $100,000. A lock pays the value of the last valid answer times 1, 1.5 or 2 for one, two or three answers. A later answer must be rarer than the one before it. If it is not, the alarm trips and the lock pays half of what it held.

## Item shop

Loot from scored heists fills a bank that the shop spends. The shop opens after the first heist. Items live in `TOOLS` and `DIALS` in `index.html`, with their prices.

- Tools are used up, one of each per heist, and never work in practice: skeleton key (cancels an alarm), lock pick (retry a first-turn miss), stethoscope (first letter and length of a rarer answer), stopwatch (15 more seconds).
- Dial styles are bought once and only change the look of the dial.

## Progress, streaks and accounts

Bank balance, items and streak are stored in the player's browser. A streak counts scored daily heists finished on consecutive days.

A player can save their progress to an account, which gives them a private safe code. Entering the code on another device shares the same progress. Changes made on two devices are merged, and a day's heist only pays once. There is no email or password, so a lost code cannot be recovered.

The server trusts the save the game sends. That is fine for solo play, but scores must be checked on the server before they are used for leaderboards or play between friends.

## Friends

A player with an account can send an invite link (`?friend=…`). Accepting it makes both players friends, and the game then shows each friend's loot for the day and the running count of days won. Friends' answers are only sent by the server once the player has finished that day's heist. A player can replace their link or remove a friend at any time, and can have up to 50 friends.
