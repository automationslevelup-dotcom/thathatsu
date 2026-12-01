/**
 * PRESCRIPTION PAD — PDF CONFIG (single source of truth, all in mm)
 * =================================================================
 * Coordinates are measured in millimetres from the TOP-LEFT of the physical
 * pad (the way you measure with a ruler). generatePdf.ts converts to pdf-lib's
 * bottom-left points. Tune here only — never hardcode coords elsewhere.
 *
 * Master measurements provided for the real pad:
 *   Page 202 × 290 · Kundali box 13,65 (54×54) · Patient 72,66 (75×46)
 *   Mahadasha 150,68 (50×40) · Remedies 5,140 (192×102) · Footer 0,195 (202×48)
 */

export const MM_TO_PT = 2.83464567;
const mm = (v: number) => v * MM_TO_PT;

/** Physical page — the real pad size. Print at 100% Actual Size (never Fit). */
export const PAGE = {
  widthMm: 202,
  heightMm: 290,
  get widthPt() { return mm(this.widthMm); },
  get heightPt() { return mm(this.heightMm); },
  /** Scan of the pre-printed pad — drawn only in "digital" mode, never printed. */
  backgroundImagePath: "/prescription/pad-template.jpeg",
};

/** Printer nudge applied to every field in "print" mode only (mm). */
export const CALIBRATION = { offsetXMm: 0, offsetYMm: 0 };

export type Box = { xMm: number; yMm: number; widthMm: number; heightMm: number };

/* ---- Patient details (typed into the centre area: 72,66 · 75×46) ---- */
export const PATIENT_BLOCK = { xMm: 73, yMm: 71, lineHeightMm: 6, fontSize: 9 };
/** PRINT MODE ONLY: nudge the whole patient block so it sits inside its printed
 *  area and stops overlapping the pad's gemstone pictures. Digital is unaffected.
 *  −ve X = left, −ve Y = up. Give me exact mm after a test print to fine-tune. */
export const PRINT_PATIENT_SHIFT_XMM = -3;
export const PRINT_PATIENT_SHIFT_YMM = -2;

/* ---- Lagna Kundali box (13,65 · 54×54). The pad ALREADY has the printed grid —
       we do NOT draw a grid, only place planets at the house centres below. ---- */
export const KUNDALI_BOX: Box = { xMm: 13, yMm: 65, widthMm: 54, heightMm: 54 };
export const KUNDALI_PLANET = { fontSize: 8.5, lineMm: 3.2 };
/** PRINT MODE ONLY: enlarge the kundali planet labels ~25% (bolder on the pre-printed
 *  pad) without moving them. Digital PDF keeps KUNDALI_PLANET.fontSize unchanged. */
export const PRINT_KUNDALI_PLANET_SCALE = 1.2;
/** PRINT MODE ONLY: shift every kundali planet label left (−ve) / right (+ve).
 *  Positions otherwise unchanged. Digital PDF unaffected. */
export const PRINT_KUNDALI_SHIFT_XMM = -5;
/** Small house-number (1–12) printed in each house of the pad's Kundali box.
 *  Drawn near the top of each house so it never sits on the planet labels. */
export const KUNDALI_HOUSE_NUMBER = { fontSize: 5.5, dyMm: -6.2, color: { r: 0.5, g: 0.5, b: 0.5 } };
/** House centres as fractions of the box (North-Indian layout, house1 = top diamond). */
export const HOUSE_CENTERS: Record<number, [number, number]> = {
  1: [0.5, 0.24], 2: [0.25, 0.11], 3: [0.11, 0.25], 4: [0.25, 0.5], 5: [0.11, 0.75],
  6: [0.25, 0.89], 7: [0.5, 0.76], 8: [0.75, 0.89], 9: [0.89, 0.75], 10: [0.75, 0.5],
  11: [0.89, 0.25], 12: [0.75, 0.11],
};

/* ---- Mahadasha / Antardasha / etc — values after the printed labels.
       Same left edge (xMm) + equal 9mm vertical spacing. ---- */
const DASHA_X = 168;
const DASHA_FS = 8.5;              // max size — auto-shrinks to stay inside the block
export const DASHA_MAX_WIDTH_MM = 32; // 168 → ~200 (page edge), value must fit here
/** PRINT MODE ONLY: nudge the whole Mahadasha/Antardasha column left to line up
 *  with the pad's printed labels. Digital PDF is unaffected. */
export const PRINT_DASHA_SHIFT_XMM = -15;
/** PRINT MODE ONLY: nudge the whole dasha column down (+ve) / up (−ve). */
export const PRINT_DASHA_SHIFT_YMM = 4;
/** PRINT MODE ONLY: today's date shown top-right, just above the Mahadasha column
 *  (x follows the dasha column). This is the ONLY date printed. */
export const PRINT_TODAY_DATE = { yMm: 60, fontSize: 8.5 };
/** PRINT MODE ONLY: Mahadasha is split around its printed label — planet name this
 *  many mm ABOVE the label, "till <date>" the same distance BELOW it. */
export const PRINT_MAHA_SPLIT_MM = 4;

/** Astrologer's permanent digital signature (transparent PNG). Auto-rendered on
 *  EVERY generated PDF (Print / Save / Share / WhatsApp) just above the pad's
 *  "संपर्क समय" footer, bottom-right. Replace the file at this path (same name)
 *  and all future PDFs pick it up automatically — no upload/selection needed.
 *  Height scales proportionally to the PNG; transparency is preserved. */
export const SIGNATURE = {
  path: "/signatures/tathastu-signature-not-configured.png",
  xMm: 150,   // top-left X (mm). −left / +right to fine-tune
  yMm: 170,   // top-left Y (mm). sits just above the संपर्क समय footer (~195mm)
  widthMm: 32, // width; height (~24mm) follows the image's 1.32 aspect ratio
};
/** PDF/Print: cap the printed Anushthan table to the first N selected rows. */
export const ANUSHTHAN_PRINT_LIMIT = 3;
export const DASHA_FIELDS = {
  mahadasha: { xMm: DASHA_X, yMm: 67, fontSize: DASHA_FS },
  antardasha: { xMm: DASHA_X, yMm: 76, fontSize: DASHA_FS },
  pratyantar: { xMm: DASHA_X, yMm: 85, fontSize: DASHA_FS },
  dosha: { xMm: DASHA_X, yMm: 94, fontSize: DASHA_FS },
  yog: { xMm: DASHA_X, yMm: 103, fontSize: DASHA_FS },
};

/* ---- Remedies (5,140 · 192×102) — one block per planet, NOT a table.
       Heading (planet name, coloured) sits on its own line; remedies +
       notes flow indented below it. Cursor is fully dynamic — nothing
       here is a fixed per-planet Y, only the starting point of the
       first block and the safe boundaries used for page-break checks. ---- */
export const REMEDY_BLOCK = {
  startXMm: 6,
  startYMm: 142,
  widthMm: 190,
  indentMm: 6,
  headingFontSize: 12.5,
  bodyFontSize: 10.5,
  lineHeightMm: 5.2,
  headingLineHeightMm: 7,
  blockGapMm: 5, // 4–6mm vertical gap between planet sections
  /** page 1's remedies area is boxed on the pre-printed pad (140→242mm) — stay inside it. */
  bottomLimitMm: 238,
  /** overflow pages are plain (no pre-printed template), so they use almost the full sheet. */
  continuationTopMm: 20,
  continuationBottomMm: 270,
};

/* ---- Gemstones — just above the footer, each with a small colour gem marker ---- */
export const GEMSTONE_BLOCK = { startXMm: 6, startYMm: 176, rowHeightMm: 7.5, fontSize: 10, iconMm: 4 };

/* ---- Anushthan (अनुष्ठान) — bordered 3-column table (name / purpose / dakshina).
       Flows in the remedies area, in the admin-chosen section order. ---- */
export const ANUSHTHAN_TABLE = {
  headingFontSize: 12.5,
  headerFontSize: 9.5,
  cellFontSize: 9.5,
  headerHeightMm: 6.5,
  rowHeightMm: 6.5,          // equal to the header height → uniform rows
  col1FracW: 1 / 3,          // equal column widths (⅓ each)
  col2FracW: 1 / 3,          // col3 gets the remaining ⅓
  cellPadMm: 1.8,
  /** 5–8 mm clear space after the table before the next section (e.g. gemstones). */
  afterGapMm: 7,
  borderColor: { r: 0.55, g: 0.4, b: 0.1 },
  headerFillColor: { r: 1, g: 0.93, b: 0.72 }, // light yellow header
};

/* ---- Heading colour used for drawn section titles (e.g. Anushthan). ---- */
export const SECTION_HEADING_COLOR = { r: 0.63, g: 0.08, b: 0.08 };

/* ---- Free-text notes (bottom of the remedies area, above the footer) ---- */
export const NOTES_FIELD = { xMm: 6, yMm: 190, widthMm: 190, fontSize: 7.5, lineHeightMm: 3.6 };

/* ---- Gemstone term → Hindi (astrologer's saved data is usually English) ---- */
export const STONE_HI: Record<string, string> = {
  "Ruby (Manik)": "माणिक", "Pearl (Moti)": "मोती", "Red Coral (Moonga)": "मूंगा",
  "Emerald (Panna)": "पन्ना", "Yellow Sapphire (Pukhraj)": "पुखराज", "Diamond (Heera)": "हीरा",
  "Blue Sapphire (Neelam)": "नीलम", "Hessonite (Gomed)": "गोमेद", "Cat's Eye (Lehsunia)": "लहसुनिया",
};
export const METAL_HI: Record<string, string> = {
  "Gold": "सोना", "Silver": "चांदी", "Copper": "तांबा",
  "Gold / Copper": "सोना/तांबा", "Copper / Gold": "तांबा/सोना", "Silver / Platinum": "चांदी/प्लैटिनम",
};
export const FINGER_HI: Record<string, string> = {
  "Ring Finger": "अनामिका", "Little Finger": "कनिष्ठा", "Index Finger": "तर्जनी", "Middle Finger": "मध्यमा",
};
export const DAY_HI: Record<string, string> = {
  "Sunday": "रविवार", "Monday": "सोमवार", "Tuesday": "मंगलवार", "Wednesday": "बुधवार",
  "Thursday": "गुरुवार", "Friday": "शुक्रवार", "Saturday": "शनिवार",
};

/* ---- Traditional planet colours (RGB 0-1). Keyed by BOTH English & Hindi. ---- */
const C = {
  sun: { r: 0.89, g: 0.4, b: 0.1 },
  moon: { r: 0.36, g: 0.42, b: 0.55 },
  mars: { r: 0.8, g: 0.13, b: 0.13 },
  mercury: { r: 0.1, g: 0.56, b: 0.24 },
  jupiter: { r: 0.72, g: 0.52, b: 0.04 },
  venus: { r: 0.75, g: 0.15, b: 0.64 },
  saturn: { r: 0.1, g: 0.14, b: 0.32 },
  rahu: { r: 0.33, g: 0.33, b: 0.33 },
  ketu: { r: 0.48, g: 0.29, b: 0.12 },
};
export const PLANET_COLORS: Record<string, { r: number; g: number; b: number }> = {
  Sun: C.sun, "सूर्य": C.sun,
  Moon: C.moon, "चंद्र": C.moon, "चन्द्र": C.moon,
  Mars: C.mars, "मंगल": C.mars,
  Mercury: C.mercury, "बुध": C.mercury,
  Jupiter: C.jupiter, "गुरु": C.jupiter,
  Venus: C.venus, "शुक्र": C.venus,
  Saturn: C.saturn, "शनि": C.saturn,
  Rahu: C.rahu, "राहु": C.rahu,
  Ketu: C.ketu, "केतु": C.ketu,
};
export const DEFAULT_TEXT_COLOR = { r: 0.13, g: 0.13, b: 0.13 };

export type PdfMode = "digital" | "print";
