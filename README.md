# Creator Network

Creator Network is a website where YouTube creators help each other grow in a fair way. Creators can:

- create an account with email and password, or with Google, and log in and log out
- register their YouTube channel and get a unique Creator ID (like `CN-7K2Q9M`)
- submit videos for feedback
- review other creators' videos in rotation: watch the video inside the app, then write feedback in the app
- earn **points** for useful feedback. Points move their own videos up the review queue and in Discover
- find collaboration partners, send invitations and join campaigns
- track channel growth (automatically through Google, or by typing the numbers in)
- choose a membership plan

It has three roles:

- **Super Admin:** you. Approves creators, manages everything, sees statistics, exports data.
- **Moderator:** handles reports, hides bad content and flags suspicious accounts.
- **Creator:** everyone else.

> **Fair play.** The platform follows YouTube's rules. It never organises sub-for-sub, like swaps, paid views or watch-time exchanges, and it never asks for anyone's YouTube password. Messages that ask for these swaps are blocked automatically. Points come only from the quality of written feedback. Watch time, likes, comments and subscribes on YouTube earn nothing.

---

## Part 1: Put the website online (about 20 minutes)

You need two free accounts: **Neon** (for the database) and **Vercel** (to run the website). Your code is already on GitHub.

### Step 1: Create the database on Neon

1. Go to https://neon.tech and sign up (you can use your GitHub account).
2. Press **Create project**. Choose any name, for example `creator-network`, and the region closest to your users.
3. When the project opens, find **Connection string** (on the dashboard, or press **Connect**).
4. Copy the long link that starts with `postgresql://`. Keep it somewhere safe. This is your **DATABASE_URL**.

### Step 2: Put the website on Vercel

1. Go to https://vercel.com and sign up with your GitHub account.
2. Press **Add New… → Project**.
3. Find the `creator-network` repository in the list and press **Import**.
4. Open **Environment Variables** and add these three (name on the left, value on the right):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the link you copied from Neon |
   | `ADMIN_EMAIL` | your own email address. This account becomes the Super Admin |
   | `APP_URL` | leave this for now; you will add it in step 3 |
   | `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | a random key (see below). Without it, anyone who has a page open while you publish an update sees "Something went wrong" when they press a button, until they reload the page |

   The key must be 32 random bytes written in base64 (44 characters ending in `=`). Make one by running `openssl rand -base64 32` in a terminal, or ask Claude to make one for you. Keep it secret and never change it afterwards.

5. Press **Deploy** and wait a few minutes. The database tables are created automatically.

### Step 3: Tell the website its own address

1. When the deployment is finished, Vercel shows your address, for example `https://creator-network-abc.vercel.app`.
2. In Vercel, open your project, then **Settings → Environment Variables**.
3. Add `APP_URL` with your address (no slash at the end), for example `https://creator-network-abc.vercel.app`.
4. Go to **Deployments**, press the **⋯** menu on the newest one and choose **Redeploy**.

### Step 4: Create your admin account

1. Open your website and press **Join free**.
2. Register with **the same email you put in `ADMIN_EMAIL`**. That account automatically becomes the Super Admin and is approved straight away.
3. Without email set up (Part 2, Step A), you will not receive the confirmation email. In that case, open Vercel → your project → **Logs**, search for `verify-email`, and open that link in your browser. Once email is set up, this happens normally.

You will now see **Admin console** and **Moderation** in the menu. The website is live. 🎉

---

## Part 2: Turn on the extra services (optional)

The website works without these. Each one switches on by itself as soon as you add its keys in **Vercel → Settings → Environment Variables** and press **Redeploy**. You can see which services are on in **Admin console → Overview → Services**.

### A. Email (confirmation emails, password reset, approval emails)

The easiest way is **Resend** (free for 3,000 emails a month):

1. Sign up at https://resend.com.
2. Go to **Domains → Add Domain** and follow the steps to connect your domain. If you do not have a domain, you can only send emails to your own address while you test.
3. Go to **API Keys → Create API Key** and copy the key (it starts with `re_`).
4. Add these environment variables in Vercel:

   | Name | Value |
   |---|---|
   | `SMTP_HOST` | `smtp.resend.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | `resend` |
   | `SMTP_PASS` | your Resend API key |
   | `EMAIL_FROM` | `Creator Network <no-reply@yourdomain.com>` (use your verified domain) |

Any other email service that gives you SMTP details (Brevo, SendGrid, Mailgun, Zoho) works the same way.

### B. "Continue with Google" and YouTube channel connection

This lets creators sign in with Google and connect their YouTube channel (read-only) so the site can verify the channel and read subscriber and view counts. One Google setup covers both.

1. Go to https://console.cloud.google.com and sign in.
2. At the top, press the project menu → **New Project**. Name it `Creator Network` and create it.
3. In the search bar, search **YouTube Data API v3**, open it and press **Enable**.
4. In the left menu, open **Google Auth Platform** (it may be called **OAuth consent screen**). Press **Get started** and fill in the app name, your support email, choose **External**, and save.
5. Open **Clients** (or **Credentials → Create credentials → OAuth client ID**):
   - Application type: **Web application**
   - Under **Authorised redirect URIs**, press **Add URI** and enter your address followed by `/auth/google/callback`, for example
     `https://creator-network-abc.vercel.app/auth/google/callback`
   - Press **Create**. Copy the **Client ID** and the **Client secret**.
6. Add in Vercel:

   | Name | Value |
   |---|---|
   | `GOOGLE_CLIENT_ID` | the Client ID |
   | `GOOGLE_CLIENT_SECRET` | the Client secret |

7. Important: while your Google app is in **Testing** mode, only people you add under **Audience → Test users** (up to 100) can use Google sign-in. To open it to everyone, press **Publish app**. Because the app reads YouTube data, Google will ask you to verify it; that review is free and can take a few days. Email and password login keeps working for everyone in the meantime.

### C. YouTube Data API key (video titles and channel checks)

This lets the website check that channel links and videos really exist and fill in video titles by itself.

1. In the same Google Cloud project, go to **APIs & Services → Credentials**.
2. Press **Create credentials → API key** and copy it.
3. Optional but recommended: press **Edit API key**, and under **API restrictions** choose **YouTube Data API v3**.
4. Add `YOUTUBE_API_KEY` in Vercel with this key.

Without this key, the website still checks the link format and reads titles from YouTube's public preview service.

### D. Stripe (online payments for memberships)

Without Stripe, members pay you by bank transfer or another method you describe in **Admin console → Settings → Payment settings**, then press **Request this plan**, and you activate it in **Admin console → Memberships**. With Stripe, they pay by card and their plan switches on automatically.

1. Sign up at https://stripe.com. You can test everything in **Test mode** first.
2. Go to **Product catalogue → Add product**:
   - Name: `Creator Pro`, price `9`, **Recurring**, **Monthly**. Save.
   - Open the product and copy the **Price ID** (it starts with `price_`).
   - Do the same for `Studio` (price `19`).
3. Go to **Developers → API keys** and copy the **Secret key** (starts with `sk_`).
4. Go to **Developers → Webhooks → Add endpoint**:
   - Endpoint URL: your address followed by `/api/stripe/webhook`, for example `https://creator-network-abc.vercel.app/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Save, then copy the **Signing secret** (starts with `whsec_`).
5. Go to **Settings → Billing → Customer portal** and press **Activate**. This gives members a "Manage billing and cancel" page.
6. Add in Vercel:

   | Name | Value |
   |---|---|
   | `STRIPE_SECRET_KEY` | the secret key |
   | `STRIPE_WEBHOOK_SECRET` | the signing secret |
   | `STRIPE_PRICE_PRO` | the Creator Pro price ID |
   | `STRIPE_PRICE_STUDIO` | the Studio price ID |

Keep the plan prices in **Admin console → Settings** the same as in Stripe.

### E. Daily clean-up job

Vercel runs `/api/cron/expire` once a day (set in `vercel.json`) to return overdue review assignments to the rotation and remove old login sessions. Add an environment variable `CRON_SECRET` with any long random text (for example from https://www.random.org/strings/) to switch it on. Pages also do this clean-up on their own when people use them.

---

## Part 3: Running the platform

- **Discover:** "Channels for you" recommends channels in each member's niche (their category, the categories they like and review, and their languages) with a plain "Visit channel" button. "Collab matches" suggests creators open to collaboration with a similar niche, language and channel size, and lets members send a collab or shoutout proposal. Nothing about subscribing or viewing is tracked or rewarded.
- **Approve new creators:** Admin console → Creators. Filter by **Pending**, then press **Approve** or **Reject**, or use **Approve all pending with confirmed email**. You can turn approval off in Settings.
- **Make someone a moderator:** Admin console → Creators → **More** → Role: **Moderator**.
- **Suspend or ban:** Admin console → Creators → **More**. Banned users are logged out at once.
- **Reports:** Moderation → Reports. Hide the content, then press **Resolve** or **Dismiss**.
- **Suspicious accounts:** Moderation → Suspicious accounts lists people with many reports, very short or repeated feedback, many skipped assignments, low helpfulness ratings or duplicate channels.
- **Announcements and categories:** Admin console → Categories and announcements.
- **Review rules, plans and payment text:** Admin console → Settings.
- **Export data (CSV for Excel):** Admin console → Export and log.

### How the review rotation works

**Give to get.** Every review a creator writes (if it passes the quality check) earns **1 review credit**. Each time one of their own videos is sent to a reviewer, it uses 1 credit; if that reviewer skips or runs out of time, the credit comes back. New members start with 0 credits, so their first job after logging in is reviewing other creators' videos. Videos of members who have credits always go out first. So that reviewers never sit idle, the system hands out other videos only when no member with credits has one waiting; you can turn this off in Admin console → Settings for strict give-to-get. You can also give or take credits in Admin console → Creators → More.

The Review queue fills itself: whenever a creator opens it, or finishes or skips a review, it tops up to the active limit and the next video opens on its own. To choose videos, the system:

1. never gives them their own videos or a video they were given before
2. only offers videos that still need reviews (each plan sets how many reviews a video gets)
3. offers videos with the **fewest reviews first**, so everyone gets a fair turn
4. then prefers videos in a **language** the reviewer understands
5. then gives a boost to creators with more **points** (people who write helpful feedback get reviewed sooner)
6. then prefers the reviewer's favourite **categories**
7. gives at most one video per creator at a time and avoids the creator they reviewed last

Each assignment has a deadline (72 hours by default). Late or skipped ones go back into the rotation.

### How reviewing and points work

- The video plays **inside the app** with YouTube's official player. The feedback form unlocks after 1 minute of playing, so reviewers have really seen the video.
- Feedback is written **in the app**: scores for hook, value, audio, editing and packaging, plus "what works", "what to improve" and timestamps. Nobody is ever asked to comment, like or subscribe on YouTube.
- Points for each review:
  - Each feedback box needs at least **10 characters** (admin can change this in Settings). Messages, channel and campaign descriptions also need only 10 characters
  - **0 to 5 points** from an automatic quality check (detailed, specific, has timestamps, not copied from earlier reviews)
  - **−1 to +3 points** when the video owner rates the review from 1 to 5 stars
  - Moderators who hide a review also take its points back
- Points never depend on watch time, views, likes, comments or subscribes.

---

## For developers

**Stack:** Next.js 15 (App Router, server actions), React 19, TypeScript, PostgreSQL with Prisma 6, bcrypt passwords with database sessions in httpOnly cookies, Google OAuth 2.0 (hand-written, no extra library), Nodemailer (SMTP), Stripe Checkout, Billing Portal and webhooks, YouTube Data API v3 and oEmbed.

**Run locally**

```bash
cp .env.example .env          # set DATABASE_URL, APP_URL=http://localhost:3000, ADMIN_EMAIL
npm install
npm run setup                 # creates tables, categories, settings (and the admin if ADMIN_PASSWORD is set)
npx tsx prisma/seed.ts --demo # optional: six demo creators, password Demo12345
npm run dev                   # http://localhost:3000
```

Without SMTP, emails (including confirmation links) are printed in the terminal.

**Checks:** `npm run lint` (type check), `npm test` (URL parsing, policy filter, rotation, points and partner matching).

**Layout**

```
app/(auth)/         login, register, verify email, password reset, onboarding + their server actions
app/(app)/          signed-in pages: dashboard, videos, reviews, feedback, discover, collab, analytics,
                    membership, profile, notifications, moderation, admin (each with server actions)
app/auth/google/    Google OAuth start and callback (sign-in, sign-up, YouTube connect)
app/api/            CSV export, Stripe webhook, cron clean-up, health check
lib/                auth/sessions, settings, matching rules, YouTube, email, Stripe, validation
prisma/             schema, migrations, seed
tests/              unit tests for the core rules
```

**Security notes:** passwords hashed with bcrypt (cost 12); session tokens are random and only their SHA-256 is stored; email and reset tokens are single-use and expire; login, sign-up and reset are rate limited per IP (in memory, so use one server or swap in Redis when you scale out); server actions check role and ownership on every write; CSV export escapes spreadsheet formulas; security headers are set in `next.config.mjs`.
