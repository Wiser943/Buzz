# Buzzer Webapp — Foundation Stage 3

Responsive sports-community webapp prototype with a Node.js/Express backend and MongoDB (Mongoose).

## Run locally
1. Install Node.js 18+.
2. Copy `.env.example` to `.env` and set `MONGODB_URI` and a long random `JWT_SECRET`.
3. Run `npm install`.
4. Run `npm start` (or `npm run dev`).
5. Visit `http://localhost:3000`.

The frontend prototype remains in `public/`. Backend code is organized into `config`, `middleware`, `models`, `routes`, `services`, and `utils`.


## API endpoints

### Auth
- `POST /api/auth/register` — body: `{ username, displayName, email, password }`; username 4–24 chars, letters/numbers/underscore, password 8+ characters.
- `POST /api/auth/login` — body: `{ email, password }`.
- `GET /api/auth/me` — requires `Authorization: Bearer <token>`.

### Profile (requires bearer token except public lookup)
- `GET /api/profile/me` — signed-in profile and follower/following counts.
- `PATCH /api/profile/me` — updates only displayName, bio, avatarUrl, coverUrl, avatarSettings.
- `GET /api/profile/:username` — public profile, counts and whether current viewer follows it.
- `POST /api/profile/:username/follow` — follow user.
- `DELETE /api/profile/:username/follow` — unfollow user.

## Authentication token
Tokens currently expire after 7 days. Store tokens carefully on a real client; for production web use, consider secure HttpOnly cookie sessions and refresh-token rotation instead of persistent localStorage.

## Video permission
The User model has `canUploadVideo()` which returns true for verified users or Premium users with active subscription. Video storage, transcoding, billing and moderation workflows are not yet connected.

## Development status
This is a foundation increment, not production-ready. Before launch, add robust request validation, refresh/logout token revocation, email verification, password reset, CSRF protections if cookie auth is used, moderation, audit logs, upload storage, payment provider webhooks, tests and deployment secrets management.


## Stage 4 UI: Authentication + Buzzer brand colors
- Register and login modal forms connect to `/api/auth/register` and `/api/auth/login`.
- JWT token is saved in localStorage for this prototype; production should use secure HttpOnly cookies.
- Color system updated to near-black/white, green primary, and small yellow highlights.
- If the API is not running or MongoDB is not connected, the forms will show an error instead of pretending success.

## Stage 5 — Community feed foundation

This stage adds a MongoDB-backed community feed API and frontend feed interactions:

- Public feed retrieval (`GET /api/posts`, up to 50 per request)
- Authenticated text-post creation (`POST /api/posts`)
- Authenticated like/unlike toggle (`POST /api/posts/:id/like`)
- Comment listing (`GET /api/posts/:id/comments`)
- Authenticated comment creation (`POST /api/posts/:id/comments`)
- Comment count updates
- Frontend feed loading, text composer, like buttons, comments and share actions

### Run locally
1. Install Node.js 18+.
2. Copy `.env.example` to `.env` and configure `MONGODB_URI` and `JWT_SECRET`.
3. Run `npm install`.
4. Run `npm start`.
5. Visit `http://localhost:3000`.

Feed endpoints require a reachable MongoDB connection. This stage does not implement image/video file uploads or real video streaming; the post API's media fields are placeholders for a later secure upload service integration.

## Stage 6 — Media uploads
- Authenticated `POST /api/uploads/post-media` accepts one image (10 MB) or one video (100 MB). Video uploads are blocked server-side unless the authenticated user is Premium (active) or Verified.
- Authenticated `POST /api/uploads/avatar` and `/api/uploads/cover` accept image files and save the returned upload URL to the user profile.
- Development storage uses `public/uploads`; for production, replace local disk storage with object storage (Cloudinary, S3-compatible storage, or equivalent) before deploying multiple server instances.
- Supported images: JPEG, PNG, WEBP, GIF. Supported video: MP4, WEBM, MOV.
- Frontend post composer supports previews, up to four images, or one video, then uploads media before publishing the post.
- Lucide icons are loaded from the CDN in `public/index.html`; the interface uses outline icons rather than emoji glyphs for core controls.

## Stage 7 — ImgBB + SPA routes
- Set `IMGBB_API_KEY` in your environment (Render dashboard). Post images, avatars and covers upload to ImgBB; without a key they fall back to local disk. Videos stay local (ImgBB is images only). Requires Node 18+.
- SPA paths: `/`, `/explore`, `/notifications`, `/create`, `/profile`, `/profile/points`, `/profile/edit`, `/settings`, `/u/:username`, `/post/:id`.
- New `GET /api/posts/:id`.

## Stage 13 — what's new
Live updates (SSE), search, real stories, reposts, comment voting + karma, communities, music (upload, waveform player, playlists, charts, copyright claims and takedowns with 3-strike policy), Paystack payments for badges, ads (manager, approval queue, sponsored posts, optional Google AdSense), opportunities (post, apply, review), appeals, auto-moderation, audit log, upload content checks, rate limits, PWA (installable, alerts while the app is open).

### Environment variables
| Name | Purpose |
|---|---|
| `IMGBB_API_KEY` | image hosting (posts, avatars, covers) |
| `UPLOAD_DIR` | persistent disk path for audio and video (Render disk) — without it files vanish on redeploy |
| `PAYSTACK_SECRET_KEY`, `APP_URL` | badge payments; set the webhook to `APP_URL/api/payments/webhook` |
| `ADSENSE_CLIENT`, `ADSENSE_SLOT` | optional Google ads in the feed |
| `ADMIN_EMAILS` | emails that become admin |
| `BANNED_WORDS`, `AUTO_HIDE_REPORTS` | moderation (rejected words; reports needed to auto-hide, default 3) |

### Notes
- Messages and notifications use Server-Sent Events (works on Render, no extra packages).
- Phone alerts while the app is *closed* need Web Push (VAPID keys + the `web-push` package); the service worker already handles push events.
- Rate limiting is in-memory (single server). Move to Redis if you run several instances.
- Charts rank by plays + 5×likes, all-time.

## Stage 17-19 additions
- **Accounts:** password reset and email verification (Brevo or Resend), change password, delete account, data export.
- **Settings:** notification toggles, message privacy, streak visibility, blocked users, help, Terms and Privacy pages.
- **Feed:** For you / Following tabs, infinite scroll, @mentions, tappable #hashtags, edit post, share previews (Open Graph).
- **Inbox:** search, filters, group chats (up to 200), Buzzer AI (Gemini).
- **Karma Achievements, Professional Dashboard** (post views are counted when a post page is opened by someone other than the author).
- **Predictions:** fixtures and results sync from football-data.org every 30 minutes and settle automatically.
- **Games:** penalty shootout and football quiz (server decides results; daily point cap).
- **Opportunities hub:** categories, cover images, price, spots.
- Audio/video storage is intentionally unchanged (still local disk / UPLOAD_DIR) and will be planned later.


## Admin portal and Mod Apps
- Open `/admin` (`/admn` redirects there). Sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD` set in the Render environment; redeploy after changing them.
- Modded Apps tab: upload logo, screenshots, details, mod features and a download link (or an APK up to 150 MB).
- AdSense: set `ADSENSE_CLIENT` and `ADSENSE_SLOT`. The script is added to every page, `/ads.txt` is served automatically, ads show in the feed and Mod Apps pages, and tapping Download opens a short page with an ad before the link unlocks.
- Set `IMGBB_API_KEY` and a Render disk (`UPLOAD_DIR`) or uploaded images and APKs disappear on redeploy.

## More features
- **Public pages:** `/privacy`, `/terms`, `/about`, `/dmca`, `/contact` (plain HTML for AdSense and search engines), plus `/robots.txt` and `/sitemap.xml`. A cookie notice asks for ad-personalisation consent.
- **App pages:** `/apps/<slug>` has its own title, preview image and Google structured data.
- **Storage:** set the `S3_*` variables (Cloudflare R2, Backblaze B2, AWS S3) so uploaded images and APKs survive redeploys.
- **Mod Apps:** ratings and reviews, "report a problem", "request an app", version history, sorting, one counted download per visitor per 6 hours.
- **Admin:** Inbox (reports, requests, contact messages), Setup & Security (setup check, change password), download stats.
- **Alerts:** web push for new mods, 30-minute kickoff reminders and full-time results (needs the `VAPID_*` variables).
- **Mobile:** More menu (grid icon in the top bar) reaches every section and the alert switches.

## Round 3
- **Engagement:** daily check-in streak (karma), invite links `/?ref=CODE` (+10 / +5 karma, max 20 invites), private prediction leagues, live scores and match chat, polls on posts, trending hashtags.
- **Mods:** "Tested on" date and SHA-256 checksum (auto-filled when an APK is uploaded), scheduled publishing, bulk publish/hide/feature/delete.
- **Admin:** optional 2-step login (authenticator app), one-click JSON backup, labelled mobile tables.
- **Phones:** data saver mode, skeleton loading, language choice (Pidgin, Hausa, Yorùbá, Igbo; reviewed translations welcome).

## Round 4
- **Download-link health check:** daily (and "Check download links" in the admin Mod Apps tab). Broken links appear in the Inbox and show a warning on the app page.
- **Anti-spam:** new accounts (under 24h, not verified, under 50 karma) cannot post links, 5 posts per hour, no duplicate posts, no all-caps shouting.
- **Welcome quiz:** topics, favourite teams and people to follow, shown once after sign-up.
- **Photo filters** (Warm, Cool, B&W, Vivid, Fade, Sepia) and automatic photo resizing in the post composer.
- **Games:** link card to AllConnect. **Layout:** 16px side margin on every phone screen.

## Round 5
- **Desktop:** the 3-column layout now uses up to 97% of the screen (max 1900px) with a 920px feed.
- **Human check** (Turnstile), **welcome + weekly digest emails** (with unsubscribe), **anonymous analytics** and the admin **Growth** tab.
- **Sports:** league filter chips, Nigeria filter, News tab (RSS headlines), match line-ups (admin) shown in the match chat.
- **Reels:** swipe video feed from the More menu or the Home chips. **Android:** see `android/README.md`.

## Glass UI + button system (merged into this version)
- iOS-style frosted glass on sheets, pop-ups, auth card, top bar, bottom bar, cookie notice and toasts (turns into solid panels in data-saver mode or when the device asks for reduced transparency).
- One button system: glossy green primary, glass secondary, 44px tap targets, press animation, spinner while a request runs.
- The Movies screen uses the same glass buttons.
