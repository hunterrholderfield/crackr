# CrackR

A daily trivia heist that runs in the browser. You crack a seven-lock vault by naming answers most people would not think of. Rarer answers pay more loot, and after each answer you bank it or turn the lock again with a rarer one.

## Files

- `index.html` is the whole game: layout, styles and logic. There is no build step.
- `vaults.js` holds the content: twenty-eight vaults of seven prompts, played one a day in order, each with an answer list ordered from most common to rarest.

## Run it

Serve the folder with any static file server, for example `python3 -m http.server`, and open the address it prints.

## How scoring works

Each answer falls in one of five tiers by its position in the list: Tin $10,000, Copper $25,000, Silver $50,000, Gold $80,000, Diamond $100,000. A lock pays the value of the last valid answer times 1, 1.5 or 2 for one, two or three answers. A later answer must be rarer than the one before it. If it is not, the alarm trips and the lock pays half of what it held.

## Item shop

Loot from scored heists fills a bank that the shop spends. The shop opens after the first heist. Items live in `TOOLS` and `DIALS` in `index.html`, with their prices.

- Tools are used up, one of each per heist, and never work in practice: skeleton key (cancels an alarm), lock pick (retry a first-turn miss), stethoscope (first letter and length of a rarer answer), stopwatch (15 more seconds).
- Dial styles are bought once and only change the look of the dial.

Progress, bank balance and items are stored in the player's browser.
