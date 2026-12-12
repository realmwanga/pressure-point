# Pressure Point Procurement

Website and operations platform for a laser-cutting brokerage in Southern Ontario. Customers upload DXFs and get one firm quote. Jobs are sourced blind from vetted partner shops, priced with a margin, and tracked from cut to delivery.

**Stack:** Next.js 16 (App Router, TypeScript), hand-built CSS, Drizzle ORM on Postgres, Vercel Blob (private files), Resend (email). Hosted on Vercel.

## Run it locally

```bash
npm install
npm run dev          # http://localhost:3000
```

With no environment variables at all, everything still works:

- the database is embedded Postgres (PGlite) saved in `./.data/pglite`
- uploads are saved in `./.data/uploads`
- emails aren't sent. They appear in **Ops → Outbox**
- `/ops` sign-in takes any email with the password `dev`

Delete `./.data` to start fresh.

## Shop onboarding

| Step | Who | Where |
| --- | --- | --- |
| Sign up from a phone: shop, mobile, laser, max thickness per material, extras, capacity, payout, the partner deal | Shop | `/join` |
| Review, call, approve (sends the welcome email; "Text welcome" opens your phone with the message filled in) | CRM | `/ops/shops` |
| Shop's own page: jobs to price, jobs in the shop, "Busy, pause jobs" switch, change details | Shop | `/shop/<token>` |
| Each new job ranks approved shops by material, thickness, bed size and availability. One click sends it to the best fit | CRM | job page |
| Shop sends one total price and working days from the phone. We split it across parts for the quote | Shop | `/s/<token>` |

Ask FIND (CRM → FIND) answers questions about jobs, shops and quotes from the database and drafts texts and emails. It is read-only and needs `ANTHROPIC_API_KEY`.

## The flow

| Step | Who | Where |
| --- | --- | --- |
| 1. Upload DXFs, choose material, thickness and quantities | Customer | `/rfq`. DXFs are read in the browser: size, cut length and pierces show instantly |
| 2. RFQ lands as job `PP-1001` and the customer gets a tracking link | System | `/ops`, `/t/<token>` |
| 3. Ask one or more approved shops to quote | Ops | job page → *Shop quotes* |
| 4. Shop opens a private job page with neutral file names and **no customer details**, and enters unit prices and lead time | Shop | `/s/<token>` |
| 5. Pick the shop price to work from. Markup, minimum margin, minimum order and HST are applied live, with any line overridable | Ops | job page → *Customer quote* |
| 6. Customer reviews the quote and accepts with name + PO, or declines with a reason | Customer | `/q/<token>` |
| 7. The basis shop is awarded automatically and emailed a PO | System | |
| 8. Shop marks *in production* and then *ready* (or ops does) | Shop / Ops | `/s/<token>`, job page |
| 9. Ops marks shipped (carrier, tracking, ETA) and delivered. The customer is emailed at every step | Ops | job page |

The tokens in links are 30 random characters, and each page only shows what that audience should see.

## Where things live

| | |
| --- | --- |
| `src/app/(site)` | Marketing site: home, `/laser-cutting`, `/how-it-works`, `/shops`, `/about`, `/privacy`, `/rfq` |
| `src/app/ops` | Ops console: pipeline, job page, shops, pricing, outbox, login |
| `src/app/(portal)` | Customer tracking `/t`, customer quote `/q`, shop job page `/s` |
| `src/lib/jobs.ts` | All workflow logic (create job, request quotes, price, send, accept, award, status changes, emails) |
| `src/lib/pricing.ts` | Pricing engine (integer cents). Defaults are editable in **Ops → Pricing** |
| `src/lib/dxf.ts` | DXF analyser (lines, arcs, bulged polylines, splines, ellipses, blocks; units from `$INSUNITS`) |
| `src/lib/terms.ts` | Short terms printed on quotes and shop pages. Placeholder until the terms are final |
| `src/lib/site.ts` | Business details (email, phone, turnaround, service area) |
| `src/lib/capabilities.ts` | Services. Only laser cutting is `active`; the others are written and ready to switch on |
| `src/db/schema.ts`, `drizzle/` | Database schema and migrations |

Change the schema, then run `npm run db:generate` to write a new migration. Migrations apply automatically on start.

## Deploy (Vercel)

1. Push to GitHub and import the repository in Vercel.
2. **Database:** create a Neon Postgres database (or Vercel Postgres) and set `DATABASE_URL` to the pooled connection string.
3. **Files:** Vercel → Storage → create a **private** Blob store and connect it (this sets `BLOB_READ_WRITE_TOKEN`).
4. **Email:** verify the domain in Resend, then set `RESEND_API_KEY`, `MAIL_FROM` and `TEAM_EMAILS`.
5. **Ops access:** set `OPS_USERS` (comma-separated emails), `OPS_PASSWORD`, `SESSION_SECRET` and `FILE_LINK_SECRET`. Generate secrets with `openssl rand -base64 32`.
6. Set `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_CONTACT_EMAIL` once the domain is chosen.

`.env.example` lists every variable.

## Checks

```bash
npm run lint    # type check
npm run build
```
