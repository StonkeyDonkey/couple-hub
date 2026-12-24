# Setup notes

## Where things live
- Code: https://github.com/StonkeyDonkey/couple-hub (public — no secrets in it)
- App: https://stonkeydonkey.github.io/couple-hub/
- Apps Script project "Our Hub API":
  https://script.google.com/d/1jQvnQ_GM3QoW1xDevHmYbuFLxpeOySwK-iD2VC5vONqkPHMj0xSQCMwT/edit
- Web app deployment id (never change it — the app and her Shortcut use this URL):
  `AKfycbyJCGsI1XsYtslB_WWYgPbjoNvYQZLykEUzIqu-fGgp_caxrNKga_PpXP4SGfl54w_B_A`
- Data: the Google Sheet "Our Hub data" and the Drive folder "Our Hub photos" in Faris's Drive
  (both made by `setup()`).

## One-time server setup (done once in the Apps Script editor)
1. Open the Apps Script project link above.
2. Pick `Code.js`, choose **setup** in the function menu at the top, click **Run**.
3. Google asks for permission: **Review permissions** → choose your account →
   **Advanced** → **Go to Our Hub API (unsafe)** → **Allow**. (It says "unsafe" only because
   the script is yours and not reviewed by Google.)
4. The log at the bottom says "Setup done" with the Sheet link.
5. Click the ⚙️ **Project Settings** on the left → **Script Properties** → **Add script property**:
   - `FARIS_PIN` = your PIN (4–6 digits)
   - `HER_PIN` = her PIN (4–6 digits)
   → **Save script properties**.
   `SHEET_ID`, `PHOTOS_FOLDER_ID` and `SMS_TOKEN` are already filled in by setup — leave them.

## Updating the server later
```
cd backend
npx clasp push
npx clasp redeploy AKfycbyJCGsI1XsYtslB_WWYgPbjoNvYQZLykEUzIqu-fGgp_caxrNKga_PpXP4SGfl54w_B_A -d "note"
```

## Weekend reading reminder (one time, in the Apps Script editor)
Every Thursday, Friday and Saturday evening her phone gets a reminder to read, unless she has
already logged reading that day. It needs a timer, which only you can add:
1. Open the Apps Script project link above.
2. Click the ⏰ **Triggers** icon on the left → **Add Trigger** (bottom right).
3. Choose: function **readingReminder**, deployment **Head**, event source **Time-driven**,
   type **Day timer**, time **7pm to 8pm** → **Save**. If Google asks for permission, allow it.
The timer runs every day; the code does nothing from Sunday to Wednesday.

## Installing on an iPhone
1. Open the app link above in **Safari**.
2. Tap **Share** (square with arrow) → **Add to Home Screen** → **Add**.
3. Open it from the new pink heart icon and log in with your PIN.
4. On the Home screen of the app, tap **Turn on notifications**, then **Allow**. (Only works from
   the Home Screen icon, not inside Safari.)
