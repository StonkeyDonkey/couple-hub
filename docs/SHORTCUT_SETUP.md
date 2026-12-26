# Bank SMS → Cupid: Shortcut setup (on her iPhone)

This sends **only bank transaction SMS** to the app (any SMS containing `للمزيد`).

The shortcut is ready-made: **Cupid Bank SMS** (first called Our Hub Bank SMS), in the Shortcuts app on Faris's Mac. It has
everything in it except the secret SMS code. Her iPhone needs **iOS 27** (Settings → General →
About); on an older iOS use "By hand" below.

## Faris, once (on the Mac)
1. Copy the SMS code: script.google.com → open the project → ⚙️ **Project Settings** →
   **Script Properties** → the value next to `SMS_TOKEN`.
2. Shortcuts → double-click **Cupid Bank SMS** → replace `PASTE THE SMS CODE HERE` with it.
3. Press ▶. Choose **Always Allow** if asked. It should say **Connected!** ("The code in this
   shortcut is wrong" means the paste went wrong.)
4. **Share** → **Copy iCloud Link** → send it to her privately. The code is inside the link, so
   never post it, and stop sharing the link once she has added the shortcut.
5. Leave the automation **off** on your own Mac and iPhone, or your own bank SMS would go into
   her Money.

## Her, once (on the iPhone)
1. Open the link → **Add Shortcut** (or **Get Shortcut**).
2. Tap the shortcut once → **Always Allow** → it says **Connected!**
3. Touch and hold the shortcut → **Edit** → tap the small arrow **›** next to *When I receive a
   message where* → switch **Automation** on → close. (iOS 27 has no Automation tab at the
   bottom any more; the list of automations is under **Library → Automation**.)

If it ever asks before running, open the automation and turn **Confirm Before Run** off.

## By hand (iOS older than 27, about 5 minutes)

You need two things from Faris first:
- **App URL**:
  `https://script.google.com/macros/s/AKfycbyJCGsI1XsYtslB_WWYgPbjoNvYQZLykEUzIqu-fGgp_caxrNKga_PpXP4SGfl54w_B_A/exec`
- **SMS token**: the secret code saved in the script as `SMS_TOKEN`. Faris finds it at
  script.google.com → open the project → ⚙️ **Project Settings** → **Script Properties** →
  copy the value next to `SMS_TOKEN`. Send it to her privately, never post it anywhere
  (anyone with it could add fake transactions; if it leaks, change the value there and
  update the Shortcut).

Steps:

1. Open **Shortcuts** → **Automation** tab → **+** (New Automation).
2. Choose **Message**.
3. Tap **Message Contains** → type `للمزيد` → Done. Leave Sender empty.
4. Select **Run Immediately**. Turn **Notify When Run** off. Tap **Next**.
5. Choose **New Blank Automation** → **Add Action** → search **Get Contents of URL**.
6. Tap the URL field and paste the **App URL**.
7. Tap the arrow to show more options:
   - **Method:** POST
   - **Request Body:** JSON
   - Add four fields:
     | Key | Type | Value |
     |---|---|---|
     | `action` | Text | `sms` |
     | `token` | Text | the SMS token |
     | `text` | Text | tap → select the variable **Shortcut Input** (the message) → set it to its **Content** |
     | `receivedAt` | Text | tap → select the variable **Current Date** |
8. Tap **Done**.

## Test it
Easiest: wait for the next card payment. Within a minute it should show in the Money
transaction list (or in **Money → To sort** for transfers and cash withdrawals).

To check the app's side right away, copy an old bank message and use **Money → 📋 Paste SMS**:
it goes through the same steps as the Shortcut.

Anything the app couldn't read shows up for Faris on his Money tab as **Unreadable SMS**.

## If it stops working
- Low Power Mode can delay automations: the SMS still gets picked up later, or use
  **Money → Paste SMS**.
- Check the automation is still switched on (Shortcuts → Library → Automation; on older iOS, the Automation tab).
- If the bank changes its wording, send the new SMS to Faris so the parser can be updated.
