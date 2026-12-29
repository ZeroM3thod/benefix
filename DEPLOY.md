# Benefix — Deploy Guide

The whole app is client-side: pages + `js/store.js`, with all data in each device's
localStorage. `server.js` is only a tiny static file server, so you can host Benefix
on **any Node host or any static host**. No database, no environment variables.

---

## Option A — Node hosting (Render / Railway / Fly.io)

Works exactly as-is, with the pretty routes (`/`, `/expenses`, `/wallet`, `/dues`, `/settings`).

### Render (free tier)

1. Put the `benefix` folder in a GitHub/GitLab repository.
2. On https://render.com → **New → Web Service** → connect the repo.
3. Settings:
   - **Runtime:** Node
   - **Build command:** (leave empty)
   - **Start command:** `node server.js` (or `npm start`)
4. Deploy. Render gives you an HTTPS URL like `https://benefix.onrender.com`.

### Railway

1. https://railway.app → **New Project → Deploy from GitHub repo**.
2. Railway detects `package.json` and runs `npm start` automatically.
3. **Settings → Networking → Generate Domain** to get a public HTTPS URL.

> Set the `PORT` environment variable only if the platform doesn't inject one
> (Render and Railway inject it automatically — server.js already uses it).

---

## Option B — Static hosting (Netlify / Cloudflare Pages / Vercel / GitHub Pages)

Since everything runs in the browser, you can also host just the **`public`** folder as a
static site. The app then lives at `/index.html`, `/expenses.html`, `/wallet.html`,
`/dues.html`, `/settings.html` (open `/index.html` for the home page).

### Netlify (fastest — no Git needed)

1. Go to https://app.netlify.com → **Add new → Deploy manually**.
2. Drag-and-drop the **`public`** folder onto the page. Done — instant HTTPS URL.

### Cloudflare Pages / Vercel / GitHub Pages

1. Push the repo to GitHub.
2. Import it and set the **publish/output directory to `public`** (no build command).
3. Deploy.

---

## Option C — Your own VPS (Ubuntu + PM2 + Nginx)

```bash
# on the server
sudo apt update && sudo apt install -y nodejs npm nginx
scp -r benefix/ user@your-server:/var/www/benefix

# run it forever
sudo npm i -g pm2
cd /var/www/benefix && pm2 start server.js --name benefix && pm2 save && pm2 startup

# nginx reverse proxy (create /etc/nginx/sites-available/benefix)
#   server {
#     listen 80;
#     server_name your-domain.com;
#     location / { proxy_pass http://127.0.0.1:3000; }
#   }
sudo ln -s /etc/nginx/sites-available/benefix /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# free HTTPS
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

---

## Before you share it

- **Use HTTPS.** Browsers restrict storage features on insecure origins.
- **Internet required:** the app shows its "No internet connection" page whenever the
  device is offline; saving is disabled until the connection is back.
- **Data never leaves the device:** each visitor's records live only in their own
  browser's localStorage. Clearing browser/app data erases them — users can back up
  with **Settings → Export data (CSV)** and bring it back with **Restore data (CSV)**.
- **Update:** replace the files and redeploy — no migration step is needed.

## Android (optional, later)

Benefix can be wrapped as a Trusted Web Activity (Bubblewrap/PWABuilder) once the site
is on HTTPS with a web manifest and asset links — see the PRD's Play Store section.
