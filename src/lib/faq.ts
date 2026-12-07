import { site } from "./site";

export const faqs: { q: string; a: string[] }[] = [
  {
    q: "Who actually makes my parts?",
    a: [
      "Independent, established shops in Southern Ontario that we have vetted for the work. JP Fehr is your supplier of record: you issue one purchase order to us, we place and manage the work with the shop, and we invoice you directly.",
      "We don't publish our shop network. That keeps the relationship simple for you and fair for the shops.",
    ],
  },
  {
    q: "How quickly will I get a quote?",
    a: [
      `Our target is ${site.quoteTurnaround} for a complete RFQ: model, drawing, quantity, material and finish. Large assemblies and design-build projects take longer, and we'll tell you up front when that's the case.`,
    ],
  },
  {
    q: "Is there a minimum order?",
    a: [
      "No fixed minimum. One-off prototypes and replacement parts are welcome. If a job is too small to make sense on its own, we'll say so instead of sending a quote you won't accept.",
    ],
  },
  {
    q: "What files should I send?",
    a: [
      "A 3D model (STEP, IGES or SolidWorks) and a PDF drawing with tolerances is ideal. For laser-cut parts a DXF flat pattern is enough. Sketches and photos are fine for repair parts and design-build work. You can upload up to 20 files on the RFQ form.",
    ],
  },
  {
    q: "Will you sign an NDA?",
    a: [
      "Yes. Tick the NDA option on the RFQ and we'll sign yours or send our mutual NDA before you share drawings. Your files are stored privately and go only to the shops quoting your job.",
    ],
  },
  {
    q: "Can you handle CWB, ISO or other certification requirements?",
    a: [
      "Tell us what your job requires on the RFQ. Certified work is only routed to shops that hold the certification, and you can request supporting paperwork such as material certs or inspection reports.",
    ],
  },
  {
    q: "Where do you deliver?",
    a: [
      "Parts are made in Southern Ontario. Tell us the delivery location on your RFQ and we'll include shipping or arrange pickup.",
    ],
  },
];
