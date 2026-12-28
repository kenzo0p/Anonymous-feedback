# Deployment

You enter every secret yourself, in each provider's dashboard. Never put a real
secret in a file that git tracks. Menu names can change over time.

## 1. MongoDB Atlas

1. Create a project and a cluster.
2. **Database Access**: add a user for this app only, with a long generated
   password and the role `readWrite` on the database `whistr`, not admin.
3. **Network Access**: add `0.0.0.0/0`. Vercel's normal functions have no fixed
   IP address, so a shorter list would block the app. This means the password is
   what protects the database, so make it strong and use it nowhere else.
4. Copy the connection string and add the database name before the `?`:
   `...mongodb.net/whistr?...`. This is `MONGODB_URI`.

## 2. Upstash Redis

1. Create a Redis database in a region close to your Vercel functions.
2. Copy the **REST** URL and token: `UPSTASH_REDIS_REST_URL` and
   `UPSTASH_REDIS_REST_TOKEN`.

Without these the app still runs, but each server copy counts separately, so the
limits are weak on Vercel.

## 3. Resend

1. Add a domain you own and create the DNS records Resend shows you.
2. When it is verified, create an API key: `RESEND_API_KEY`.
3. Set `EMAIL_FROM`, for example `Whistr <hello@your-domain.com>`. It must use
   exactly the verified domain.

Without a verified domain, Resend delivers only to your own account's address,
so **nobody else can verify a password account**.

## 4. Google and GitHub sign-in (optional)

Create an OAuth app with each provider and use these callback URLs:

- `https://YOUR-SITE/api/auth/callback/google`
- `https://YOUR-SITE/api/auth/callback/github`

People who only use GitHub sign-in cannot answer surveys. They need an account
whose email the app has verified: a password account or Google.

## 5. Vercel

1. Import the GitHub repository.
2. In the project settings, choose **Node.js 24.x**.
3. Add the environment variables below for **Production** only. Preview
   deployments run unmerged code, so they should not reach real data. If you
   want working previews, give them a separate database and separate secrets.
4. Deploy. After changing a variable, redeploy.

| Variable | Needed | Value |
| --- | --- | --- |
| `MONGODB_URI` | Yes | From step 1 |
| `NEXTAUTH_SECRET` | Yes | `openssl rand -base64 32` |
| `NEXTAUTH_URL` | Yes | `https://YOUR-SITE`, no slash at the end |
| `SURVEY_KEY_SECRET` | Yes | `openssl rand -base64 32`, run again |
| `IP_HASH_SALT` | Recommended | `openssl rand -base64 32`, run again |
| `RESEND_API_KEY`, `EMAIL_FROM` | Yes | From step 3 |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Yes on Vercel | From step 2 |
| `OPENAI_API_KEY` | For AI features | From OpenAI. Set a spending limit there too |
| `CRON_SECRET` | For the weekly digest | `openssl rand -base64 32`, run again |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | From step 4 |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Optional | From step 4 |
| `BLOCKED_WORDS` | Optional | Extra blocked words, separated by commas |

Do **not** set `AI_PROVIDER` in production. `mock` shows sample text instead of
a real summary.

Keep a copy of `SURVEY_KEY_SECRET` in a password manager. If it is lost or
changed, surveys that are already open cannot sign new tokens. If the server
refuses to start, the Vercel log names the missing secret.

If you already have a live site: a deployment with surveys needs
`SURVEY_KEY_SECRET` and Node 24 **before** you merge.

## 6. Check the live site

- [ ] Sign up with an address that is not your Resend account. The code arrives.
- [ ] Sign in with a password, and with Google and GitHub if you use them.
- [ ] Send yourself an inbox message from a private window.
- [ ] Create a survey with 5 addresses you control and open it.
- [ ] Answer it. In the browser's network tab, the `responses` request has no
      `Cookie` header.
- [ ] Try to answer again. It is refused.
- [ ] Close it with 4 responses. Results stay locked.
- [ ] Repeat with 5 responses. Results open about a minute after closing.
- [ ] Create the AI summary.
- [ ] In Upstash, keys starting with `rl:` appear.
- [ ] In Vercel, the weekly job is listed under Cron Jobs.
- [ ] Look at one request in the Vercel logs. This is the information a server
      operator still has, as described in the README's honest limits.
