# Cloudflare Deployment, R2 Storage, Auth, Backups & Cost Guide

This architecture is designed so **St. Xavier's High School, Gamdi-Anand** owns its own accounts and pays **$0/month for typical school traffic** within published Cloudflare free-tier limits, paying only for annual custom domain registration if desired.

> **Important Pricing Disclaimer:** Cloud free-tier limits can change over time. Always verify current quotas on Cloudflare's official pricing pages before scaling. Do **not** assume any service is free indefinitely without periodic usage checks.

---

## 1. Expected Operating Costs & Free-Tier Limits (Verify Current Cloudflare Pricing)

| Component | Service | Published Free Allowance (Check Current Docs) | Notes & Potential Costs |
| :--- | :--- | :--- | :--- |
| **Frontend Hosting** | Cloudflare Pages | Unlimited static requests, unlimited bandwidth, 500 builds/month | Fits a school website easily at $0/month |
| **Server-Side API** | Cloudflare Pages Functions (Workers) | 100,000 requests/day | Adequate for school traffic and admin usage |
| **Database** | Cloudflare D1 (SQLite) | 5 GB storage, 5 million row reads/day, 100,000 row writes/day | Stores events, albums, notices, staff, audit logs |
| **Photo Archive** | Cloudflare R2 | 10 GB storage/month, 1 million Class A ops, 10 million Class B ops, **$0 egress fees** | **Note:** Enabling R2 in Cloudflare requires adding a payment method on file (no charge while within free tier; overages billed per GB/op) |
| **Video Hosting** | YouTube (`@xaviersgamdi-anand`) | $0 (hosted on school's existing YouTube channel) | Website stores only video IDs & metadata |
| **Admin Auth** | Cloudflare Access (Zero Trust Free) | Up to 50 admin users free | Ideal for school staff login without paid auth SaaS |
| **Custom Domain** | `.org.in` / `.edu.in` / `.org` | **Paid annually by school** (typically ~₹800–₹1,500 / year) | Optional; `*.pages.dev` subdomain is free |

---

## 2. Step-by-Step Cloudflare Deployment

### Step A: Create School-Owned Cloudflare Account
The school administration (not an individual volunteer) should create the Cloudflare account using an official institutional email address so the school retains permanent ownership.

### Step B: Install Wrangler & Authenticate
```bash
npm install -g wrangler
wrangler login
```

### Step C: Apply D1 Schema Migrations (`sxhs-gamdi-db`)
`wrangler.toml` is configured with `binding = "DB"`, `database_name = "sxhs-gamdi-db"`, and `migrations_dir = "migrations"`. Apply the existing schema migration (`migrations/0001_initial_schema.sql`) to your remote D1 database:
```bash
npx wrangler d1 migrations apply sxhs-gamdi-db --remote
```

### Step D: Optional — Create Private R2 Bucket for Direct File Uploads
R2 is **optional for the initial deployment**. Without R2, the public site, all bundled campus/event photographs, bundled PDF forms, YouTube videos, and all D1-backed CMS tabs (events, notices, albums, videos, board results, settings, staff, inquiries, URL-linked forms) work normally.

When you later want direct binary photo/PDF uploads from `/admin`:
```bash
npx wrangler r2 bucket create sxhs-gamdi-media
```
1. Uncomment the `[[r2_buckets]]` section in `wrangler.toml` and attach `MEDIA_BUCKET` → `sxhs-gamdi-media` in Cloudflare Pages Bindings.
2. Keep public bucket listing **disabled** so unpublished/pending media can never be enumerated.
3. Organize objects strictly under these prefixes (enforced automatically by `cloudflare/media.ts` and `server/storageAdapter.ts`):
   - `school-media/campus/original/` and `school-media/campus/optimized/`
   - `school-media/events/<YYYY>/<category>/original/` and `.../optimized/`
   - `school-media/staff/original/` and `.../optimized/`
4. Approved images are served exclusively through `/api/media/:id`.

### Step E: Deploy to Cloudflare Pages
```bash
npm run build
npx wrangler pages deploy dist --project-name=st-xaviers-gamdi-anand
```
Or connect the GitHub repository directly inside **Cloudflare Dashboard → Workers & Pages → Create Application → Pages** with:
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Bindings:** Attach D1 binding `DB` → `sxhs-gamdi-db` (`MEDIA_BUCKET` is optional until R2 is enabled).

---

## 3. Configuring Production Authentication

Production administration in `functions/api/[[route]].ts` **fails closed** (returns `503 Service Unavailable`) until real authentication secrets are configured. Never bypass this gate.

### Option 1 (Recommended — Free for up to 50 School Staff): Cloudflare Access
1. In **Cloudflare Zero Trust → Access → Applications**, create a Self-Hosted Application protecting `/admin` and `/api/admin/*`.
2. Add an Allow policy listing only verified school administrator and editor email addresses (email one-time PIN or Google Workspace login).
3. Copy your Application Audience (`AUD`) tag and Team Domain into Cloudflare Pages Environment Variables (Encrypted Secrets):
   - `CF_ACCESS_TEAM_DOMAIN`
   - `CF_ACCESS_AUD`

### Option 2: Server-Side Secret Passcode + Signed Sessions
In **Cloudflare Pages → Settings → Environment Variables (Encrypted Secrets)**, set:
- `SESSION_SECRET` (generate with `openssl rand -hex 32`)
- `ADMIN_SUPER_EMAIL`
- `ADMIN_SUPER_PASSWORD` (strong 16+ character passphrase)

Never put any of these variables in `VITE_*` client env vars or commit them to Git.

---

## 4. Configuring a Custom Domain
1. Register the school's domain (e.g., `stxaviersgamdi.org.in` or `stxaviersgamdianand.edu.in`) in the school's own registrar account.
2. Point nameservers to Cloudflare (free DNS + automatic SSL/TLS).
3. In **Cloudflare Pages → Custom Domains**, add the domain and `www.` subdomain.
4. Update canonical URLs in `public/robots.txt` and `public/sitemap.xml` to match the final custom domain.

---

## 5. Backup & Restoration Procedures

### Database Backup (D1 Export)
Run monthly or before major updates:
```bash
wrangler d1 export sxhs-gamdi-db --remote --output=backups/sxhs-db-$(date +%F).sql
```
Store encrypted copies on the school's official offline drive or institutional Google Drive.

### Database Restoration
```bash
wrangler d1 execute sxhs-gamdi-db --remote --file=backups/sxhs-db-YYYY-MM-DD.sql
```

### Original Media Archive Export (R2)
Because R2 is S3-compatible with $0 egress fees, the school can export all original photographs at any time using `rclone`:
```bash
rclone sync r2:sxhs-gamdi-media/school-media ./school-media-backup --progress
```
This guarantees zero vendor lock-in: the school always retains full ownership of every original photograph and database record.
