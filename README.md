# Scorpion CV Builder

Clients create a Harvard-style CV, get a free review, and write cover letters and other job letters.
Everything is free to create. They pay one bundle price by EcoCash or OneMoney (Paynow) to download
clean Word and PDF files for a set number of days. No client accounts: work is saved in the client's browser.

## How it works

- `index.html`, `js/client.js`: the site clients use (watermarked preview until paid).
- `js/doc.js`: the CV layouts (Classic, Modern, Executive, Compact, Graduate), shared by the preview and the downloads.
- `api/ai.js`: writes, changes and reviews CVs and letters with Claude (your API key, on the server).
- `api/pay.js`: sends an EcoCash/OneMoney PIN prompt through Paynow.
- `api/status.js`: checks the payment with Paynow and, once paid, issues a signed unlock pass
  tied to the name on the CV, valid for `UNLOCK_DAYS`.
- `api/export.js`: makes the Word/PDF files, only for a valid pass and the same name.

## Consultant review

The site tells clients a professional consultant will review their CV. Paid clients get a button that
messages you on `SUPPORT_WHATSAPP` (or `SUPPORT_EMAIL`) with their name and payment reference; they
attach the file and you reply with comments. Set one of the two, or the button is hidden.

## Deploy (about 15 minutes)

1. Put this folder on GitHub: create a new private repository and upload all files
   (keep the folder structure). Or, with Node installed, run `npx vercel --prod` inside the folder.
2. In Vercel: Add New → Project → import the repository. Framework preset: "Other". Deploy.
3. Project → Settings → Environment Variables: add the variables below, then Deployments → Redeploy.

| Variable | What to put |
|---|---|
| `ANTHROPIC_API_KEY` | Your Claude API key from console.anthropic.com (add credit there) |
| `PAYNOW_INTEGRATION_ID` | From Paynow: Settings → 3rd Party Integrations (choose your USD integration) |
| `PAYNOW_INTEGRATION_KEY` | Same place as the ID |
| `PAYNOW_AUTH_EMAIL` | The email address of your Paynow merchant account |
| `PAYNOW_TEST_MODE` | `true` while testing, `false` when the integration is live |
| `SIGNING_SECRET` | Any long random text (e.g. 40 random letters and numbers). Keep it secret; changing it ends all current unlocks |
| `BUNDLE_PRICE` | e.g. `5` |
| `CURRENCY` | `USD` (must match your Paynow integration's currency) |
| `UNLOCK_DAYS` | e.g. `7` |
| `BRAND_NAME` | e.g. `Scorpion CV Builder` |
| `SUPPORT_WHATSAPP` | e.g. `+263 77 000 0000` (shown to clients for payment help) |
| `SUPPORT_EMAIL` | optional |
| `CLAUDE_MODEL` | optional, default `claude-sonnet-5-5` |

## Testing payments

While the Paynow integration is in test mode, payments only work with Paynow's test numbers
(see developers.paynow.co.zw → Test Mode), and the auth email must be your merchant email.
When it works, ask Paynow to set the integration live and set `PAYNOW_TEST_MODE=false`.

Payments are logged in Vercel → Logs as `PAID <reference> <paynow reference> <amount>`,
and appear in your Paynow dashboard.

## Things to know

- Vercel's free Hobby plan is for non-commercial use. A paid site needs the Pro plan.
- AI writing is free for clients and paid by your API key (usually a few US cents per CV).
  There is a basic limit of 25 AI requests per hour per visitor. For more protection, add a
  Vercel Firewall rate-limit rule on `/api/ai`.
- The preview is watermarked and can't be selected, but a determined person could still copy the
  text from the page. The paid value is the clean, formatted Word and PDF files.
- One bundle covers one person: downloads must use the name on the CV at the time of payment.
