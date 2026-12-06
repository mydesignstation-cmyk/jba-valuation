/**
 * Server-only Field Visit PDF builder.
 *
 * Pure rendering: given the already-loaded Field Visit and its Case-derived
 * header data, produce a professional valuation-report PDF as raw bytes using
 * pdf-lib (pure JS, no native/font-asset dependencies — safe in the Nitro /
 * serverless build). This module NEVER touches the database and NEVER stores
 * anything: the caller (api.server.ts) reads the latest data from Neon at
 * request time and hands it here, so every download reflects the current
 * saved values.
 *
 * Only fields that actually exist on the Field Visit / Case are rendered; no
 * data is invented. Missing values render as an em dash.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/date-format";
import { LOGO_BASE64 } from "./logoBase64";
import type { FieldVisit } from "@/types";

/** Case-derived header values (same shape the UI already builds). */
export interface FieldVisitPdfHeader {
  caseNumber: string;
  requestNumber: string;
  bankName: string;
  customerName: string;
  address: string;
  engineerName: string;
}

/** A single label/value pair rendered as a row within a section. */
interface FieldRow {
  label: string;
  value: string;
}

// --- Layout constants ------------------------------------------------------

const PAGE_WIDTH = 595.28; // A4 portrait, points
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LABEL_WIDTH = 190; // left column for labels
const VALUE_X = MARGIN + LABEL_WIDTH + 12;
const VALUE_WIDTH = PAGE_WIDTH - MARGIN - VALUE_X;

const COLOR_TEXT = rgb(0.13, 0.13, 0.15);
const COLOR_MUTED = rgb(0.42, 0.45, 0.5);
const COLOR_HEADING = rgb(0.11, 0.31, 0.53);
const COLOR_RULE = rgb(0.82, 0.85, 0.89);
const COLOR_BAND = rgb(0.93, 0.95, 0.98);

const EM_DASH = "\u2014";

/** Decode base64 without relying on Node's Buffer global. */
function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Encode bytes as base64 without relying on Node's Buffer global. */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** Coerce any optional value to a display string, using an em dash when empty. */
function show(value: unknown): string {
  if (value === undefined || value === null) return EM_DASH;
  const s = String(value).trim();
  return s.length > 0 ? s : EM_DASH;
}

/**
 * A tiny cursor-based writer over one or more PDF pages. Handles wrapping,
 * section bands, key/value rows, and automatic page breaks.
 */
class ReportWriter {
  private doc: PDFDocument;
  private font: PDFFont;
  private bold: PDFFont;
  private page: PDFPage;
  private y: number;

  private constructor(doc: PDFDocument, font: PDFFont, bold: PDFFont) {
    this.doc = doc;
    this.font = font;
    this.bold = bold;
    this.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
  }

  /** Perf instrumentation (ms) for [FIELD-VISIT-PDF] logs. */
  perf = { fontsMs: 0, logoMs: 0 };

  static async create(): Promise<ReportWriter> {
    const t0 = performance.now();
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const t1 = performance.now();
    const writer = new ReportWriter(doc, font, bold);
    await writer.initLogoWatermark();
    writer.perf.fontsMs = t1 - t0;
    writer.perf.logoMs = performance.now() - t1;
    return writer;
  }

  /** Replace characters unsupported by pdf-lib's standard WinAnsi fonts. */
  private sanitize(text: string, font: PDFFont): string {
    return Array.from(text, (character) => {
      try {
        font.encodeText(character);
        return character;
      } catch {
        return "?";
      }
    }).join("");
  }

  /** Split text into lines that fit within maxWidth at the given font size. */
  private wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const words = this.sanitize(text, font).split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length > 0 ? lines : [""];
  }

  /** Ensure at least `needed` vertical points remain; otherwise new page. */
  private ensureSpace(needed: number) {
    if (this.y - needed < MARGIN) {
      this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      this.drawWatermark(); // Draw watermark on new page
      this.y = PAGE_HEIGHT - MARGIN;
    }
  }

  /** Draw the logo as a watermark (50% opacity) centered on every page. */
  private logoImage: Awaited<ReturnType<PDFDocument["embedPng"]>> | null = null;

  async initLogoWatermark() {
    try {
      this.logoImage = await this.doc.embedPng(base64ToBytes(LOGO_BASE64));
    } catch (error) {
      console.warn(
        "Logo watermark initialization skipped:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  /** Draw watermark on the current page at center with 50% opacity. */
  private drawWatermark() {
    if (!this.logoImage) return;

    try {
      const watermarkWidth = 150;
      const watermarkHeight = 150;
      const watermarkX = (PAGE_WIDTH - watermarkWidth) / 2;
      const watermarkY = (PAGE_HEIGHT - watermarkHeight) / 2;

      this.page.drawImage(this.logoImage, {
        x: watermarkX,
        y: watermarkY,
        width: watermarkWidth,
        height: watermarkHeight,
        opacity: 0.5,
      });
    } catch (error) {
      console.warn("Failed to draw watermark:", error);
    }
  }

  applyWatermarkToCurrentPage() {
    this.drawWatermark();
  }

  /** Report title + subtitle block at the top of the first page. */
  drawTitle(title: string, subtitle: string) {
    this.page.drawText(title, {
      x: MARGIN,
      y: this.y - 20,
      size: 20,
      font: this.bold,
      color: COLOR_HEADING,
    });
    this.y -= 30;
    this.page.drawText(subtitle, {
      x: MARGIN,
      y: this.y - 12,
      size: 10,
      font: this.font,
      color: COLOR_MUTED,
    });
    this.y -= 22;
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_WIDTH - MARGIN, y: this.y },
      thickness: 1.2,
      color: COLOR_HEADING,
    });
    this.y -= 18;
  }

  /** A section heading rendered as a light band with bold text. */
  drawSectionHeading(text: string) {
    this.ensureSpace(40);
    const bandHeight = 20;
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - bandHeight + 4,
      width: CONTENT_WIDTH,
      height: bandHeight,
      color: COLOR_BAND,
    });
    this.page.drawText(text, {
      x: MARGIN + 8,
      y: this.y - bandHeight + 10,
      size: 11,
      font: this.bold,
      color: COLOR_HEADING,
    });
    this.y -= bandHeight + 8;
  }

  /** A label/value row. Value wraps within the right column. */
  drawRow(label: string, value: string) {
    const size = 10;
    const lineHeight = 14;
    const valueLines = this.wrap(value, this.font, size, VALUE_WIDTH);
    const rowHeight = Math.max(lineHeight, valueLines.length * lineHeight);

    this.ensureSpace(rowHeight + 4);

    // Label (top-aligned with the first value line).
    this.page.drawText(label, {
      x: MARGIN,
      y: this.y - size,
      size,
      font: this.bold,
      color: COLOR_MUTED,
    });

    // Value lines.
    let lineY = this.y - size;
    for (const line of valueLines) {
      this.page.drawText(line, {
        x: VALUE_X,
        y: lineY,
        size,
        font: this.font,
        color: COLOR_TEXT,
      });
      lineY -= lineHeight;
    }

    this.y -= rowHeight + 4;

    // Thin separator between rows.
    this.page.drawLine({
      start: { x: MARGIN, y: this.y + 2 },
      end: { x: PAGE_WIDTH - MARGIN, y: this.y + 2 },
      thickness: 0.5,
      color: COLOR_RULE,
    });
    this.y -= 4;
  }

  /** Render a whole section: heading followed by its rows. */
  drawSection(title: string, rows: FieldRow[]) {
    this.drawSectionHeading(title);
    for (const row of rows) {
      this.drawRow(row.label, row.value);
    }
    this.y -= 8;
  }

  async toBytes(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

/**
 * Build the Field Visit PDF from the latest saved data.
 * Returns raw PDF bytes; the caller base64-encodes for JSON transport.
 */
export async function buildFieldVisitPdf(
  visit: FieldVisit,
  header: FieldVisitPdfHeader,
): Promise<Uint8Array> {
  const tBuildStart = performance.now();
  const writer = await ReportWriter.create();

  // Apply watermark to first page
  writer.applyWatermarkToCurrentPage();

  const generatedOn = formatDisplayDateTime(new Date());
  writer.drawTitle(
    "Field Visit Report",
    `Case ${show(header.caseNumber)}  \u2022  Generated ${generatedOn}`,
  );

  const gps =
    visit.gpsLatitude != null && visit.gpsLongitude != null
      ? `${visit.gpsLatitude}, ${visit.gpsLongitude}`
      : EM_DASH;
  const submittedOn = visit.submittedAt ? formatDisplayDateTime(visit.submittedAt) : EM_DASH;

  writer.drawSection("Case Details", [
    { label: "Case Number", value: show(header.caseNumber) },
    { label: "Request Number", value: show(header.requestNumber) },
    { label: "Bank Name", value: show(header.bankName) },
    { label: "Customer Name", value: show(header.customerName) },
    { label: "Property Address", value: show(header.address) },
  ]);

  writer.drawSection("Visit Details", [
    { label: "Submitted By", value: header.engineerName },
    {
      label: "Date of Visit",
      value: visit.visitDate ? formatDisplayDate(visit.visitDate) : EM_DASH,
    },
    { label: "GPS Latitude", value: show(visit.gpsLatitude) },
    { label: "GPS Longitude", value: show(visit.gpsLongitude) },
    { label: "GPS Location", value: gps },
    { label: "Person Met", value: show(visit.personMet) },
    { label: "Phone Number", value: show(visit.personPhone) },
    { label: "Relationship with Property", value: show(visit.relationship) },
    { label: "Other Relationship", value: show(visit.otherRelationship) },
    { label: "Remarks", value: show(visit.relationshipRemarks) },
  ]);

  writer.drawSection("Property Details", [
    { label: "Full Address", value: show(visit.fullAddress) },
    { label: "Landmark", value: show(visit.landmark) },
    { label: "Property Type", value: show(visit.propertyType) },
    { label: "Property Type Remarks", value: show(visit.propertyTypeRemarks) },
    { label: "Locality", value: show(visit.localityType) },
    { label: "Occupancy Status", value: show(visit.occupancyStatus) },
    { label: "Occupancy Status Remarks", value: show(visit.occupancyStatusRemarks) },
    { label: "Occupancy with Name", value: show(visit.occupancyWithName) },
    { label: "Year of Living", value: show(visit.yearOfLiving) },
  ]);

  writer.drawSection("Building Details", [
    { label: "Type of Structure", value: show(visit.structureType) },
    { label: "Structure Type Remarks", value: show(visit.structureTypeRemarks) },
    { label: "Occupancy Level", value: show(visit.occupancyLevel) },
    { label: "Total Floors", value: show(visit.floorsInBuilding) },
    { label: "Located Floor", value: show(visit.locatedOnFloor) },
    { label: "Flats on Floor", value: show(visit.flatsOnFloor) },
    { label: "Wings", value: show(visit.wingsInBuilding) },
    { label: "Lifts/Staircases", value: show(visit.liftsStaircases) },
  ]);

  writer.drawSection("Construction", [
    { label: "Year of Construction", value: show(visit.yearOfConstruction) },
    { label: "Construction Stage", value: show(visit.constructionStage) },
    { label: "Description of Work", value: show(visit.workDescription) },
    { label: "Flat Identification", value: show(visit.flatIdentification) },
    { label: "Plot Demarcation", value: show(visit.plotDemarcation) },
    { label: "No. of Labor", value: show(visit.noOfLabor) },
    { label: "Material at Site", value: show(visit.materialAtSite) },
  ]);

  writer.drawSection("Boundaries", [
    { label: "East", value: show(visit.boundaryEast) },
    { label: "West", value: show(visit.boundaryWest) },
    { label: "North", value: show(visit.boundaryNorth) },
    { label: "South", value: show(visit.boundarySouth) },
  ]);

  writer.drawSection("Assessment", [
    { label: "Approach Road Condition", value: show(visit.approachRoadCondition) },
    { label: "Width of Approach Road", value: show(visit.widthOfApproachRoad) },
    { label: "Remarks on Approach Road", value: show(visit.remarksApproachRoad) },
    { label: "Name on Society Notice Board", value: show(visit.societyNameBoard) },
    { label: "Area of Property", value: show(visit.areaSqFt) },
    { label: "Area Type", value: show(visit.areaBasis) },
    { label: "Rate Basis", value: show(visit.rateBasis) },
    { label: "Rate per Sq. Ft.", value: show(visit.ratePerSqFt) },
    { label: "Rent per Month", value: show(visit.rentPerMonth) },
    { label: "Negative Points", value: show(visit.negativePoints) },
    { label: "Agent Opinion", value: show(visit.agentOpinion) },
  ]);

  writer.drawSection("Final", [
    { label: "Final Remarks", value: show(visit.finalRemarks) },
    { label: "Field Visit Status", value: show(visit.status) },
    { label: "Submitted", value: submittedOn },
  ]);

  const tLayoutEnd = performance.now();
  const bytes = await writer.toBytes();
  const tSaveEnd = performance.now();
  console.info(
    `[FIELD-VISIT-PDF] BUILD fontsMs=${writer.perf.fontsMs.toFixed(1)} logoMs=${writer.perf.logoMs.toFixed(1)} ` +
      `layoutMs=${(tLayoutEnd - tBuildStart - writer.perf.fontsMs - writer.perf.logoMs).toFixed(1)} ` +
      `saveMs=${(tSaveEnd - tLayoutEnd).toFixed(1)} buildTotalMs=${(tSaveEnd - tBuildStart).toFixed(1)}`,
  );
  return bytes;
}
