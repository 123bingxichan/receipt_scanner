# Put the app online and on your iPhone

About 15 minutes, once. You need this computer, your phone, and your GitHub login. Everything here is free.

Two services run the app: **Supabase** keeps your receipts and photos, and **Vercel** runs the website. You
create both accounts yourself, and you are the only one who types in the keys.

Before you start, the new version has to be merged into `main` on GitHub.

## 1. Get the settings file ready (2 minutes)

If the app is running on this computer, stop it first: press **Ctrl+C** in its window. Then, in a terminal in the
project folder, run these one at a time:

```bash
git stash
git switch main
git pull
npm install
npm run cloud:settings
```

- `git stash` sets your own unfinished edits aside, so that they don't get in the way. They are kept until you want them:
  `git stash pop` brings them back. If it mentions a conflict, nothing is lost; ask Claude to sort it out.
- `npm install` prints some warnings, and may mention "critical" problems. They are about tools for testing the app, not
  the app itself. Don't run `npm audit fix`.

This makes a file called `.env.vercel.local`. To open it, run `notepad .env.vercel.local`. Most of it is filled in already. Three lines are empty, and steps
2 and 3 fill them. The file holds secrets: never send it to anyone. Git ignores it.

## 2. Create the database (4 minutes)

1. Go to <https://supabase.com>, sign up, and choose **New project**.
2. Fill in:
   - **Name:** `receipts`
   - **Database password:** a long one made only of letters and numbers. Save it in your password manager.
   - **Region:** West US (North California)
   - If there is a switch for the **Data API**, turn it off. The app doesn't use it.
3. Wait until the project is ready, then click **Connect** at the top. Find **Transaction pooler** and copy the
   address. It has `pooler.supabase.com:6543` in it.
4. Paste it into `.env.vercel.local`, between the quotes after `DATABASE_URL=`. Replace `[YOUR-PASSWORD]`,
   brackets included, with the password from above.
5. In Supabase, open **Settings > API Keys** and copy the **secret** key. It starts with `sb_secret_`. Paste it
   after `SUPABASE_SECRET_KEY=`.

## 3. Say who may use it (1 minute)

1. Put your email address after `ALLOWED_EMAILS=`. For more people, separate the addresses with commas.
2. Save the file and check it:

   ```bash
   npm run cloud:settings
   ```

   It connects to Supabase and tells you in words if something is wrong. Continue when it says **All good** and lists
   the right email addresses.

## 4. Put the website online (4 minutes)

1. Go to <https://vercel.com> and sign up with **Continue with GitHub**. Choose the free **Hobby** plan.
2. Choose **Add New > Project**, and import `receipt_scanner`.
3. Open **Environment Variables**. Copy everything in `.env.vercel.local` and paste it into the first box. Vercel
   splits it into 8 lines. If it offers a choice of environments, pick **Production** only.
4. Click **Deploy** and wait two or three minutes. This also creates the tables in the database.
5. Open the address Vercel gives you, which ends in `.vercel.app`. You should see **Sign in**. If you see
   **Almost there** instead, it lists what to fix.

## 5. Create your account (1 minute)

1. On the sign-in page, tap **Create an account**.
2. Use the email address from step 3, a new password, and the invite code: the `SIGNUP_INVITE_CODE` line in
   `.env.vercel.local`.

An invite code works for anyone whose address you approved, so give it only to them. Create your own account
before you share it.

## 6. Install it on your iPhone (1 minute)

1. Open the address in **Safari** and sign in.
2. Tap the **Share** button, a square with an arrow. On newer iPhones it is inside the **...** menu.
3. Tap **Add to Home Screen**. If it asks, keep **Open as Web App** on. Tap **Add**.
4. Open **Receipts** from your Home Screen and sign in once more. After that it stays signed in for 60 days, and
   using it starts the 60 days again.

## 7. Check that it works (2 minutes)

These parts could not be tested before the app was online, so check them now:

- [ ] Scan a receipt with the camera from the installed app. The items should be right, not sample ones.
- [ ] Pick a photo from your library.
- [ ] Open the receipt's photo. This shows that Supabase is storing photos. Pinch to zoom, then swipe from the left
      edge to go back. You should be on the receipt again.
- [ ] While reviewing, swipe an item left and delete it.
- [ ] Change an item's category, save, and scan the same receipt again. It should come up with your category.
- [ ] In Supabase, open **Storage**. The `receipts` bucket should **not** be marked Public.
- [ ] In Supabase, open **Advisors > Security**. There should be no errors. Notes saying "RLS enabled, no policy"
      are intended: they mean nobody gets in that way.
- [ ] Open the address in a private window. It should ask you to sign in.

Then check that nobody can go around the app. Do this on your computer, once you have scanned at least one receipt:

- [ ] **A photo's address is no use to anyone else.** In the app, open **Receipts**, a receipt, then **View photo**.
      Right-click the photo and copy its address. Open that in a private window. You should see "Sign in", not the
      photo.
- [ ] **The storage behind it is closed.** In Supabase, open **Storage > receipts** and note the folder and file name
      of a photo. In a private window, open
      `https://YOUR-PROJECT.supabase.co/storage/v1/object/public/receipts/FOLDER/FILE`. Any error is right. The photo
      is not.
- [ ] **The public key reads nothing.** In Supabase, open **Settings > API Keys** and copy the **publishable** key. It
      starts with `sb_publishable_`. The app never uses it, but anyone could be holding it. In a terminal, run this with
      your own project and key:

      ```bash
      curl.exe "https://YOUR-PROJECT.supabase.co/rest/v1/Receipt?select=id" -H "apikey: sb_publishable_..."
      ```

      An error, such as "permission denied", is right, and so is an empty `[]`. If you see a list of ids, stop using
      the app and redeploy, which closes the tables again.

## Bring over the receipts from this computer

Do this once, after creating your account online and before you start using the app on your phone:

```bash
npx prisma migrate deploy
npm run cloud:copy -- you@example.com
```

The first line updates the database on this computer. Use your own address in the second. It copies receipts, photos,
recipes, pantry and the category corrections the app learns from into your online account. Nothing on this
computer changes. From then on the two copies are separate: a receipt scanned on your phone does not appear on this
computer.

If it stops halfway, run it again; nothing is copied twice. Don't run it again later, though. It would bring back
anything you have deleted online since, and it doesn't carry over edits made here after the first copy.

## What changes on this computer

The app now asks everyone to sign in, including here. To keep using the copy on this computer without signing in,
add this line to `.env.local` in the project folder:

```
LOCAL_NO_SIGN_IN="on"
```

Write `on` exactly like that. Then stop the app if it is running (**Ctrl+C** in its window), update the local database
and start the app again:

```bash
npx prisma migrate deploy
npm run dev
```

**Without that line** you will see a sign-in page at <http://localhost:3000>, and no way to create an account.
Your receipts are not lost: add the line, restart, and they are back.

The line only works on this computer, at `localhost`, with `npm run dev`. That command now accepts connections
from this computer only, so other devices on your Wi-Fi can't open it. The line does nothing online.

## Use your own address (optional)

This adds `receipts.cedricchan.com` and leaves your existing site alone.

1. In Vercel, open the project, then **Settings > Domains**, and add `receipts.cedricchan.com`.
2. Vercel shows one **CNAME** record. Add exactly that record where you manage the DNS of `cedricchan.com`.
3. Do **not** change nameservers, and don't touch any other record. Those belong to your existing site.
4. Wait until Vercel shows the domain as valid, usually a few minutes.
5. Add the app to your Home Screen again from the new address, and remove the old icon.

## What free means

**Vercel Hobby** is for personal use. It includes far more than a few people need. If you ever went over, the site
would pause until the limit resets; you would not be charged.

**Supabase Free**

- It holds 1 GB of photos, roughly 700 receipts, and 500 MB of data.
- It **pauses a project after about a week without use**, after an email warning. Your data is kept. Open Supabase
  and choose **Resume project**.
- It has **no backups**. Use **Account > Download my data** now and then. That file has everything except photos.

**Reading receipts** uses your OCR.space and Gemini keys, so the app limits scans to 40 a day per person and 150 a
day in total. To change that, add `SCANS_PER_DAY` or `SCANS_PER_DAY_TOTAL` in Vercel.

## Who can see your receipts

- **Other people with an account:** no. Each person sees only their own.
- **Strangers:** no. They get the sign-in page, and can't create an account without an approved address and the code.
- **You, as owner:** yes, everyone's, through Supabase. Tell people you invite.
- **Supabase and Vercel:** they store and run it, so they could technically reach it, as with any hosting.
- **OCR.space** receives each photo to read it. **Google Gemini** receives the text of the items. On Gemini's free
  tier, Google may use that text to improve its products.

The app removes the location and phone details from photos before storing them. Protect your Supabase, Vercel and
GitHub accounts with two-step sign-in: whoever gets into those gets the receipts.

## Later

| To do this                 | Do this                                                                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Let someone in             | Vercel > Settings > Environment Variables > add their address to `ALLOWED_EMAILS`, then redeploy. Give them the address and invite code. |
| Shut someone out           | Remove their address there and redeploy. They are out at once, on every device.                                                          |
| Reset a forgotten password | `npm run account -- new-password you@example.com --cloud`                                                                                |
| See all accounts           | `npm run account -- list --cloud`                                                                                                        |
| Change the invite code     | Change `SIGNUP_INVITE_CODE` in Vercel and redeploy.                                                                                      |
| Lost phone                 | Sign in elsewhere, then **Account > Sign out my other devices**, and change your password.                                               |
| Update the app             | Merge to `main` on GitHub. Vercel updates by itself.                                                                                     |

Settings changed in Vercel only count after **Deployments > ... > Redeploy**.

## If something goes wrong

| You see                                      | Do this                                                                                                    |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The deploy fails                             | Open its log and read the last lines. A wrong `DATABASE_URL` is explained there in words.                  |
| "Almost there"                               | Fix the listed settings in Vercel, then redeploy.                                                          |
| "The database can't be reached"              | Check in Supabase whether the project is paused.                                                           |
| Photos can't be saved                        | Check that `SUPABASE_SECRET_KEY` starts with `sb_secret_` and is from the same project.                    |
| Scans fail online but work on this computer  | OCR.space limits free use by internet address, and Vercel's are shared. Wait a day, or get their paid key. |
| "This photo is too big"                      | Use Safari, or upload a screenshot of the photo.                                                           |
| "Too many attempts" when signing in          | Wait 15 minutes, or sign in on a device you have used before. See below.                                   |
| "Too many attempts" when creating an account | Wait up to an hour. Someone tried 30 wrong invite codes. If it keeps happening, change the code.           |
| No password link arrives                     | Look in spam. One person gets at most 5 an hour, and each works for an hour, so use one you already have.  |

**Wrong passwords.** After 20 wrong passwords for one account, from anywhere, sign-in to it pauses for 15 minutes. A
phone or computer that has signed in to that account before has 10 tries of its own, so someone guessing can't lock
you out there. They could still keep you from signing in on a new device while they go on. Devices already signed in
aren't affected.

## Extras you can add later

**Email links.** With these, new people confirm their address by email instead of using an invite code, and can
reset their own password. Create a <https://resend.com> account, verify a domain there, then add `RESEND_API_KEY`
and `EMAIL_FROM` (such as `Receipts <receipts@your-domain>`) in Vercel. Invite codes stop working once this is on.

**Sign in with Google.** Create an OAuth client at <https://console.cloud.google.com> with the redirect address
`https://YOUR-ADDRESS/api/auth/callback/google`, then add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel.
The button appears by itself. Only approved addresses get in.
