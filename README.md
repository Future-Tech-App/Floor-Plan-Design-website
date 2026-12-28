# Floor Plan Designer — PHP website

A plain-PHP (no framework, no Composer) website and backend for the Floor Plan Designer app.

- **Web app (`/app`):** written in PHP, HTML, CSS and JavaScript. PHP renders the pages and runs the construction calculators; a JavaScript canvas editor draws plans in the browser. See [Web app](#web-app-app) below.
- **Classic web app (`/classic/`):** the Flutter app compiled for browsers, kept as a fallback. Every feature now also exists in the PHP web app.
- **Public site:** Home, Features, Download, Support/FAQ (live search), Contact, Privacy Policy, Terms of Use. Its URLs match the current site (`/support`, `/contact`, `/privacy-policy`, `/terms-of-use`).
- **Backend:** stores contact messages in SQLite, applies rate limiting and a honeypot to block spam, and uses CSRF protection, prepared statements and security headers.
- **JSON API:** `/api/v1/version.php` (version gate), `/api/v1/contact.php` (contact form), `/api/v1/auth.php` (web app sign-in), `/api/v1/plans.php` and `/api/v1/notes.php` (saved plans and notes), `/api/v1/generate-plan.php` and `/api/v1/analyze-plan.php` (AI tools), and `/api/v1/ai.php` (AI proxy for the classic app).
- **Admin panel (`/admin`):** a separate PHP admin area: dashboard, contact messages, page-view analytics, AI usage, plan templates, app version rules, site settings (contact details, store links, announcement banner), admins and an activity log. See [Admin panel](#admin-panel).

## Requirements

- PHP **8.1+** with the `pdo_sqlite`, `mbstring` and `curl` extensions
- Apache with `mod_rewrite` (or Nginx; see below)

## Web app (`/app`)

The web app is plain PHP plus vanilla JavaScript; nothing to build.

| URL | What it is | Where the code is |
|---|---|---|
| `/app` | Dashboard: recent plans, tools, templates | `views/app/dashboard.php` |
| `/app/editor` | 2D editor: walls, rooms, doors, windows, 418 library symbols, labels, measurements, undo/redo, export (PDF, PNG, JPEG, SVG, 2D and 3D DXF, 3D picture, plan file) | `views/app/editor.php`, `public/assets/app/editor.js`, `export.js` |
| `/app/plans` | Saved plans: open, rename, duplicate, download, import, delete | `views/app/plans.php`, `public/assets/app/app.js` |
| `/app/plans` → From your phone | The signed-in user's plans from the Android/iOS apps (`?phone=1` in `api/v1/plans.php`, read only). `phone-plans.js` converts them; changes are saved as a website copy. Needs the same Google account in the app. Coloured symbols: `symbols/colored-*`, copied from Android's `colored assets` | `views/app/plans.php`, `public/assets/app/phone-plans.js` |
| `/app/templates` | Plan templates; **Use this template** opens the plan in the editor (`templates.js`). `templates/plans.json` is a copy of Android's file: replace it, don't edit it | `views/app/templates.php` |
| `/app/3d?plan=<id>` | 3D view (three.js, self-hosted in `public/assets/app/vendor/three/`): orbit and walk modes, low/cut-away/full walls, wall height and colour, floor finishes, doors open/closed, realistic 3D furniture, PNG snapshot | `views/app/viewer3d.php`, `public/assets/app/viewer3d.js`, `public/assets/app/furniture3d.js` |
| `/app/ai` | AI floor plan generator: description → one plan per floor | `src/AiPlanGenerator.php`, `views/app/ai_generator.php`, `public/assets/app/ai.js` |
| `/app/ai/analyzer` | AI analyzer: photo of a plan → rooms, sizes and an editable plan | `src/PlanAnalyzer.php`, `views/app/ai_analyzer.php`, `public/assets/app/ai.js` |
| `/app/calculators` | Construction, metal, area and unit calculators, computed by PHP | `src/Calculators.php`, `views/app/calculators/` |
| `/app/notes` | Notes | `views/app/notes.php` |
| `/app/account` | Who is signed in, plan and note counts, cloud backup, log out and delete account (noindex) | `views/app/account.php` |
| `/app/about` | About, privacy and photo credits (units, grid, snapping and wall thickness are set in the editor's Display panel) | `views/app/about.php` |

Routing: `public/index.php` sends every `/app…` URL to `WebApp::dispatch()` (`src/WebApp.php`).

**Saving needs an account.** Anyone can draw and use the calculators, but saving a plan or note opens a "Sign in to save" box with **Sign in with Google** (see [Web app sign-in](#web-app-sign-in-google)). Saved plans and notes go to the user's account on the server and are cached in the browser's local storage (`fpd_plans`, `fpd_plan_<id>`, `floor_plan_notes`), so they appear in every browser the user signs in to. While signed out, the editor keeps the drawing as a draft in the tab and saves it as soon as the user signs in. Signing out removes the plans and notes from that browser; they stay in the account. Users can also download a plan as `.json` and import it again.

**Look:** the web app follows the Android app's blueprint design. `public/assets/app/blueprint.css` holds the colours, headers, tabs, cards and dialogs and is loaded last; `blueprint.js` (`FPUI`) draws the plan pictures and opens the dialogs. Moving decorations rest while the visitor scrolls or touches and are off with `prefers-reduced-motion`.

**Calculator history** (`public/assets/app/calc.js`) stays in the browser (`fpd_calc_history`): only the inputs are stored, 30 per calculator. `POST /api/v1/calc.php` works out the results while typing and for the history list; it stores nothing.

**Help** (`public/assets/app/help.js`, `FPHelp`): ten short lessons drawn on a canvas, plus tips. Update a lesson when the tool it shows changes.

Editor shortcuts: ? help, V select, W wall, R room, D door, N window, F library, T label, M measure, H pan, Shift for straight lines, Del delete, Ctrl+Z / Ctrl+Y undo/redo, Ctrl+S save, `[` `]` rotate an item, Space-drag or right-drag to pan, scroll or pinch to zoom.

## Classic web app (`/classic/`)

`public/classic/` holds the release web build of the Flutter app, kept as a fallback. Don't edit it by hand. Rebuild it from the Flutter project:

```bash
tool/build_web.sh      # run in the Floor-Plan-Flutter repo; writes ../Floor-Plan-Website/public/classic/
```

The script runs `flutter build web --base-href /classic/`, refuses to continue if any API key appears in the output, leaves out the local CanvasKit copy (browsers load it from Google's CDN), and writes an `.htaccess` that tells browsers to check for a new version on every load.

How the Flutter web build differs from the mobile apps (all changes are guarded by `kIsWeb`, so the mobile apps behave exactly as before):

| Area | Web behavior |
|---|---|
| Saved plans | Stored in the browser's local storage. Clearing browser data deletes them. |
| Export, Share and 3D snapshot | The file downloads to the browser's Downloads folder. |
| AI generator and analyzer | Sent to `/api/v1/ai.php`, which adds the Groq key on the server. The key never reaches the browser. |
| Pro, purchases and ads | There are no ads or purchases on the web. Pro buttons explain this and link to the apps. |
| Bubble level | Works on phones and tablets (iOS asks for motion permission). On computers it explains that no sensor is available. |
| Compass | Browsers don't provide magnetometer data, so it points users to the mobile app. |

### AI endpoints

`POST /api/v1/generate-plan.php` (`{"description": "…"}`) and `POST /api/v1/analyze-plan.php` (`{"image": "data:image/jpeg;base64,…"}`) run the AI tools on the server with `src/GroqClient.php`. Both reject cross-origin requests, count every upstream call against `ai_rate_limit`, and return `{"ok": false, "error": "…"}` on failure. Without a key, the generator falls back to the built-in layout engine; the analyzer returns 503.

### AI proxy (classic app)

`POST /api/v1/ai.php` accepts the same JSON as Groq's chat-completions API, without the `Authorization` header. It:

- rejects cross-origin requests;
- only allows models listed in `ai_models`;
- caps `max_tokens` (default 8,000) and the request size (default 8 MB, enough for the analyzer's photo);
- limits each IP to 30 requests per hour (`ai_rate_limit`).

Set the key either with the `GROQ_API_KEY` GitHub secret, which the deploy workflow writes to `config/secrets.php`, or by creating that file yourself:

```php
<?php return ['groq_api_key' => 'gsk_…'];
```

Without a key, the generator falls back to its built-in layouts and the analyzer shows "AI features are not configured on this server yet".

## Admin panel

A separate admin area at `/admin`, built in plain PHP. All of its code is in the `admin/` folder:

| Path | What it is |
|---|---|
| `admin/src/AdminApp.php` | Routes and handles every `/admin` page |
| `admin/src/AdminRepo.php` | Database queries used only by the admin panel |
| `admin/src/Auth.php` | Admin sign-in and sessions |
| `admin/views/` | Admin pages; `admin/views/layout/` has the signed-in and sign-in layouts |
| `admin/assets/` | `admin.css` and `admin.js`, served by PHP at `/admin/assets/…` |

`admin/` sits outside the web root, like `src/` and `views/`. `src/bootstrap.php` loads its classes and `public/index.php` sends every `/admin…` URL to `AdminApp::dispatch()`. Every page needs a signed-in admin; all forms use CSRF tokens.

| Page | What it does |
|---|---|
| Dashboard | Unread messages, page views (7 days, today, change vs. previous week), AI requests and success rate, 14-day charts, top pages, latest messages, system status |
| Messages | Filter, search, bulk mark read/unread/delete, CSV export, full message view with reply-by-email |
| Users | Everyone who signed in to the web app or a mobile app: plans and notes per user, phones, last sign-in, sign out of the web app, delete the user with all their data |
| Saved Plans | Every plan saved in the web app or the Android/iOS apps, with the user's email if they were signed in: search (name or email), filter by source or user, drawn preview of each floor, JSON download, delete |
| User Notes | Every note saved in the web app or the mobile apps, with the user's email if they were signed in: search, filter by source, user or device, full text, delete |
| Analytics | Page views for 7/30/90 days, website vs. web app, most viewed pages. Only daily counts per page are stored: no cookies, IP addresses or visitor IDs, and bots are ignored |
| AI Usage | Requests per day, success rate, error types, busiest (masked) IPs; switch the AI tools off and set the hourly per-visitor limit; clear old logs |
| Templates | Upload (JPG/PNG/WebP, 5 MB) and delete the plan templates shown at `/app/templates`. The `public/assets/app/templates` folder must be writable |
| App Versions | Latest version and force/optional update rules served by `/api/v1/version.php` |
| Site Settings | Google sign-in client ID for the web app, support email, tagline, Google Play and App Store links (override `config/app.php`), and an announcement banner shown on the website and web app |
| Admins / My Account | Add or remove admins, change your password |
| Activity Log | Every sign-in and change, with admin, time and masked IP |

### Plan backups

`POST /api/v1/plans.php` stores plans from the web app (`public/assets/app/app.js`, `FPSync`) and the mobile apps (`lib/services/storage/plan_sync_service.dart`).

- **Mobile apps:** no account needed. Each phone sends a random private client id, and the server keeps only a SHA-256 hash of it (`plans.owner`), so only that device can update or delete its plans.
- **Signed-in phones:** plans belong to the account instead of the phone (`src/PlanSync.php`): the account's phones with the same app list, download, change and delete the same plans. Each plan has a server-set `version`; a save based on an older one is refused with 412. The API is described in `public/api/v1/plans.php`. Test: `php tests/plan-sync.php` (temporary database).
- **Web app:** saves need a signed-in user (`401` otherwise). Plans are stored under the account (`plans.owner` = hash of `user:<id>`, `plans.user_id` = the user), so every browser the user signs in to sees the same plans. `GET /api/v1/plans.php?list=1` and `?id=<plan id>` return the signed-in user's own plans; `app.js` (`FPSync.pull`) downloads them after sign-in.
 Saves are sent 1.5 s after a change; deletes remove the server copy; failed uploads are retried. Limits: 2 MB per plan, 300 plans per device, 600 writes per IP per hour (`plans_rate_per_hour`). Both plan formats (web `walls/rooms/openings/items`, app `floors[].elements`) are read by `src/PlanStore.php` for counts and previews.

Notes use `POST /api/v1/notes.php` with the same private client id: each device sends its whole notes list (`{client, source, notes:[...]}`), which replaces its notes on the server (`src/NoteStore.php`), so edits and deletions are mirrored. Web app notes need a signed-in user and are stored under the account, like web app plans; `GET /api/v1/notes.php` returns them. Limits: 2 MB per request, 500 notes per device, 20,000 characters per note.

Old admin URLs (`/admin/login.php`, `/admin/index.php`, `/admin/settings.php`, `/admin/setup.php`) redirect to the new pages.

## Web app sign-in (Google)

Users sign in with Google before saving (`src/GoogleAuth.php`, `src/UserAuth.php`, `public/api/v1/auth.php`, `FPAuth` in `public/assets/app/app.js`). There is no password to manage and no client secret: the browser gets a signed ID token from Google Identity Services, and the server checks its RS256 signature against Google's published keys (cached in `data/google_certs.json`), the audience (your client ID), issuer, expiry and that the email is verified.

Set it up once:

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type **Web application** (set up the OAuth consent screen first if asked; only the basic profile and email are used).
2. Under **Authorized JavaScript origins** add `https://floorplandesigner.app` (and `http://localhost:8000` for local testing). No redirect URI is needed.
3. Paste the client ID (`…apps.googleusercontent.com`) into **Admin → Site Settings → Web app sign-in**, or set `google_client_id` in `config/local.php`.

Until this is done, the web app shows "Google sign-in isn't set up" and nobody can save. Accounts are stored in `users`; "keep me signed in" uses an `fpd_user` cookie (60 days) whose token is stored only as a SHA-256 hash in `user_sessions`. Admins see users in **Admin → Users**.

### Email accounts and Apple

"Create account", email login and "Sign in with Apple" use the apps' Firebase project (`firebase_web_key` and `firebase_project_id` in `config/app.php`), so a person has one account in the apps and on the web. The browser talks to Firebase itself (passwords never reach this server) and sends the signed ID token to `POST /api/v1/auth.php` (`{"action": "firebase", "token"}`), which `AppAccounts::webSignIn` checks. An empty `firebase_web_key` leaves only Google.

For Apple, add `floorplandesigner.app` in Firebase console → Authentication → Settings → **Authorized domains**. Tests: `php tests/web-sign-in.php`.

## Mobile app sign-in (Firebase)

The apps sign in with Firebase Authentication. After a sign-in the app sends its Firebase ID token to `POST /api/v1/app-auth.php` (`{client, source, token, name}`); `src/AppAccounts.php` checks the signature against Google's published keys (cached in `data/firebase_certs.json`), the project (`firebase_project_id` in `config/app.php`) and the expiry, then saves the person in `users` and links the phone in `app_devices`. From then on, plans and notes from that phone carry the user. Signing out sends `{client, source, signout: true}`, which removes the link but keeps what was saved. Guests are not stored.

- Someone who uses the same Google account in the app and the web app is one user in the panel. Accounts are never joined by email address, because the address of an email-and-password account may not be confirmed.
- This only labels data for the panel: app plans don't appear in the web app or the other way round.
- If an admin deletes a user who still uses the app, the account comes back the next time the app reports its sign-in (at most a day later).
- Connected so far: the Android app.

## Quick start (local)

```bash
cd Floor-Plan-Website
php bin/create-admin.php admin        # prompts for a password (min 10 chars)
php -S localhost:8000 -t public public/index.php
```

Open http://localhost:8000 for the site and http://localhost:8000/admin for the admin panel.

The SQLite database is created automatically at `data/floorplan.sqlite` the first time a page is loaded.

## Deploying

1. Upload the whole `Floor-Plan-Website/` folder (you can leave out `react-website/`).
2. Point the domain's **document root at `Floor-Plan-Website/public`**. `config/`, `src/`, `views/`, `admin/` and `data/` must stay outside the web root.
3. Give the web server user write access to `data/`.
4. Copy `config/local.example.php` to `config/local.php` and set your values (iOS App Store link, support email, `base_path` if the site lives in a sub-folder).
5. Create an admin account: `php bin/create-admin.php <username>`.

### Switching floorplandesigner.app from the React site

Manual zip method for a hosting account that holds only this website. If the account hosts other websites, use the GitHub Actions setup below instead: it keeps everything inside the site's own folder.

The domain is hosted on Thundercloud: its nameservers are `ns0/ns1.thundercloud.uk` and the server sends an `nginx` header. If the account uses cPanel, the site files live in `public_html/`.

SSH is closed on this server, so deploy through cPanel's File Manager with the prebuilt zip:

1. **Build the zip** on your computer: run `bin/build-deploy.sh`. This creates `dist/floorplandesigner-deploy.zip`, plus `dist/ADMIN_SETUP_URL.txt` containing a one-time admin setup link.
2. **Back up the current site.** In cPanel → File Manager, open `public_html/`, select all (turn on *Show Hidden Files* in Settings), then use *Compress* to make a zip and download it. This backup includes the live `.well-known/assetlinks.json`; the new zip contains a copy too.
3. **Clear out the React build.** Delete everything inside `public_html/` except `.well-known/`.
4. **Upload and extract.** Go to your **home folder**, the one that *contains* `public_html`, not `public_html` itself. Upload `floorplandesigner-deploy.zip`, right-click it, choose *Extract*, and confirm overwriting. This fills `public_html/` and creates `src/`, `views/`, `admin/`, `config/`, `bin/` and `data/` next to it. Delete the zip afterwards.
5. **Choose the PHP version.** In cPanel → *Select PHP Version* (or *MultiPHP Manager*), choose PHP 8.1 or newer and make sure `pdo_sqlite` and `mbstring` are enabled.
6. **Create the admin account.** Open the link from `dist/ADMIN_SETUP_URL.txt`. The page only works while no admin exists and the token matches, and it disables itself once the first admin is created.
   - If you have SSH elsewhere, you can instead run `php bin/create-admin.php <username>` from the home folder.
7. **Check these URLs after the switch:**
   - `https://floorplandesigner.app/app-ads.txt` shows the AdMob line. **AdMob needs this file.**
   - `https://floorplandesigner.app/.well-known/assetlinks.json` returns JSON with a 200 status and no redirect, on both the apex domain and `www.`. **Android App Links need this.**
   - `/privacy-policy` and `/terms-of-use` load. The app and the store listings link to them.
   - `/sitemap.xml` returns XML. Submit it in Google Search Console.

### Automatic deploys (GitHub Actions)

`.github/workflows/deploy.yml` runs on every push to `main` (or by hand: *Actions → Run workflow*):

1. **Check:** lints every PHP file and smoke-tests all pages and APIs. If anything fails, nothing is deployed.
2. **Safety check:** logs in over FTPS and confirms the target folder contains `floorplan-deploy-target.txt`. If it doesn't, it stops before uploading anything, so a wrong FTP account can never overwrite another website on the same hosting account.
3. **Deploy:** uploads one self-contained site folder: `public/` (the document root) plus `src/ views/ admin/ config/ bin/ data/` next to it. Only changed files are uploaded, and files it didn't upload (the database in `data/`, `config/local.php`, anything else) are never deleted or overwritten.
4. **Verify:** checks the live `app-ads.txt`, `assetlinks.json` (apex and `www.`), `sitemap.xml`, the privacy policy, admin CSS and the version API.

**One-time setup** (safe on a cPanel account that hosts several websites):

1. Use an FTP account locked to this site's folder only, e.g. `deploy@hhealthcare.net` with directory `/home/hhealthc/floorplandesigner.app`.
2. In that folder, create an empty file `floorplan-deploy-target.txt` (cPanel → File Manager → *+ File*).
3. Add repository secrets (GitHub → *Settings → Secrets and variables → Actions*):

| Secret | Value |
|---|---|
| `FTP_SERVER` | `cloud526.thundercloud.uk`: the server's TLS certificate is issued to this name, so `ftp.hhealthcare.net` fails the certificate check |
| `FTP_USERNAME` | `deploy@hhealthcare.net` |
| `FTP_PASSWORD` | that account's password |
| `GROQ_API_KEY` | *(optional)* Groq key for the AI tools, written to `config/secrets.php` outside the web root |

4. Run the deploy, then in cPanel → *Domains* set floorplandesigner.app's **document root to `floorplandesigner.app/public`**, so `src/`, `config/` and `data/` stay outside the web root. Set PHP 8.1+ for the domain in *MultiPHP Manager*. Re-run the workflow's Verify step after switching.

Leave `FTP_SERVER_DIR` unset when the FTP account is locked to the site folder. Only set it (ending in `/`) if the account's root is above that folder.

**First admin without SSH:**

1. Generate a token on your computer with `openssl rand -hex 32`.
2. Add it as the secret `ADMIN_SETUP_TOKEN`, then deploy.
3. Open `https://floorplandesigner.app/admin/setup?token=<token>` and create your admin.
4. Delete the secret. The next deploy then removes the token file from the server.

You can skip this if you already created an admin with the zip's setup link.

**Troubleshooting**

- **"unable to open database file":** PHP can't write to `data/`. Set its permissions to 755 in File Manager, or 775 if PHP runs as a different user.
- **Too many redirects:** the host's proxy isn't passing an HTTPS signal. Comment out the second redirect block in `public/.htaccess` and enable *Force HTTPS Redirect* in cPanel → *Domains* instead.
- **The old React page still shows:** the domain's document root still points at the old folder. Set it to `floorplandesigner.app/public` (see setup step 4).

`.htaccess` 301-redirects `http://` and `www.` to `https://floorplandesigner.app`. `/.well-known/` is excluded, because Android won't follow redirects when it verifies App Links. If the server runs Nginx only, without Apache behind it, `.htaccess` is ignored and the host must apply the Nginx rules below.

### Nginx

```nginx
root /var/www/php-website/public;
index index.php;
location ^~ /.well-known/ { try_files $uri =404; default_type application/json; }
location / { try_files $uri $uri/ /index.php?$query_string; }
location ~ \.php$ { include fastcgi_params; fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name; fastcgi_pass unix:/run/php/php-fpm.sock; }
```

## API

### `GET /api/v1/version.php?platform=android&version=3.0.2+32`

Both mobile apps call this each time they start. If the version gate is disabled or the version can't be parsed, the API returns `ok` (it fails open).

```json
{
  "status": "ok | optional_update | update_required | blocked",
  "installed_version": "3.0.2+32",
  "minimum_version": "3.0.0",
  "optional_version": "3.0.2",
  "latest_version": "3.0.2",
  "message": "",
  "store_url": "https://play.google.com/store/apps/details?id=com.buildsmart.homedesigns",
  "announcement": {"id": "1a2b3c4d", "text": "Now with 3D walkthroughs", "link": "https://floorplandesigner.app/features"},
  "checked_at": "2026-11-13T10:00:00+00:00"
}
```

Set the rules in **Admin → App Versions**, separately for Android and iPhone because their version numbers differ. `announcement` is `null` unless the banner and **Also show in the mobile apps** are both on in **Admin → Site Settings**; the apps show each `id` once.

> App versions released before this check was added don't call this endpoint. The apps also still follow the Firebase settings (Remote Config and Firestore `config/app`).

### `POST /api/v1/contact.php`

Accepts JSON or form data with `name`, `email`, `subject` and `message`.

- `201` the message was saved
- `422` validation failed; the response includes an `errors` object with one entry per field
- `429` too many messages from this IP (the default limit is 5 per 15 minutes)

```bash
curl -X POST http://localhost:8000/api/v1/contact.php \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ali","email":"ali@example.com","subject":"Support","message":"Export button does nothing on my phone."}'
```

## Structure

```
Floor-Plan-Website/
├── admin/                   admin panel (/admin)
│   ├── src/                 AdminApp (routes, pages), AdminRepo (queries), Auth (sign-in)
│   ├── views/               admin pages and layouts
│   └── assets/              admin.css and admin.js, served at /admin/assets/
├── bin/create-admin.php     CLI: create or reset an admin user
├── config/app.php           defaults (override in config/local.php)
├── data/                    SQLite database (git-ignored)
├── public/                  web root
│   ├── index.php            front controller for public pages
│   ├── api/v1/              JSON endpoints
│   └── assets/              css, js, images
├── react-website/           the earlier React site (not deployed; see below)
├── src/                     bootstrap, helpers, Database, Repository, VersionGate, ContactService, web app
└── views/                   layouts, public pages, web app pages
```

`react-website/` is the earlier React version of floorplandesigner.app (`npm install`, then `npm start` or `npm run build`), kept for reference. The deploy workflow only uploads `public/`, `src/`, `views/`, `admin/`, `config/` and `bin/`, so it is never deployed.

This project was moved out of the Flutter app repo (`Floor-Plan-Flutter`, where it was `php-website/` and `website/`). Its git history up to the move comes from there.

## Notes

- The Privacy Policy and Terms of Use are drafts based on the app's data-safety audit (`PLAY_DATA_SAFETY.txt`). Have them reviewed before you publish.
- The admin login allows 5 failed attempts per IP address every 15 minutes and adds a delay after each failure. For extra protection, restrict `/admin` by IP at the web server.
