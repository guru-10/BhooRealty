# BhooRealty Workers preview

Use this configuration for the separate GitHub-backed preview Worker. Keep the ChatGPT Sites deployment on its existing source and hosting.

1. In Firebase project `bhoo-realty`, enable Email/Password and Google under Authentication. Set the password policy minimum length to eight characters. Under Authentication → Settings → Authorized domains, add the exact Workers preview hostname, without `https://` or a wildcard.
2. In Cloudflare Workers Builds, select the GitHub branch containing these files. The Wrangler configuration runs `node build.mjs` and uses `preview-worker.mjs` as the entry point. Use a recent Wrangler version with resource provisioning, or supply bindings to your existing preview resources in Cloudflare. The bindings are `DB` (D1 database `bhoorealty-preview`) and `BUCKET` (R2 bucket `bhoorealty-preview-media`).
3. Once D1 is provisioned, apply the SQL migrations in order to the preview database. From a Cloudflare-authenticated CLI, use `npx wrangler d1 migrations apply DB --remote`. The final migration inserts the publicly published property snapshot for this preview. It has no personal account data. Photo URLs can still reference public media on the live website.
4. Open the resulting preview URL. Check that the property is present, then test registration, email verification, password sign-in, and Google sign-in. Optionally set `OWNER_SETUP_EMAIL` on the preview Worker to the verified email for its own first Super Admin. Existing live accounts and permissions are not copied.

The preview stores a Firebase ID token in a secure HttpOnly cookie and revalidates it with Firebase on authenticated requests. A session ends when that token expires, so sign in again when prompted. Never supply a Firebase service-account key to this Worker.
