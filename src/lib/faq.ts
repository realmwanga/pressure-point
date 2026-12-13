import { site } from "./site";

export const faqs: { q: string; a: string[] }[] = [
  {
    q: "Who actually cuts my parts?",
    a: [
      `Independent laser cutting shops in ${site.shopRegion} that we've vetted for the work. Pressure Point is your supplier of record: you accept one quote, issue one PO to us, and we place and manage the work with the shop and invoice you directly.`,
      "We don't publish our shop network. That keeps things simple for you and fair for the shops.",
    ],
  },
  {
    q: "How quickly will I get a quote?",
    a: [`We promise a firm quote in ${site.quoteTurnaround} for a complete request: a clean DXF, quantity, material and thickness. You'll get a link to review and accept the quote online.`],
  },
  {
    q: "I don't have a drawing. Can you help?",
    a: [
      "Yes. Pick \"No file yet\" on the quote form, describe the part and add a sketch or photo if you have one. Our in-house SolidWorks designer reviews it and we email you a price for the drawing.",
      "You pay us, the designer draws it, and you check and approve the drawing before anything is cut. You can message the designer along the way. Once you approve it, we quote the cutting. Already have a drawing after all? Upload it from your request page at any time.",
    ],
  },
  {
    q: "What file should I send?",
    a: [
      "A DXF of each flat part, drawn 1:1, ideally one part per file with no title block or dimensions on the cut layer. When you upload a DXF we read it straight away and show you the part size, cut length and number of pierces, so wrong units or stray geometry get caught before you submit.",
      "DWG, STEP and SolidWorks files are fine too. We'll produce the flat pattern if needed.",
    ],
  },
  {
    q: "Is there a minimum order?",
    a: ["No fixed minimum. One-offs and prototypes are welcome. Very small orders carry a minimum charge, which will always be shown clearly on the quote."],
  },
  {
    q: "Can I follow my order?",
    a: ["Yes. Every request gets a private tracking page showing where it is: quoted, ordered, being cut, ready, shipped and delivered, with tracking details once it ships. We email you at each step too."],
  },
  {
    q: "Will you sign an NDA?",
    a: ["Yes. Tick the NDA box on the quote form and we'll sign yours or send our mutual NDA before going further. Your files are stored privately and only go to the shops quoting your job."],
  },
  {
    q: "Do you do bending, welding or powder coating?",
    a: ["We're focused on laser cutting right now. If your parts also need forming, tapping or coating, mention it on the request and we'll tell you honestly whether we can include it."],
  },
];
