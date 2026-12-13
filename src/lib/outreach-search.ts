import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Target } from "./outreach";

/**
 * One research run: Claude searches the web for businesses in one segment and one area and returns
 * each one with the email address it publishes on its own website. Our server then checks every
 * address on the page itself (see checkPublished), so nothing here is trusted on its own.
 */

const Business = z.object({
  company: z.string().min(1),
  website: z.string(),
  city: z.string(),
  email: z.string(),
  sourceUrl: z.string(),
  contactName: z.string(),
  contactRole: z.string(),
  phone: z.string(),
  why: z.string(),
  hook: z.string(),
});
const Saved = z.object({ businesses: z.array(Business) });
export type FoundBusiness = z.infer<typeof Business>;

const SAVE_TOOL: Anthropic.Beta.BetaTool = {
  name: "save_businesses",
  description: "Save the businesses you found. Call it exactly once, at the end, with every business that meets the rules (an empty list is fine).",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["businesses"],
    properties: {
      businesses: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["company", "website", "city", "email", "sourceUrl", "contactName", "contactRole", "phone", "why", "hook"],
          properties: {
            company: { type: "string", description: "Business name as it appears on its site" },
            website: { type: "string", description: "Home page URL" },
            city: { type: "string" },
            email: { type: "string", description: "The address exactly as published on the business's own site" },
            sourceUrl: { type: "string", description: "Full URL of the page on the business's own site where that address is shown" },
            contactName: { type: "string", description: "Person the address belongs to if the page says so, else empty" },
            contactRole: { type: "string", description: "That person's role if shown (owner, purchasing, sales), else empty" },
            phone: { type: "string", description: "Main business phone number as shown on their own site, else empty" },
            why: { type: "string", description: "One line: what on their site shows they fit (equipment, products, services)" },
            hook: { type: "string", description: "The opening line of our email, see the rules" },
          },
        },
      },
    },
  },
};

function prompt(t: Target, want: number, exclude: string[]) {
  const shop = t.kind === "shop";
  return `Find up to ${want} real, currently operating businesses in or near ${t.area.city}, ${t.area.province === "ON" ? "Ontario" : "Manitoba"}, Canada that are ${t.brief}.

Why: ${shop
    ? "Pressure Point Procurement (a Canadian laser-cutting broker) wants to invite them to take paid laser-cutting jobs as a partner shop."
    : "Pressure Point Procurement (a Canadian laser-cutting broker) wants to offer them laser-cut metal parts, made by partner shops, with one firm quote."}

Rules, all of them:
1. Use web search, then open each business's OWN website (web fetch) and find the email address the business itself publishes there (contact page, footer, about page). Copy it exactly. Never guess or build an address (no "probably info@"), never take one from a directory, Facebook or a listing site.
2. sourceUrl must be the page on their own site where that address is visible. If you can't see an address on their site, leave the business out.
3. Leave the business out if the page says it does not want unsolicited, sales or marketing email.
4. Prefer a general business address (info@, sales@, quotes@, office@) or the owner's or purchasing person's address when the site lists it for business contact. Do not pick HR, careers, accounting/AP or support-only addresses.
5. ${shop
    ? "It must clearly cut with its own laser (says laser cutting, fibre laser, CNC laser, names a laser machine). Skip brokers and online instant-quote services (e.g. SendCutSend, Xometry, OSH Cut), steel service centres owned by large national chains, and companies with more than about 300 staff."
    : "It must plausibly buy flat laser-cut metal parts and is unlikely to own a laser (if its site advertises in-house laser cutting, leave it out). Skip national chains, distributors that only resell, and companies with more than about 500 staff."}
6. Also copy the main business phone number shown on their site (we may call them), or leave it empty.
7. Skip anything on this list of domains we already know: ${exclude.length ? exclude.join(", ") : "(none yet)"}.
8. why: one plain line with the fact from their site that makes them a fit.
9. hook: the first line of our email to them. One sentence, at most 22 words, plain Canadian English, about something specific and true on their site (a product line, a machine, a kind of work, their town). No flattery ("impressive", "love your"), no questions, no exclamation marks, no claims you can't see on the site. Example: "I saw that you build custom steel trailers and decks in Steinbach."

Quality matters more than count: ${want} good ones beats ${want * 2} weak ones. Search efficiently. When done, call save_businesses once.`;
}

export async function searchBusinesses(t: Target, want: number, exclude: string[]) {
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt(t, want, exclude) }];
  let inTok = 0, outTok = 0, searches = 0;

  for (let round = 0; round < 8; round++) {
    const res = await client.beta.messages
      .stream({
        model: "claude-opus-5-5",
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: "You research small and mid-size Canadian manufacturers for a B2B outreach list. Accuracy and legal care come first: only addresses the business publishes itself, only businesses that fit.",
        tools: [
          { type: "web_search_20260318", name: "web_search", max_uses: 12, user_location: { type: "approximate", country: "CA", region: t.area.province === "ON" ? "Ontario" : "Manitoba", city: t.area.city.split(/ and |-/)[0] } },
          { type: "web_fetch_20260318", name: "web_fetch", max_uses: 24, max_content_tokens: 12000 },
          SAVE_TOOL,
        ],
        messages,
      })
      .finalMessage();
    inTok += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
    outTok += res.usage.output_tokens;
    searches += res.usage.server_tool_use?.web_search_requests ?? 0;
    const cost = `about US$${((inTok * 4 + outTok * 20) / 1e6 + searches * 0.01).toFixed(2)} (${searches} searches)`;

    const call = res.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === "save_businesses");
    if (call) {
      const parsed = Saved.safeParse(call.input);
      if (!parsed.success) throw new Error("The research came back in the wrong shape.");
      return { businesses: parsed.data.businesses, cost };
    }
    if (res.stop_reason === "refusal") throw new Error("The research request was declined.");
    messages.push({ role: "assistant", content: res.content });
    if (res.stop_reason === "pause_turn") continue; // long search: let it carry on
    messages.push({ role: "user", content: "Now call save_businesses once with every business that meets the rules (an empty list is fine)." });
  }
  throw new Error("The research didn't finish.");
}
