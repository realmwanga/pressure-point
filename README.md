# JP Fehr: website and RFQ intake

Marketing site plus a working request-for-quote pipeline for JP Fehr, a manufacturing sourcing company in Southern Ontario.

**Stack:** Next.js 16 (App Router, TypeScript), hand-built CSS (no UI kit), hosted on Vercel.
**Services:** Vercel Blob (private file storage), Airtable (RFQ + shop tracker), Resend (email).

## What's in it

| Path | What |
| --- | --- |
| `/` | Home: hero, value, capabilities, process, service area, shop CTA, FAQ |
| `/capabilities`, `/capabilities/[slug]` | 8 process pages, each targeting "<process> Southern Ontario" |
| `/how-it-works` | Routing-sheet process, what to send, ground rules, FAQ |
| `/rfq` | RFQ form: CAD uploads, multiple line items, quantity breaks, material, finish, tolerances, certifications (CWB, ISO, MTRs, FAI, CoC, PPAP), required date, delivery, NDA option, contact |
| `/shops` | Shop partner pitch + onboarding form (processes, equipment, materials, size limits, certifications, capacity, lead time, files) |
| `/about`, `/privacy` | Company story; privacy & file confidentiality (PIPEDA) |
| `/api/rfq`, `/api/shops` | Validate, store (Airtable), notify team + confirm to buyer (Resend) |
| `/api/upload` | Issues tokens so browsers upload straight to the **private** Blob store (up to 100 MB/file, 20 files) |
| `/api/files` | Team-only download of uploaded files via HMAC-signed links (used in emails and Airtable) |

Edit business details (email, phone, quote turnaround, service area) in `src/lib/site.ts`. Capability copy lives in `src/lib/capabilities.ts`, FAQ in `src/lib/faq.ts`.

## How an RFQ flows

1. Buyer drops files on the form. Each file uploads directly from the browser to private Blob storage under `rfq/<draft-id>/`.
2. On submit, the server validates everything (zod), checks every file belongs to that draft and actually exists, and assigns a reference like `RFQ-261204-K7QM`.
3. It writes a row to Airtable **and** emails the team in parallel. If either succeeds the RFQ is safe; only if both fail does the buyer see an error (with the email address as fallback).
4. The buyer gets a confirmation email with their reference. Replying reaches the team.
5. File links in the email and Airtable are signed and not guessable; files are never public. Airtable also gets the files as attachments.

Spam protection: honeypot field, minimum fill time, per-IP rate limit.

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
```

With no env vars set, everything still works: uploads go to `./.data/uploads`, RFQs to `./.data/rfqs.jsonl`, and emails are printed to the console.

## Go live (about 30 minutes)

1. **Domain.** Buy it (e.g. `jpfehr.ca` via a CIRA registrar) and add it to the Vercel project.
2. **Vercel.** Import this repo. Under Storage, create a **Blob store with private access**, connect it, and tick "add read-write token" (`BLOB_READ_WRITE_TOKEN`).
3. **Airtable.** Create an empty base, create a personal access token (scopes: `data.records:read`, `data.records:write`, `schema.bases:read`, `schema.bases:write`, limited to that base), then run:
   ```bash
   AIRTABLE_TOKEN=pat... AIRTABLE_BASE_ID=app... npm run setup:airtable
   ```
   This creates the `RFQs` and `Shops` tables with all fields, status pipelines (New → Reviewing → Out to shops → Quoted → Won/Lost/No bid) and internal columns (assigned shop, shop cost, quote price, PO).
4. **Resend.** Verify the domain (DNS records), create an API key.
5. **Env vars.** Copy `.env.example` into Vercel's environment settings and fill it in. Generate `FILE_LINK_SECRET` with `openssl rand -base64 32`.
6. **Search.** Add the site to Google Search Console and submit `/sitemap.xml`. Create a Google Business Profile (service-area business, no public address needed) pointing at the site.

## Before launch, confirm

- Quote turnaround target (currently "2 business days") in `src/lib/site.ts`.
- FAQ policy statements: no minimum order, willingness to sign NDAs, deliveries.
- Shop-side terms on `/shops`: shops quote JP Fehr at their own price, can turn work down, don't contact end clients.
- Contact email and phone.
