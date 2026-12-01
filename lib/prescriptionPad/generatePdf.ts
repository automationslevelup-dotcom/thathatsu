"use client";

// pdf-lib / @pdf-lib/fontkit ship transpiled async code that references the
// global `regeneratorRuntime`; importing this polyfill defines it.
import "regenerator-runtime/runtime";

/**
 * Prescription Pad PDF generator (millimetre-accurate, A4).
 *
 * Every PDF (Save / Print / Share / WhatsApp) is a COMPLETE page: the Tathastu
 * letterhead is drawn as the background of every page, and the patient box, the
 * full Kundali square (grid + houses + planets), the dasha panel, remedies,
 * anushthan, gemstones and notes are all drawn on top. Nothing depends on a
 * pre-printed pad any more, so Print and Save give the identical result.
 *
 * All coordinates come from ./config.ts (mm). Nothing is hardcoded here.
 */

import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  PAGE,
  CALIBRATION,
  PATIENT_BOX,
  PATIENT_BLOCK,
  BOX_STYLE,
  KUNDALI_TITLE,
  KUNDALI_BOX,
  KUNDALI_GRID,
  KUNDALI_PLANET,
  KUNDALI_HOUSE_NUMBER,
  HOUSE_CENTERS,
  DASHA_PANEL,
  DASHA_ORDER,
  SIGNATURE,
  ANUSHTHAN_PRINT_LIMIT,
  REMEDY_BLOCK,
  GEMSTONE_BLOCK,
  ANUSHTHAN_TABLE,
  SECTION_HEADING_COLOR,
  NOTES_FIELD,
  PLANET_COLORS,
  DEFAULT_TEXT_COLOR,
  STONE_HI,
  METAL_HI,
  FINGER_HI,
  DAY_HI,
  MM_TO_PT,
  type PdfMode,
} from "./config";

const mm = (v: number) => v * MM_TO_PT;

export type PdfPlanet = { name: string; abbr: string; house: number; degree: number; retro?: boolean };
export type PdfRemedyRow = { planet: string; remedyLines: string[]; notes: string };
export type PdfGemRow = { planet: string; stone: string; weight: string; metal: string; finger: string; day: string; rudraksha?: string; price?: string };
export type PdfSection = { id: string; title: string; enabled: boolean; col1?: string; col2?: string; col3?: string };
export type PdfAnushthanRow = { title: string; purpose: string; dakshina: string };

export interface SelectedGemstonePayload {
  gemstoneId: string;
  gemstoneName: string;
  selectedWeight: string;
  selectedPrice: number;
  quality?: string;
}

export interface PrescriptionPdfData {
  patientName: string;
  mobile: string;
  gender: string;
  dob: string; // DD/MM/YYYY
  tob: string;
  place: string;
  date: string; // DD/MM/YYYY
  astrologer: string;
  mahadasha: string;
  antardasha: string;
  pratyantar: string;
  dosha: string;
  yog: string;
  /** Planets to place inside the pad's pre-printed Kundali box (no grid is drawn). */
  planets: PdfPlanet[];
  /** Ascendant (Lagna) rashi index (0=Mesha..11=Meena), from the SAME computeKundli()
   *  result shown on screen. House-1 always shows this rashi's own number, and the
   *  rest follow in order — matching the on-screen chart exactly (never recalculated
   *  separately here). Falls back to 0 (Mesha) only for legacy callers that omit it. */
  ascRashi?: number;
  remedyRows: PdfRemedyRow[];
  gemRows: PdfGemRow[];
  /** Admin-defined gemstone selected via RemedyPicker */
  selectedGemstone?: SelectedGemstonePayload;
  /** Admin-defined section order + on/off (both digital & print). Falls back to
   *  anushthan → remedies → gemstones when not provided. */
  sections?: PdfSection[];
  anushthanRows?: PdfAnushthanRow[];
  /** Editable patient-block labels keyed by their padLabels key (falls back to
   *  the built-in Hindi default when absent). */
  labels?: Record<string, string>;
  notes: string;
}

/** top-left mm -> pdf-lib bottom-left pt, applying print-mode calibration. */
function pt(xMm: number, yMm: number, mode: PdfMode) {
  const ox = mode === "print" ? CALIBRATION.offsetXMm : 0;
  const oy = mode === "print" ? CALIBRATION.offsetYMm : 0;
  return { x: mm(xMm + ox), y: mm(PAGE.heightMm - (yMm + oy)) };
}

function drawText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  xMm: number,
  yMm: number,
  mode: PdfMode,
  opts: { size?: number; color?: { r: number; g: number; b: number } } = {}
) {
  if (!text) return;
  const { x, y } = pt(xMm, yMm, mode);
  const size = opts.size ?? 9;
  const color = rgb((opts.color ?? DEFAULT_TEXT_COLOR).r, (opts.color ?? DEFAULT_TEXT_COLOR).g, (opts.color ?? DEFAULT_TEXT_COLOR).b);
  // synthetic bold — draw a few times with tiny offsets for a heavier, attractive stroke
  page.drawText(text, { x, y, size, font, color });
  page.drawText(text, { x: x + 0.4, y, size, font, color });
  page.drawText(text, { x, y: y + 0.4, size, font, color });
}

/** Draw text shrinking the font (down to minSize) so it never spills past maxWidthMm. */
function drawTextFit(
  page: PDFPage, font: PDFFont, text: string, xMm: number, yMm: number, maxWidthMm: number,
  mode: PdfMode, maxSize: number, minSize: number, color?: { r: number; g: number; b: number }
) {
  if (!text) return;
  let size = maxSize;
  while (size > minSize && font.widthOfTextAtSize(text, size) / MM_TO_PT > maxWidthMm) size -= 0.25;
  drawText(page, font, text, xMm, yMm, mode, { size, color });
}

function wrapText(font: PDFFont, text: string, maxWidthMm: number, size: number): string[] {
  const maxWidthPt = mm(maxWidthMm);
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(trial, size) > maxWidthPt && line) {
      lines.push(line);
      line = w;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

type Rgb = { r: number; g: number; b: number };

/** Rectangle by top-left mm. */
function rectMm(page: PDFPage, xMm: number, yTopMm: number, wMm: number, hMm: number, mode: PdfMode, fill?: Rgb, border?: Rgb, borderWidth = 0.6) {
  const p = pt(xMm, yTopMm + hMm, mode);
  page.drawRectangle({
    x: p.x, y: p.y, width: mm(wMm), height: mm(hMm),
    color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
    borderColor: border ? rgb(border.r, border.g, border.b) : undefined,
    borderWidth: border ? borderWidth : 0,
  });
}

function lineMm(page: PDFPage, x1: number, y1: number, x2: number, y2: number, mode: PdfMode, color: Rgb, thickness: number) {
  page.drawLine({ start: pt(x1, y1, mode), end: pt(x2, y2, mode), thickness, color: rgb(color.r, color.g, color.b) });
}

/** Wrap into at most `maxLines`, shrinking the font from maxSize→minSize first; last line gets "…" if still too long. */
function fitLines(font: PDFFont, text: string, widthMm: number, maxSize: number, minSize: number, maxLines: number) {
  let size = maxSize;
  let lines = wrapText(font, text, widthMm, size);
  while (lines.length > maxLines && size > minSize) {
    size -= 0.5;
    lines = wrapText(font, text, widthMm, size);
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S{0,2}$/, "") + "…";
  }
  return { size, lines };
}

/* ---- asset cache: the 650 KB font, the letterhead JPEG and the signature are downloaded
   ONCE per page load (and can be warmed on mount via preloadPdfAssets), so every later
   Save / Print / Share only does the drawing — no network wait. ---- */
const assetCache = new Map<string, Promise<Uint8Array | null>>();
function loadAsset(url: string, noStore = false): Promise<Uint8Array | null> {
  let p = assetCache.get(url);
  if (!p) {
    p = fetch(url, noStore ? { cache: "no-store" } : undefined)
      .then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null))
      .catch(() => null);
    assetCache.set(url, p);
    // never cache a failure — retry next time
    p.then((v) => { if (!v) assetCache.delete(url); });
  }
  return p;
}
/** Call once when the pad opens so the first PDF is instant too. */
export function preloadPdfAssets() {
  void loadAsset("/fonts/NotoSansDevanagari.ttf");
  void loadAsset(PAGE.backgroundImagePath);
}

export async function generatePrescriptionPdf(data: PrescriptionPdfData, mode: PdfMode): Promise<Blob> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  // Devanagari-capable font (Helvetica cannot encode Hindi and would throw).
  const [fontBytes, bgBytes] = await Promise.all([loadAsset("/fonts/NotoSansDevanagari.ttf"), loadAsset(PAGE.backgroundImagePath)]);
  if (!fontBytes) throw new Error("Devanagari font (/fonts/NotoSansDevanagari.ttf) load nahi ho paya. Internet check karein.");
  const font: PDFFont = await doc.embedFont(fontBytes, { subset: true });

  // ---- letterhead background: embedded ONCE, drawn on EVERY page (Save AND Print) ----
  let bgImg: PDFImage | null = null;
  if (bgBytes) {
    try {
      bgImg = PAGE.backgroundImagePath.toLowerCase().endsWith(".png") ? await doc.embedPng(bgBytes) : await doc.embedJpg(bgBytes);
    } catch { /* bad letterhead file — continue without it */ }
  }
  const newPage = (): PDFPage => {
    const pg = doc.addPage([PAGE.widthPt, PAGE.heightPt]); // exact A4, no scaling
    if (bgImg) pg.drawImage(bgImg, { x: 0, y: 0, width: PAGE.widthPt, height: PAGE.heightPt });
    return pg;
  };
  const page = newPage();

  const L = (key: string, fallback: string) => data.labels?.[key] ?? fallback;

  // ---- patient details box ----
  {
    const B = PATIENT_BOX, PB = PATIENT_BLOCK;
    rectMm(page, B.xMm, B.yMm, B.widthMm, B.heightMm, mode, BOX_STYLE.fillColor, BOX_STYLE.borderColor, BOX_STYLE.borderWidth);
    const left: [string, string][] = [
      [`${L("plabel_name", "नाम")}:`, data.patientName],
      [`${L("plabel_birth", "जन्म")}:`, `${data.dob} ${data.tob}`.trim()],
      [`${L("plabel_place", "स्थान")}:`, data.place],
      [`${L("plabel_astrologer", "ज्योतिषी")}:`, data.astrologer],
    ];
    const right: [string, string][] = [
      [`${L("plabel_mobile", "मोबाइल")}:`, data.mobile],
      [`${L("plabel_gender", "लिंग")}:`, data.gender],
      [`${L("plabel_date", "दिनांक")}:`, data.date],
    ];
    const colW = PB.colGapMm - PB.padXMm * 2;
    left.forEach(([label, val], i) =>
      drawTextFit(page, font, `${label} ${val}`, B.xMm + PB.padXMm, B.yMm + PB.firstLineMm + i * PB.lineHeightMm, colW, mode, PB.fontSize, 6.5));
    right.forEach(([label, val], i) =>
      drawTextFit(page, font, `${label} ${val}`, B.xMm + PB.colGapMm + PB.padXMm, B.yMm + PB.firstLineMm + i * PB.lineHeightMm, colW, mode, PB.fontSize, 6.5));
    // thin divider between the two columns
    lineMm(page, B.xMm + PB.colGapMm, B.yMm + 3, B.xMm + PB.colGapMm, B.yMm + B.heightMm - 3, mode, BOX_STYLE.borderColor, 0.3);
  }

  // ---- Lagna Kundali: complete square box + North-Indian grid + rashi numbers + planets ----
  {
    const K = KUNDALI_BOX, G = KUNDALI_GRID;
    drawText(page, font, `${L("heading_kundali", "लग्न कुण्डली")} (D1)`, KUNDALI_TITLE.xMm, KUNDALI_TITLE.yMm, mode, { size: KUNDALI_TITLE.fontSize, color: SECTION_HEADING_COLOR });
    rectMm(page, K.xMm, K.yMm, K.widthMm, K.heightMm, mode, G.fillColor);
    const x0 = K.xMm, y0 = K.yMm, x1 = K.xMm + K.widthMm, y1 = K.yMm + K.heightMm;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    // inner lines: two diagonals + the diamond joining the edge mid-points
    lineMm(page, x0, y0, x1, y1, mode, G.lineColor, G.innerWidth);
    lineMm(page, x1, y0, x0, y1, mode, G.lineColor, G.innerWidth);
    lineMm(page, mx, y0, x0, my, mode, G.lineColor, G.innerWidth);
    lineMm(page, x0, my, mx, y1, mode, G.lineColor, G.innerWidth);
    lineMm(page, mx, y1, x1, my, mode, G.lineColor, G.innerWidth);
    lineMm(page, x1, my, mx, y0, mode, G.lineColor, G.innerWidth);
    // outer square border (drawn last so it is crisp and complete on all four sides)
    rectMm(page, x0, y0, K.widthMm, K.heightMm, mode, undefined, G.lineColor, G.outerWidth);

    // Rashi numbers — same rule as the on-screen chart: house 1 = Lagna's own rashi number.
    const HN = KUNDALI_HOUSE_NUMBER;
    const ascRashi = data.ascRashi ?? 0;
    for (let h = 1; h <= 12; h++) {
      const [fx, fy] = HOUSE_CENTERS[h];
      const cxMm = K.xMm + fx * K.widthMm;
      const cyMm = K.yMm + fy * K.heightMm;
      const label = String(((ascRashi + (h - 1)) % 12) + 1);
      const wMm = font.widthOfTextAtSize(label, HN.fontSize) / MM_TO_PT;
      drawText(page, font, label, cxMm - wMm / 2, cyMm + (HN.dyMm[h] ?? -5), mode, { size: HN.fontSize, color: HN.color });
    }
    const planetSize = KUNDALI_PLANET.fontSize;
    const byHouse: Record<number, PdfPlanet[]> = {};
    for (const p of data.planets) (byHouse[p.house] ||= []).push(p);
    for (let h = 1; h <= 12; h++) {
      const arr = byHouse[h];
      if (!arr || arr.length === 0) continue;
      const [fx, fy] = HOUSE_CENTERS[h];
      const cxMm = K.xMm + fx * K.widthMm;
      const cyMm = K.yMm + fy * K.heightMm;
      const startYMm = cyMm - ((arr.length - 1) * KUNDALI_PLANET.lineMm) / 2;
      arr.forEach((p, i) => {
        const label = `${p.abbr} ${p.degree}°`;
        const wMm = font.widthOfTextAtSize(label, planetSize) / MM_TO_PT;
        const color = PLANET_COLORS[p.name] ?? DEFAULT_TEXT_COLOR;
        drawText(page, font, label, cxMm - wMm / 2, startYMm + i * KUNDALI_PLANET.lineMm, mode, { size: planetSize, color });
        if (p.retro) {
          drawText(page, font, "वक्री", cxMm - wMm / 2 + wMm + 0.3, startYMm + i * KUNDALI_PLANET.lineMm - 1.8, mode, { size: planetSize * 0.5, color });
        }
      });
    }
  }

  // ---- dasha / dosha / yog panel: 5 bordered rows (label | value), long values wrap ----
  {
    const D = DASHA_PANEL;
    drawText(page, font, L("heading_dasha", "दशा विवरण"), D.xMm, D.titleYMm, mode, { size: D.titleFontSize, color: SECTION_HEADING_COLOR });
    const rowH = D.heightMm / DASHA_ORDER.length;
    const labels: Record<(typeof DASHA_ORDER)[number], string> = {
      mahadasha: L("label_mahadasha", "महादशा"),
      antardasha: L("label_antardasha", "अन्तर्दशा"),
      pratyantar: L("label_pratyantar", "प्र० दशा"),
      dosha: L("label_dosha", "दोष"),
      yog: L("label_yog", "योग"),
    };
    const valueW = D.widthMm - D.labelWidthMm - D.cellPadMm * 2;
    DASHA_ORDER.forEach((key, i) => {
      const top = D.yMm + i * rowH;
      rectMm(page, D.xMm, top, D.labelWidthMm, rowH, mode, D.labelFill, BOX_STYLE.borderColor, 0.6);
      rectMm(page, D.xMm + D.labelWidthMm, top, D.widthMm - D.labelWidthMm, rowH, mode, D.valueFill, BOX_STYLE.borderColor, 0.6);
      drawTextFit(page, font, labels[key], D.xMm + D.cellPadMm, top + rowH / 2 + 1.6, D.labelWidthMm - D.cellPadMm * 2, mode, D.labelFontSize, 7, SECTION_HEADING_COLOR);
      const val = (data[key] || "").trim();
      if (!val) return;
      const { size, lines } = fitLines(font, val, valueW, D.valueFontSize, D.valueMinFontSize, D.maxValueLines);
      const blockH = lines.length * D.lineHeightMm;
      const firstY = top + (rowH - blockH) / 2 + D.lineHeightMm * 0.78;
      lines.forEach((ln, li) => drawText(page, font, ln, D.xMm + D.labelWidthMm + D.cellPadMm, firstY + li * D.lineHeightMm, mode, { size }));
    });
  }

  // ---- flowing content area: Anushthan / Remedies / Gemstones, in the admin
  //      order (data.sections), each skipped when disabled. A single cursor
  //      advances by the ACTUAL height drawn, so sections never overlap and a
  //      full page starts a fresh sheet before drawing (never mid-block). ----
  const rb = REMEDY_BLOCK;
  type Cursor = { page: PDFPage; yMm: number; pageIndex: number };
  const cursor: Cursor = { page, yMm: rb.startYMm, pageIndex: 0 };

  const bottomLimitFor = (pageIndex: number) => (pageIndex === 0 ? rb.bottomLimitMm : rb.continuationBottomMm);

  /** Start a new (blank) page if `neededMm` of content won't fit before the safe bottom edge. */
  const ensureSpace = (neededMm: number) => {
    if (cursor.yMm + neededMm <= bottomLimitFor(cursor.pageIndex)) return;
    cursor.page = newPage(); // continuation page — same letterhead
    cursor.yMm = rb.continuationTopMm;
    cursor.pageIndex += 1;
  };

  const hi = (map: Record<string, string>, v: string) => map[v] ?? v;
  const weightHi = (w: string) => w.replace(/ratti/i, "रत्ती");

  type C = { r: number; g: number; b: number };
  const fillRect = (pg: PDFPage, xMm: number, yTopMm: number, wMm: number, hMm: number, fill?: C, border?: C) => {
    const p = pt(xMm, yTopMm + hMm, mode); // bottom-left of the rect
    pg.drawRectangle({
      x: p.x, y: p.y, width: mm(wMm), height: mm(hMm),
      color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
      borderColor: border ? rgb(border.r, border.g, border.b) : undefined,
      borderWidth: border ? 0.5 : 0,
    });
  };

  // -- Remedies: one block per planet (heading + indented, wrapped body) --
  const drawSectionTitle = (title: string) => {
    ensureSpace(rb.headingLineHeightMm + rb.lineHeightMm * 2);
    drawText(cursor.page, font, title, rb.startXMm, cursor.yMm, mode, { size: ANUSHTHAN_TABLE.headingFontSize, color: SECTION_HEADING_COLOR });
    cursor.yMm += rb.headingLineHeightMm;
  };

  const drawRemedies = () => {
    if (data.remedyRows.length === 0) return;
    drawSectionTitle(L("heading_remedies", "ग्रह उपाय"));
    data.remedyRows.forEach((row) => {
      const remedyLines = row.remedyLines.flatMap((l) => wrapText(font, `• ${l}`, rb.widthMm - rb.indentMm, rb.bodyFontSize));
      const notesLines = row.notes ? wrapText(font, `टिप्पणी: ${row.notes}`, rb.widthMm - rb.indentMm, rb.bodyFontSize) : [];
      const bodyLines = [...remedyLines, ...notesLines];
      const blockHeightMm = rb.headingLineHeightMm + bodyLines.length * rb.lineHeightMm;
      ensureSpace(blockHeightMm);
      const color = PLANET_COLORS[row.planet] ?? DEFAULT_TEXT_COLOR;
      drawText(cursor.page, font, row.planet, rb.startXMm, cursor.yMm, mode, { size: rb.headingFontSize, color });
      cursor.yMm += rb.headingLineHeightMm;
      bodyLines.forEach((line) => {
        drawText(cursor.page, font, line, rb.startXMm + rb.indentMm, cursor.yMm, mode, { size: rb.bodyFontSize });
        cursor.yMm += rb.lineHeightMm;
      });
      cursor.yMm += rb.blockGapMm;
    });
  };

  // -- Gemstones: dynamic RemedyPicker gemstone selection + standard gem rows --
  const drawGemstones = () => {
    if (data.gemRows.length === 0 && !data.selectedGemstone) return;
    drawSectionTitle(L("heading_gemstones", "रत्न"));
    if (data.selectedGemstone) {
      ensureSpace(GEMSTONE_BLOCK.rowHeightMm * 2);
      const { gemstoneName, selectedWeight, selectedPrice, quality } = data.selectedGemstone;
      const qualStr = quality ? ` (${quality})` : "";
      const selectedLine = `अनुशंसित रत्न: ${gemstoneName} · ${selectedWeight}${qualStr} · मूल्य: ₹${selectedPrice}`;
      drawText(cursor.page, font, selectedLine, GEMSTONE_BLOCK.startXMm, cursor.yMm, mode, {
        size: GEMSTONE_BLOCK.fontSize + 1,
        color: SECTION_HEADING_COLOR,
      });
      cursor.yMm += GEMSTONE_BLOCK.rowHeightMm + 2;
    }

    data.gemRows.forEach((g) => {
      ensureSpace(GEMSTONE_BLOCK.rowHeightMm);
      const color = PLANET_COLORS[g.planet] ?? DEFAULT_TEXT_COLOR;
      const rowYMm = cursor.yMm;
      const r = GEMSTONE_BLOCK.iconMm / 2;
      const cc = pt(GEMSTONE_BLOCK.startXMm + r, rowYMm - 1.2, mode);
      cursor.page.drawCircle({ x: cc.x, y: cc.y, size: mm(r), color: rgb(color.r, color.g, color.b) });
      cursor.page.drawCircle({ x: cc.x, y: cc.y, size: mm(r), borderColor: rgb(0.25, 0.25, 0.25), borderWidth: 0.4 });
      const rud = g.rudraksha ? ` · रुद्राक्ष: ${g.rudraksha}` : "";
      const price = g.price ? ` · मूल्य: ${g.price}` : "";
      const line = `रत्न: ${g.planet} — ${hi(STONE_HI, g.stone)} · ${weightHi(g.weight)} · ${hi(METAL_HI, g.metal)} · ${hi(FINGER_HI, g.finger)} · ${hi(DAY_HI, g.day)}${rud}${price}`;
      drawText(cursor.page, font, line, GEMSTONE_BLOCK.startXMm + GEMSTONE_BLOCK.iconMm + 2, rowYMm, mode, { size: GEMSTONE_BLOCK.fontSize, color });
      cursor.yMm += GEMSTONE_BLOCK.rowHeightMm;
    });
  };

  // -- Anushthan: editable-title + bordered 3-column table (name/purpose/dakshina) --
  const drawAnushthan = (sec: PdfSection) => {
    // Only the first N selected anushthan are printed on the pad.
    const rows = (data.anushthanRows ?? []).slice(0, ANUSHTHAN_PRINT_LIMIT);
    if (rows.length === 0) return;
    const T = ANUSHTHAN_TABLE;
    const x0 = rb.startXMm, w = rb.widthMm;
    const w1 = w * T.col1FracW, w2 = w * T.col2FracW, w3 = w - w1 - w2;
    const cols = [
      { x: x0, w: w1, label: sec.col1 || "अनुष्ठान" },
      { x: x0 + w1, w: w2, label: sec.col2 || "उद्देश्य" },
      { x: x0 + w1 + w2, w: w3, label: sec.col3 || "दक्षिणा" },
    ];
    const totalH = rb.headingLineHeightMm + T.headerHeightMm + rows.length * T.rowHeightMm + 2;
    ensureSpace(totalH);
    const pg = cursor.page;
    // section title (editable from admin)
    drawText(pg, font, sec.title || "अनुष्ठान", x0, cursor.yMm, mode, { size: T.headingFontSize, color: SECTION_HEADING_COLOR });
    cursor.yMm += rb.headingLineHeightMm;
    // header row
    const headerTop = cursor.yMm;
    cols.forEach((c) => {
      fillRect(pg, c.x, headerTop, c.w, T.headerHeightMm, T.headerFillColor, T.borderColor);
      drawText(pg, font, c.label, c.x + T.cellPadMm, headerTop + T.headerHeightMm - T.cellPadMm, mode, { size: T.headerFontSize });
    });
    cursor.yMm += T.headerHeightMm;
    // data rows
    rows.forEach((rrow) => {
      const rowTop = cursor.yMm;
      const vals = [rrow.title, rrow.purpose, rrow.dakshina];
      cols.forEach((c, ci) => {
        fillRect(pg, c.x, rowTop, c.w, T.rowHeightMm, undefined, T.borderColor);
        drawText(pg, font, vals[ci] ?? "", c.x + T.cellPadMm, rowTop + T.rowHeightMm - T.cellPadMm, mode, { size: T.cellFontSize });
      });
      cursor.yMm += T.rowHeightMm;
    });
    cursor.yMm += T.afterGapMm; // 5–8mm clear space before the next section (gemstones)
  };

  const defaultSections: PdfSection[] = [
    { id: "anushthan", title: "अनुष्ठान", enabled: true },
    { id: "remedies", title: "उपाय", enabled: true },
    { id: "gemstones", title: "रत्न", enabled: true },
  ];
  const sections = data.sections && data.sections.length ? data.sections : defaultSections;
  for (const sec of sections) {
    if (sec.enabled === false) continue;
    if (sec.id === "remedies") drawRemedies();
    else if (sec.id === "gemstones") drawGemstones();
    else if (sec.id === "anushthan") drawAnushthan(sec);
  }

  // ---- notes (flows just below the last section, same cursor) ----
  if (data.notes) {
    const lines = wrapText(font, `टिप्पणी: ${data.notes}`, NOTES_FIELD.widthMm, NOTES_FIELD.fontSize);
    ensureSpace(lines.length * NOTES_FIELD.lineHeightMm);
    lines.forEach((line, i) => drawText(cursor.page, font, line, NOTES_FIELD.xMm, cursor.yMm + i * NOTES_FIELD.lineHeightMm, mode, { size: NOTES_FIELD.fontSize }));
    cursor.yMm += lines.length * NOTES_FIELD.lineHeightMm;
  }

  // ---- permanent astrologer signature (EVERY PDF) — right-aligned after the content ----
  // Auto-loaded from /public each time. `no-store` = a replaced file is picked up next time.
  try {
    const sigBytes = await loadAsset(SIGNATURE.path, true);
    if (sigBytes) {
      const sig = await doc.embedPng(sigBytes);
      const wPt = mm(SIGNATURE.widthMm);
      const hPt = sig.height * (wPt / sig.width); // proportional height
      const hMm = hPt / MM_TO_PT;
      ensureSpace(hMm + 2);
      const bl = pt(SIGNATURE.rightMm - SIGNATURE.widthMm, cursor.yMm + 2 + hMm, mode); // top-left → bottom-left
      cursor.page.drawImage(sig, { x: bl.x, y: bl.y, width: wPt, height: hPt });
    }
  } catch {
    /* signature file not present yet — skip silently */
  }

  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

/** Trigger a browser download of a generated PDF blob. */
export function downloadPdf(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Open a generated PDF blob in a new tab. */
export function openPdfInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
}
