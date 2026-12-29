# Punishments page: suggestion box

The page is static, so ideas and votes are kept in a Google Sheet through a small script (`Code.gs`).
The site calls the script's web app link, set in `punishment-data` → `api` in `index.html`. While `api` is empty, the live page shows only past punishments.

## One-time setup (about 5 minutes, on a computer)
1. Go to https://sheets.new and name the sheet, e.g. "Sloots punishments".
2. Extensions → Apps Script. Delete what's there, paste all of `Code.gs`, and save.
3. Deploy → New deployment → gear icon → Web app.
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Deploy, then approve the access request. Google may warn that it hasn't verified the app: that's normal for your own script (Advanced → Go to project).
5. Copy the Web app URL (ends in `/exec`) and put it in `api`.

## Running it
- Remove an idea: delete its row. Hide it: type anything in the Hidden column.
- Fix a vote: edit the names in the Votes column, separated by commas.
- New season: clear the rows under the header.
- After changing the script: Deploy → Manage deployments → edit → New version. The link stays the same.

## Adding a past punishment
Add `{"y":2026,"o":"Owner","p":"..."}` to `past` in `punishment-data` and set `next` to the next season.

## How votes work
Suggesting and voting both need a name (no anonymous option). One vote per owner per idea, on the honor system: people pick their name, there are no passwords. The page shows who voted.
