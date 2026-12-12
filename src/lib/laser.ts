/** Content for laser cutting. Ranges are typical requests we quote, not shop limits. */
export const materialsTable = [
  { m: "Mild steel", g: "A36, 44W, HRPO, CRS", t: "24 ga to 1″", n: "Most brackets, plates, gussets and base frames." },
  { m: "Stainless", g: "304, 316", t: "24 ga to 1/2″", n: "Food, pharma and outdoor parts." },
  { m: "Aluminum", g: "5052, 6061, 3003", t: "24 ga to 1/2″", n: "Light enclosures, panels and covers." },
  { m: "Galvanized", g: "G90, galvanneal", t: "24 ga to 10 ga", n: "Ductwork, guards and agricultural parts." },
];

export const typicalWork = [
  "Brackets, gussets, tabs and mounting plates",
  "Flat blanks for forming at your shop",
  "Base plates, flanges and spacers",
  "Guards, panels, covers and signage",
  "Nested kits of parts for assembly lines",
  "Replacement and prototype parts",
];

export const dxfChecklist = [
  ["1:1 scale, real units", "Draw at full size in mm or inches, and set the units in the file. Our upload check flags files with no units."],
  ["Closed outlines", "Every cut contour should be a closed loop. Gaps and overlaps show up as extra pierces in the readout."],
  ["Cut geometry only", "Remove title blocks, dimensions, notes and bend lines from the cut layer, or put them on a layer named NOCUT."],
  ["One part per file", "Name the file with the part number. It keeps quantities clear and makes repeat orders easy."],
  ["Text to cut? Explode it", "Etched or cut lettering needs to be converted to outlines first."],
];
