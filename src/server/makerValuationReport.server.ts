import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  ImageRun,
  LineRuleType,
  Packer,
  Paragraph,
  PageBreak,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalMergeType,
  WidthType,
} from "docx";
import { formatDisplayDate } from "@/lib/date-format";
import { LOGO_BASE64 } from "@/server/logoBase64";
import type { MakerValuation } from "@/types";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const EM_DASH = "—";

function value(input: unknown): string {
  const text = input == null ? "" : String(input).trim();
  return text || EM_DASH;
}

function reportDate(input: unknown): string {
  const text = value(input);
  if (text === EM_DASH) return text;
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : text;
}

function reportDateFromISOString(input?: string): string {
  if (!input) return EM_DASH;
  const text = value(input);
  if (text === EM_DASH) return text;
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : text;
}

function formattedNumber(input: unknown): string {
  const text = value(input);
  if (text === EM_DASH) return text;
  const number = Number(text.replace(/,/g, ""));
  return Number.isFinite(number)
    ? number.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })
    : text;
}

function rate(input: unknown): string {
  return `Rs. ${formattedNumber(input)}/-`;
}

function money(input: unknown): string {
  const text = value(input);
  if (text === EM_DASH) return text;
  const number = Number(text.replace(/,/g, ""));
  return Number.isFinite(number)
    ? `Rs. ${number.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/-`
    : text;
}

function numberToWords(n: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function below100(x: number): string {
    if (x < 20) return ones[x] ?? "";
    return (tens[Math.floor(x / 10)] ?? "") + (x % 10 ? " " + (ones[x % 10] ?? "") : "");
  }
  function below1000(x: number): string {
    if (x < 100) return below100(x);
    return (ones[Math.floor(x / 100)] ?? "") + " Hundred" + (x % 100 ? " " + below100(x % 100) : "");
  }

  const num = Math.floor(n);
  if (num === 0) return "Zero";

  const parts: string[] = [];
  let rem = num;

  const crore = Math.floor(rem / 10000000); rem %= 10000000;
  const lakh = Math.floor(rem / 100000);    rem %= 100000;
  const thousand = Math.floor(rem / 1000);  rem %= 1000;
  const rest = rem;

  if (crore)    parts.push(below1000(crore)   + " Crore");
  if (lakh)     parts.push(below100(lakh)      + " Lakh");
  if (thousand) parts.push(below100(thousand)  + " Thousand");
  if (rest)     parts.push(below1000(rest));

  return parts.join(" ");
}

function valueInWords(input: unknown): string {
  const text = value(input as string);
  if (text === EM_DASH) return text;
  const number = Number(String(text).replace(/,/g, ""));
  if (!Number.isFinite(number) || number <= 0) return text;
  return numberToWords(number) + " Only";
}

function plotCtsSno(v: MakerValuation): string {
  const skip = (s: string | undefined) => !s || s === "NA" || s === EM_DASH;
  const parts: string[] = [];
  if (!skip(v.plotNo)) parts.push(`Plot No. ${v.plotNo}`);
  if (!skip(v.ctsNo))  parts.push(`C.T.S. No. ${v.ctsNo}`);
  if (!skip(v.sNo))    parts.push(`Survey No. ${v.sNo}`);
  return parts.join(", ") || EM_DASH;
}

function address(valuation: MakerValuation): string {
  const skip = (s: string | undefined) => !s || s === "NA" || s === EM_DASH;
  return [
    !skip(valuation.flatNo) && `Flat No. ${valuation.flatNo}`,
    !skip(valuation.locatedOnFloor) && `${valuation.locatedOnFloor} Floor`,
    !skip(valuation.wing) && `Wing ${valuation.wing}`,
    !skip(valuation.buildingName) && valuation.buildingName,
    !skip(valuation.landmark) && valuation.landmark,
    !skip(valuation.roadNameArea) && valuation.roadNameArea,
    !skip(valuation.plotNo) && `Plot No. ${valuation.plotNo}`,
    !skip(valuation.ctsNo) && `C.T.S. No. ${valuation.ctsNo}`,
    !skip(valuation.sNo) && `S. No. ${valuation.sNo}`,
    !skip(valuation.village) && `Village: ${valuation.village}`,
    !skip(valuation.location) && valuation.location,
    !skip(valuation.taluka) && `Taluka: ${valuation.taluka}`,
    !skip(valuation.district) && `District: ${valuation.district}`,
    !skip(valuation.pinCode) && valuation.pinCode,
  ].filter(Boolean).join(", ");
}

export const MAKER_VALUATION_REPORT_TEMPLATE_ID = "BOI" as const;

type ReportFieldKey =
  | "nameOfOwner"
  | "typeOfProperty"
  | "address"
  | "fairMarketValue"
  | "realizableValue"
  | "distressValue"
  | "govtValue"
  | "insuranceValue";

type ReportFieldRow = {
  type: "field";
  label: string;
  binding: ReportFieldKey;
  value: string;
  valueBold?: boolean;
};

function tableRows(valuation: MakerValuation): ReportFieldRow[] {
  const pct = parseFloat(String(valuation.actualWorksCompleted ?? "100").replace(/,/g, ""));
  const isUnderConstruction = isFinite(pct) && pct < 100;
  const afterCompletion = isUnderConstruction ? ` (100% after Completion)` : "";
  const fmvAtCompletion = isUnderConstruction
    ? Math.round((Number(String(valuation.fairMarketValue ?? "0").replace(/,/g, "")) * pct) / 100)
    : null;

  return [
    { type: "field", label: "Borrower / Owner", binding: "nameOfOwner", value: value(valuation.nameOfOwner), valueBold: true },
    { type: "field", label: "Type of asset", binding: "typeOfProperty", value: value(valuation.typeOfProperty) },
    { type: "field", label: "Address of the property", binding: "address", value: address(valuation) },
    { type: "field", label: `Fair Market Value of the Property 100%${afterCompletion}`, binding: "fairMarketValue", value: money(valuation.fairMarketValue) },
    { type: "field", label: `Realizable Market Value ${value(valuation.realizableValuePercent || "95")}%${afterCompletion}`, binding: "realizableValue", value: money(valuation.realizableValue) },
    { type: "field", label: `Distress Sale Value ${value(valuation.distressValuePercent || "80")}%${afterCompletion}`, binding: "distressValue", value: money(valuation.distressValue) },
    ...(isUnderConstruction && fmvAtCompletion !== null ? [
      { type: "field" as const, label: `Fair Market Value of the Property as on date ${pct}% Completion`, binding: "fairMarketValue" as const, value: money(fmvAtCompletion) },
    ] : []),
    { type: "field", label: "Govt. Value", binding: "govtValue", value: money(valuation.govtValue) },
    { type: "field", label: "Insurance Value", binding: "insuranceValue", value: money(valuation.insuranceValue) },
  ];
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && font.widthOfTextAtSize(next, size) > width) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function textRunsWithBreaks(text: string, size: number, bold = false): TextRun[] {
  return text.split(/\r?\n/).flatMap((line, index) => [
    ...(index > 0 ? [new TextRun({ break: 1 })] : []),
    new TextRun({ text: line, size, bold, font: "Arial" }),
  ]);
}

export async function generateMakerValuationReportPdf(valuation: MakerValuation): Promise<string> {
  const document = await PDFDocument.create();
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0.08, 0.08, 0.08);
  const margin = 70;
  const tableX = 70;
  const tableWidth = PAGE_WIDTH - tableX * 2;
  const labelWidth = 230;
  const valueWidth = tableWidth - labelWidth;
  let y = PAGE_HEIGHT - 58;

  // Reserved letterhead area. The report intentionally leaves this blank for printing.
  y -= 105;
  page.drawText("Date", { x: 365, y, size: 8, font: regular, color: black });
  page.drawText(":", { x: 407, y, size: 8, font: regular, color: black });
  page.drawText(reportDateFromISOString(valuation.createdAt), { x: 420, y, size: 8, font: regular, color: black });
  y -= 13;
  page.drawText("Ref. No.", { x: 365, y, size: 8, font: regular, color: black });
  page.drawText(":", { x: 407, y, size: 8, font: regular, color: black });
  page.drawText(value(valuation.refNo), { x: 420, y, size: 8, font: regular, color: black });

  y -= 40;
  page.drawText("To", { x: margin, y, size: 9, font: bold, color: black });
  y -= 14;
  page.drawText("The Branch Manager", { x: margin, y, size: 9, font: bold, color: black });
  y -= 12;
  page.drawText(value(valuation.bankName), { x: margin, y, size: 9, font: regular, color: black });
  y -= 12;
  page.drawText(`${value(valuation.branch)} Branch,`, { x: margin, y, size: 9, font: regular, color: black });
  y -= 12;
  page.drawText(`${value(valuation.district)}.`, { x: margin, y, size: 9, font: regular, color: black });

  y -= 36;
  const title = "CERTIFICATE";
  page.drawText(title, { x: (PAGE_WIDTH - bold.widthOfTextAtSize(title, 11)) / 2, y, size: 11, font: bold, color: black });
  y -= 27;
  const intro = "We certify that we have surveyed the said immovable property";
  page.drawText(intro, { x: (PAGE_WIDTH - regular.widthOfTextAtSize(intro, 8)) / 2, y, size: 8, font: regular, color: black });
  y -= 18;

  const rows = tableRows(valuation);
  const labelFontSize = 12;
  const valueFontSize = 12;
  const lineHeight = 14;
  const padding = 5;
  for (const row of rows) {
    const label = row.label;
    const rowValue = row.value;
    const labelLines = wrap(label, bold, labelFontSize, labelWidth - padding * 2);
    const valueLines = wrap(rowValue, regular, valueFontSize, valueWidth - padding * 2);
    const height = Math.max(labelLines.length, valueLines.length) * lineHeight + padding * 2;
    page.drawRectangle({ x: tableX, y: y - height, width: tableWidth, height, borderColor: black, borderWidth: 0.5 });
    page.drawLine({ start: { x: tableX + labelWidth, y }, end: { x: tableX + labelWidth, y: y - height }, thickness: 0.5, color: black });
    labelLines.forEach((line, index) => page.drawText(line, { x: tableX + padding, y: y - padding - lineHeight * index - labelFontSize, size: labelFontSize, font: bold, color: black }));
    valueLines.forEach((line, index) => page.drawText(line, { x: tableX + labelWidth + padding, y: y - padding - lineHeight * index - valueFontSize, size: valueFontSize, font: row.valueBold ? bold : regular, color: black }));
    y -= height;
  }

  y -= 34;
  const certifier = "For JBA Consulting & Advisory Services LLP";
  page.drawText(certifier, { x: PAGE_WIDTH - margin - regular.widthOfTextAtSize(certifier, 8), y, size: 8, font: regular, color: black });
  y -= 58;
  const signature = "Authorised Signature";
  page.drawText(signature, { x: PAGE_WIDTH - margin - bold.widthOfTextAtSize(signature, 8), y, size: 8, font: bold, color: black });
  y -= 11;
  for (const line of ["(Approved panel valuer)", "Vr. Jasmin Bhatt - MRICS", "B-Tech (Civil), MSc Valuation, MBA in Finance", "Govt. Registered Valuer (IBBI), Chartered Surveyor,"]) {
    page.drawText(line, { x: PAGE_WIDTH - margin - regular.widthOfTextAtSize(line, 7), y, size: 7, font: regular, color: black });
    y -= 10;
  }
  page.drawText("Structural Engineer, Town Planner, Project Management Consultant.", { x: PAGE_WIDTH - margin - regular.widthOfTextAtSize("Structural Engineer, Town Planner, Project Management Consultant.", 7), y, size: 7, font: regular, color: black });
  page.drawText("JBA Consulting & Advisory Services LLP", { x: PAGE_WIDTH - margin - regular.widthOfTextAtSize("JBA Consulting & Advisory Services LLP", 7), y: 18, size: 7, font: regular, color: rgb(0.45, 0.45, 0.45) });

  renderPageTwo(document, regular, bold, valuation);
  renderStructuredPage(document, regular, bold, pageThreeRows(valuation), 3);
  renderStructuredPage(document, regular, bold, pageFourRows(valuation), 4);
  renderStructuredPage(document, regular, bold, pageFiveRows(valuation), 5);
  renderDetailsOfValuationPdf(document, regular, bold, valuation);
  renderAnnexurePdf(document, regular, bold, valuation);
  renderPropertyPhotosPage(document, regular, bold);
  addDynamicPageNumbers(document, regular);
  return Buffer.from(await document.save()).toString("base64");
}

function detailsOfValuationDocxTable(
  valuation: MakerValuation,
  borders: { style: "single"; size: number; color: string },
  cellMargins: { top: number; bottom: number; left: number; right: number },
): Table {
  const cellBorders = { top: borders, bottom: borders, left: borders, right: borders };
  const rows = [
    ["Sr. No.", "Description", "Built up Area Sq. ft.", "Rate per unit Rs.", "Estimated Value Rs.", "header"],
    ["A.", "Market Value of the flat", formattedNumber(valuation.adoptedArea), rate(valuation.adoptedRate), money(valuation.marketValue), "normal"],
    ["B.", "Car Parking", formattedNumber(valuation.nosOfParking), "", money(valuation.carParkingValue), "normal"],
    ["", "Total / Fair Market Value", "", "", money(valuation.fairMarketValue), "total"],
    ["1.", "Fair Market Value of the Property 100%", "", "", money(valuation.fairMarketValue), "numbered"],
    ["2.", `Realizable Value of the Property (${value(valuation.realizableValuePercent || "95")}%)`, "", "", money(valuation.realizableValue), "numbered"],
    ["3.", `Distress Value of the Property (${value(valuation.distressValuePercent || "80")}%)`, "", "", money(valuation.distressValue), "numbered"],
    ...(() => {
      const pct = parseFloat(String(valuation.actualWorksCompleted ?? "100").replace(/,/g, ""));
      if (!isFinite(pct) || pct >= 100) return [];
      const fmv = Math.round((Number(String(valuation.fairMarketValue ?? "0").replace(/,/g, "")) * pct) / 100);
      const rlPct = parseFloat(String(valuation.realizableValuePercent || "95"));
      const dsPct = parseFloat(String(valuation.distressValuePercent || "80"));
      const rl = Math.round((fmv * rlPct) / 100);
      const ds = Math.round((fmv * dsPct) / 100);
      return [
        ["4.", `Fair Market Value of the Property ${pct}% completion`, "", "", money(fmv), "numbered"],
        ["5.", `Realizable Value of the Property (${isFinite(rlPct) ? rlPct.toFixed(2) : "95.00"}% of ${pct}% completion)`, "", "", money(rl), "numbered"],
        ["6.", `Distress Value of the Property (${isFinite(dsPct) ? dsPct.toFixed(2) : "80.00"}% of ${pct}% completion)`, "", "", money(ds), "numbered"],
      ];
    })(),
    ["", "Govt. Value", "", "", money(valuation.govtValue), "govtRental"],
    ["", "Rental Value", "", "", `Approx. ${formattedNumber(valuation.rentRangePerMonth)} /- per month`, "govtRental"],
    ["", "Insurance Value", "Area in Sq. Ft.\n(Built up)", "Rate per\nSq. Ft.", "Amount in Rs.", "insuranceHeader"],
    ["", `Flat on ${value(valuation.locatedOnFloor)} Floor`, formattedNumber(valuation.adoptedArea), rate(valuation.buildingRate), money(valuation.insuranceValue), "insuranceRow"],
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: borders, bottom: borders, left: borders, right: borders, insideHorizontal: borders, insideVertical: borders },
    rows: rows.map((row) => {
      const cell = (text: string, width: number, bold = false, span?: number) => new TableCell({ width: { size: width, type: WidthType.PERCENTAGE }, ...(span ? { columnSpan: span } : {}), margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text, bold, size: 19, font: "Arial" })] })] });
      const kind = row[5] ?? "normal";
      if (kind === "insuranceHeader") return new TableRow({ cantSplit: true, children: [cell(row[1] ?? "", 40, true, 2), cell(row[2] ?? "", 20, true), cell(row[3] ?? "", 20, true), cell(row[4] ?? "", 20, true)] });
      if (kind === "insuranceRow") return new TableRow({ cantSplit: true, children: [cell(row[1] ?? "", 40, true, 2), cell(row[2] ?? "", 20), cell(row[3] ?? "", 20), cell(row[4] ?? "", 20)] });
      if (kind === "govtRental") return new TableRow({ cantSplit: true, children: [cell(row[1] ?? "", 60, true, 3), cell(row[4] ?? "", 40, false, 2)] });
      if (kind === "numbered") return new TableRow({ cantSplit: true, children: [cell(row[0] ?? "", 8), cell(row[1] ?? "", 72, false, 3), cell(row[4] ?? "", 20)] });
      if (kind === "total") return new TableRow({ cantSplit: true, children: [cell("", 8), cell(row[1] ?? "", 72, true, 3), cell(row[4] ?? "", 20, true)] });
      // header and normal (A, B rows)
      const isHeader = kind === "header";
      return new TableRow({ cantSplit: true, children: [cell(row[0] ?? "", 8, isHeader), cell(row[1] ?? "", 32, isHeader), cell(row[2] ?? "", 20, isHeader), cell(row[3] ?? "", 20, isHeader), cell(row[4] ?? "", 20, isHeader)] });
    })
  });
}

export async function generateMakerValuationReportDocx(valuation: MakerValuation): Promise<string> {
  const borders = { style: BorderStyle.SINGLE, size: 4, color: "666666" } as const;
  const cellBorders = { top: borders, bottom: borders, left: borders, right: borders };
  const cellMargins = { top: 70, bottom: 70, left: 90, right: 90 };
  const rows = tableRows(valuation).map((row) =>
    new TableRow({ cantSplit: true, children: [
      new TableCell({ width: { size: 42, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.label, bold: true, size: 23, font: "Arial" })] })] }),
      new TableCell({ width: { size: 58, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: textRunsWithBreaks(row.value, 23, row.valueBold) })] }),
    ]}),
  );

  // Watermark header: logo centered at 50% opacity on every page
  const logoBytes = Buffer.from(LOGO_BASE64, "base64");
  const watermarkHeader = new Header({
    children: [
      new Paragraph({
        children: [
          new ImageRun({
            data: logoBytes,
            transformation: { width: 191, height: 191 },
            floating: {
              horizontalPosition: { relative: "page", align: "center" },
              verticalPosition: { relative: "page", align: "center" },
              behindDocument: true,
            },
            type: "png",
          }),
        ],
      }),
    ],
  });

  const doc = new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 720, bottom: 720, left: 1000, right: 1000 } } }, headers: { default: watermarkHeader }, children: [
    new Paragraph({ spacing: { after: 2600 }, text: "" }),
    new Paragraph({ alignment: AlignmentType.RIGHT, children: textRunsWithBreaks(`Date :  ${reportDateFromISOString(valuation.createdAt)}\nRef. No.  :  ${value(valuation.refNo)}`, 23) }),
    new Paragraph({ spacing: { before: 500 }, children: [new TextRun({ text: "To", size: 23, font: "Arial" })] }),
    new Paragraph({ children: [new TextRun({ text: "The Branch Manager", bold: true, size: 23, font: "Arial" })] }),
    new Paragraph({ children: [new TextRun({ text: value(valuation.bankName), size: 23, font: "Arial" })] }),
    new Paragraph({ children: [new TextRun({ text: `${value(valuation.branch)} Branch,`, size: 23, font: "Arial" })] }),
    new Paragraph({ children: [new TextRun({ text: `${value(valuation.district)}.`, size: 23, font: "Arial" })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 500, after: 260 }, children: [new TextRun({ text: "CERTIFICATE", bold: true, underline: {}, size: 21 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 220 }, children: [new TextRun({ text: "We certify that we have surveyed the said immovable property", size: 23 })] }),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: borders, bottom: borders, left: borders, right: borders, insideHorizontal: borders, insideVertical: borders }, rows }),
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 550, after: 400 }, children: [new TextRun({ text: "For JBA Consulting & Advisory Services LLP", size: 23 })] }),
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 500 }, children: textRunsWithBreaks("Authorised Signature\n(Approved panel valuer)\nVr. Jasmin Bhatt - MRICS\nB-Tech (Civil), MSc Valuation, MBA in Finance\nGovt. Registered Valuer (IBBI), Chartered Surveyor,\nStructural Engineer, Town Planner, Project Management Consultant.", 19) }),
    new Paragraph({ alignment: AlignmentType.CENTER, pageBreakBefore: true, spacing: { after: 220 }, children: [new TextRun({ text: "VALUATION REPORT", bold: true, underline: {}, size: 19 })] }),
    structuredDocxTable(
      [...pageTwoRows(valuation), ...pageThreeRows(valuation), ...pageFourRows(valuation), ...pageFiveRows(valuation)],
      borders,
      cellMargins,
    ),
    new Paragraph({ pageBreakBefore: true, spacing: { before: 120, after: 120 }, children: [new TextRun({ text: "Details of Valuation", bold: true, size: 23, font: "Arial" })] }),
    detailsOfValuationDocxTable(valuation, borders, cellMargins),
    new Paragraph({ spacing: { before: 250 }, children: [new TextRun({ text: "Remark:-", bold: true, size: 23, font: "Arial" })] }),
    ...(value(valuation.remarks) === EM_DASH
      ? [new Paragraph({ spacing: { before: 80 }, children: [new TextRun({ text: EM_DASH, size: 23, font: "Arial" })] })]
      : value(valuation.remarks).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, i) => {
          // Replace any tab character (users type "1.\tText") with a single space
          const cleaned = line.replace(/\t+/g, " ");
          return new Paragraph({ spacing: { before: i === 0 ? 80 : 0, after: 0, line: 276, lineRule: LineRuleType.EXACT }, contextualSpacing: true, indent: { left: 0, hanging: 0 }, children: [new TextRun({ text: cleaned, size: 23, font: "Arial" })] });
        })
    ),
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Annexure A", bold: true, size: 23, font: "Arial" })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "DECLARATION FROM VALUERS", bold: true, size: 23, font: "Arial" })] }),
    ...annexureParagraphs(valuation).map((paragraph) => new Paragraph({ spacing: { after: 100, line: 230 }, children: emphasizedTextRuns(paragraph, [reportDate(valuation.dateOfValuation), reportDate(valuation.dateOfInspection)], 23) })),
    annexureDocxTable(valuation, borders, cellMargins),
    new Paragraph({ spacing: { before: 500 }, children: textRunsWithBreaks(`Date: ${reportDate(valuation.dateOfValuation)}\nPlace: Mumbai`, 19, true) }),
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 500, after: 1440 }, children: [new TextRun({ text: "JBA Consulting & Advisory Services LLP", size: 19 })] }),
    new Paragraph({ alignment: AlignmentType.RIGHT, children: textRunsWithBreaks("Authorised Signature\n(Approved panel valuer)\nVr. Jasmin Bhatt - MRICS\nB-Tech (Civil), MSc Valuation, MBA in Finance\nGovt. Registered Valuer (IBBI), Chartered Surveyor,\nStructural Engineer, Town Planner, Project Management Consultant.", 19) }),
    new Paragraph({ spacing: { before: 500 }, children: textRunsWithBreaks(`The undersigned has inspected the property detailed in the Valuation Report dated ${reportDate(valuation.dateOfValuation)}. We are satisfied that the fair and reasonable market value of the property is Rs. -----------.\n(In words: - -----------------------------------------------------------------------).`, 19, true) }),
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 500 }, children: textRunsWithBreaks("Signature\n(Name of the Branch Manager with Seal)", 19, true) }),
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 500 }, children: [new TextRun({ text: "Property Photos", bold: true, size: 23, font: "Arial" })] }),
  ] }] });
  return Buffer.from(await Packer.toBuffer(doc)).toString("base64");
}

type PageTwoRow = {
  number?: string;
  description: string;
  value?: string;
  section?: boolean;
  sectionNumber?: string;
  placeholder?: boolean;
  descriptionBold?: boolean;
  boundarySite?: { deed?: string; actuals?: string; header?: "columns" | "labels"; };
  labeledValue?: [string, string][];
  /** PDF/DOCX: merge the right-value cell downward across this many rows (1 = no merge). Used on the first row of a group. */
  mergeValueDown?: number;
  /** PDF/DOCX: row is a continuation of a mergeValueDown group — right cell is suppressed. */
  mergeValueContinue?: boolean;
};

function pageTwoRows(valuation: MakerValuation): PageTwoRow[] {
  const docPairs: [string | undefined, string | undefined][] = [
    [valuation.documentsName1, valuation.documentsDetails1],
    [valuation.documentsName2, valuation.documentsDetails2],
    [valuation.documentsName3, valuation.documentsDetails3],
    [valuation.documentsName4, valuation.documentsDetails4],
    [valuation.documentsName5, valuation.documentsDetails5],
    [valuation.documentsName6, valuation.documentsDetails6],
  ];
  const labels = ["a", "b", "c", "d", "e", "f"];
  const activePairs = docPairs.filter(([name]) => name && name.trim() && name.trim() !== "NA" && name.trim() !== EM_DASH);
  const documentList = activePairs.map(([name]) => name!.trim()).join(", ");
  const documentRows: PageTwoRow[] = activePairs.map(([name, details], i) => ({
    description: `${labels[i]}) ${name!.trim()}`,
    value: value(details),
  }));

  return [
    { description: "GENERAL", section: true },
    { number: "1.", description: "Purpose for which valuation is made", value: `To Assess the ${value(valuation.purposeOfValuation)} of subject Property for Bank purpose.` },
    { number: "2.", description: "a) Date of inspection", value: reportDate(valuation.dateOfInspection) },
    { description: "b) Date on which the valuation is made", value: reportDate(valuation.dateOfValuation) },
    { number: "3.", description: "List of documents produced for perusal", value: documentList },
    ...documentRows,
    { number: "4.", description: "Name of owner(s) and his/their address (with phone no., details of share of each owner in case of joint ownership)", value: `${value(valuation.nameOfOwner)}.\nAdd: ${value(valuation.address)}` },
    { number: "5.", description: "Brief description of property.", value: `The property is a ${value(valuation.configurationInShort)} ${value(valuation.typeOfProperty)}, located on ${value(valuation.locatedOnFloor)} Floor in the ${value(valuation.buildingName)} Building comprises of ${value(valuation.nosOfFloor)} Floors with ${value(valuation.nosOfLifts)} Lifts & ${value(valuation.nosOfStaircase)} Staircase.` },
    { number: "6.", description: "Location of property", value: "" },
    ...(valuation.plotNo || valuation.ctsNo || valuation.sNo ? [{ number: "a)", description: "Plot No. / Survey No.", value: `${plotCtsSno(valuation)}.` }] : []),
    ...(valuation.flatNo ? [{ number: "b)", description: "Door No.", value: `Flat No. ${value(valuation.flatNo)}` }] : []),
    ...(valuation.village ? [{ number: "c)", description: "T. S. No. / Village", value: `Village ${value(valuation.village)}` }] : []),
    ...(valuation.taluka ? [{ number: "d)", description: "Ward / Taluka", value: `Taluka ${value(valuation.taluka)}` }] : []),
    ...(valuation.district || valuation.pinCode ? [{ number: "e)", description: "Mandal / District", value: `District ${value(valuation.district)} (Pin Code ${value(valuation.pinCode)}).` }] : []),
    { number: "f)", description: "Date of issue and validity of layout of approved map / Occupancy Certificate", value: value(valuation.documentsDetails2) },
    { number: "g)", description: "Approved map / occupancy Certificate issuing authority", value: value(valuation.municipalCorporation) },
    { number: "h)", description: "Whether genuineness or authenticity of approved map / plan is verified", value: value(valuation.genuinenessOrAuthenticity) },
    { number: "i)", description: "Any other comments by our employee / valuer on authentic of approved plan", value: value(valuation.anyOtherComments) },
    ...(valuation.flatNo || valuation.locatedOnFloor || valuation.wing || valuation.plotNo || valuation.ctsNo || valuation.sNo || valuation.village || valuation.location || valuation.taluka || valuation.district || valuation.pinCode ? [{ number: "7.", description: "Postal address of the property", value: (() => {
      const skip = (s: string | undefined) => !s || s === "NA" || s === EM_DASH;
      const parts: string[] = [];
      if (!skip(valuation.flatNo)) parts.push(`Flat No. ${valuation.flatNo}`);
      if (!skip(valuation.locatedOnFloor)) parts.push(`${valuation.locatedOnFloor} Floor`);
      if (!skip(valuation.wing)) parts.push(`Wing ${valuation.wing}`);
      if (!skip(valuation.buildingName)) parts.push(valuation.buildingName!);
      if (!skip(valuation.landmark)) parts.push(valuation.landmark!);
      if (!skip(valuation.roadNameArea)) parts.push(valuation.roadNameArea!);
      if (!skip(valuation.plotNo)) parts.push(`Plot No. ${valuation.plotNo}`);
      if (!skip(valuation.ctsNo)) parts.push(`C.T.S. No. ${valuation.ctsNo}`);
      if (!skip(valuation.sNo)) parts.push(`Survey No. ${valuation.sNo}`);
      if (!skip(valuation.village)) parts.push(`Village ${valuation.village}`);
      if (!skip(valuation.location)) parts.push(valuation.location!);
      if (!skip(valuation.taluka)) parts.push(`Taluka ${valuation.taluka}`);
      if (!skip(valuation.district)) parts.push(`District ${valuation.district}`);
      if (!skip(valuation.pinCode)) parts.push(`(Pin Code ${valuation.pinCode})`);
      return parts.join(", ") + ".";
    })() }] : []),
  ];
}

function renderPageTwo(
  document: PDFDocument,
  regular: PDFFont,
  bold: PDFFont,
  valuation: MakerValuation,
): void {
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const black = rgb(0.08, 0.08, 0.08);
  const tableX = 70;
  const numberWidth = 28;
  const descriptionWidth = 235;
  const valueWidth = PAGE_WIDTH - tableX * 2 - numberWidth - descriptionWidth;
  const fontSize = 11;
  const lineHeight = 13;
  const padding = 2;
  let y = PAGE_HEIGHT - 72;
  const title = "VALUATION REPORT";
  page.drawText(title, { x: (PAGE_WIDTH - bold.widthOfTextAtSize(title, 10)) / 2, y, size: 10, font: bold, color: black });
  y -= 18;

  for (const row of pageTwoRows(valuation)) {
    const descriptionLines = wrap(row.description, regular, fontSize, descriptionWidth - padding * 2);
    const valueLines = wrap(row.value ?? "", regular, fontSize, valueWidth - padding * 2);
    const height = row.section
      ? lineHeight + padding * 2
      : Math.max(descriptionLines.length, valueLines.length, 1) * lineHeight + padding * 2;
    page.drawRectangle({ x: tableX, y: y - height, width: PAGE_WIDTH - tableX * 2, height, borderColor: black, borderWidth: 0.45 });
    if (row.section) {
      page.drawLine({ start: { x: tableX + numberWidth, y }, end: { x: tableX + numberWidth, y: y - height }, thickness: 0.45, color: black });
      page.drawText(row.sectionNumber ?? "", { x: tableX + 8, y: y - padding - fontSize, size: fontSize, font: bold, color: black });
      page.drawText(row.description, { x: tableX + numberWidth + padding, y: y - padding - fontSize, size: fontSize, font: bold, color: black });
    } else {
      page.drawLine({ start: { x: tableX + numberWidth, y }, end: { x: tableX + numberWidth, y: y - height }, thickness: 0.45, color: black });
      page.drawLine({ start: { x: tableX + numberWidth + descriptionWidth, y }, end: { x: tableX + numberWidth + descriptionWidth, y: y - height }, thickness: 0.45, color: black });
      if (row.number) page.drawText(row.number, { x: tableX + 8, y: y - padding - fontSize, size: fontSize, font: regular, color: black });
      descriptionLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: row.descriptionBold ? bold : regular, color: black }));
      valueLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + descriptionWidth + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: row.placeholder ? bold : regular, color: row.placeholder ? rgb(0.8, 0, 0) : black }));
    }
    y -= height;
  }

  page.drawText("JBA Consulting & Advisory Services LLP", { x: PAGE_WIDTH - 70 - regular.widthOfTextAtSize("JBA Consulting & Advisory Services LLP", 7), y: 18, size: 7, font: regular, color: rgb(0.45, 0.45, 0.45) });
}

function pageTwoDocxTable(
  valuation: MakerValuation,
  borders: { style: "single"; size: number; color: string },
  cellMargins: { top: number; bottom: number; left: number; right: number },
): Table {
  const cellBorders = { top: borders, bottom: borders, left: borders, right: borders };
  const rows = pageTwoRows(valuation).map((row) => {
    const cells = row.section
      ? [new TableCell({ columnSpan: 3, margins: cellMargins, borders: cellBorders, shading: { type: ShadingType.CLEAR, fill: "EDEDED" }, children: [new Paragraph({ children: [new TextRun({ text: row.description, bold: true, size: 24, font: "Arial" })] })] })]
      : [
          new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.number ?? "", size: 24, font: "Arial" })] })] }),
          new TableCell({ width: { size: 52, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.description, bold: row.descriptionBold ?? false, size: 24, font: "Arial" })] })] }),
          new TableCell({ width: { size: 40, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: row.placeholder ? [new TextRun({ text: row.value ?? "", size: 24, bold: true, color: "C00000", font: "Arial" })] : textRunsWithBreaks(row.value ?? "", 24) })] }),
        ];
    return new TableRow({ cantSplit: true, children: cells });
  });
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: borders, bottom: borders, left: borders, right: borders, insideHorizontal: borders, insideVertical: borders }, rows });
}

function pageThreeRows(valuation: MakerValuation): PageTwoRow[] {
  return [
    { number: "8.", description: "City / Town", value: value(valuation.location) },
    { description: "Residential Area", value: value(valuation.locality), mergeValueDown: 3 },
    { description: "Commercial Area", mergeValueContinue: true },
    { description: "Industrial Area", mergeValueContinue: true },
    { number: "9.", description: "Classification of area", value: "" },
    { description: "i) High / Middle / Poor", value: value(valuation.classOfLocality1) },
    { description: "ii) Urban / Semi Urban / Rural", value: value(valuation.classOfLocality2) },
    { number: "10.", description: "Coming under Corporation limit / Village Panchayat / Municipality/CIDCO", value: value(valuation.municipalCorporation) },
    { number: "11.", description: "If leasehold, the name of lessee, nature of lease, dates of commencement and termination of lease and terms of renewal of lease.", value: value(valuation.typeOfLand) },
    { number: "12.", description: "Boundaries of the property", value: "As per the approved plan" },
    { description: "North", value: value(valuation.boundaryApprovedNorth) },
    { description: "South", value: value(valuation.boundaryApprovedSouth) },
    { description: "East", value: value(valuation.boundaryApprovedEast) },
    { description: "West", value: value(valuation.boundaryApprovedWest) },
    { number: "13.", description: "Boundaries of the site", boundarySite: { deed: "A", actuals: "B", header: "columns" } },
    { description: "", boundarySite: { deed: "As per the Deed", actuals: "As per the Actuals", header: "labels" } },
    { description: "North", boundarySite: { deed: value(valuation.boundarySiteNorth), actuals: value(valuation.boundaryPropertyNorth) } },
    { description: "South", boundarySite: { deed: value(valuation.boundarySiteSouth), actuals: value(valuation.boundaryPropertySouth) } },
    { description: "East", boundarySite: { deed: value(valuation.boundarySiteEast), actuals: value(valuation.boundaryPropertyEast) } },
    { description: "West", boundarySite: { deed: value(valuation.boundarySiteWest), actuals: value(valuation.boundaryPropertyWest) } },
    { number: "14.", description: "Extent of the site", labeledValue: [
      ["Physical Measured Area: ", `${formattedNumber(valuation.physicalMeasuredArea)} Sq.Ft.${valuation.physicalMeasuredAreaBasis ? ` ${valuation.physicalMeasuredAreaBasis}` : ""}`],
      ["Documented Area: ", `${formattedNumber(valuation.documentedArea)} Sq.Ft.${valuation.documentedAreaBasis ? ` ${valuation.documentedAreaBasis}` : ""}`],
      ["Approved Plan Area: ", `${formattedNumber(valuation.approvedPlanArea)} Sq.Ft.${valuation.approvedPlanAreaBasis ? ` ${valuation.approvedPlanAreaBasis}` : ""}`],
      ["Built Up Area: ", `${formattedNumber(valuation.builtUpArea)} Sq.Ft.${valuation.builtUpAreaBasis ? ` ${valuation.builtUpAreaBasis}` : ""}`],
      ["Adopted Area: ", `${formattedNumber(valuation.adoptedArea)} Sq.Ft.${valuation.adoptedAreaBasis ? ` ${valuation.adoptedAreaBasis}` : ""}`],
    ] },
    { number: "15.", description: "Latitude, Longitude and Coordinates of the site", value: `Latitude: ${value(valuation.latitude)}\nLongitude: ${value(valuation.longitude)}` },
    { number: "16.", description: "Extent of the site considered for valuation", value: `Adopted Area: ${value(valuation.adoptedArea)} Sq.Ft.` },
    { number: "17.", description: "Whether occupied by the owner / tenant? If occupied by tenant, since how long? Rent received per month.", value: value(valuation.occupancy) },
    { description: "II.   APARTMENT BUILDING", section: true },
    { number: "1.", description: "Nature of the Apartment", value: `${value(valuation.configurationInShort)}\n${value(valuation.typeOfProperty)}${valuation.configurationFullDescription && valuation.configurationFullDescription !== "NA" && valuation.configurationFullDescription !== EM_DASH ? `: ${valuation.configurationFullDescription}` : ""}` },
    ...(valuation.location ? [{ number: "2.", description: "Location", value: value(valuation.location) }] : []),
    ...(valuation.ctsNo ? [{ description: "C.T.S. No.", value: plotCtsSno(valuation) }] : []),
    ...(valuation.blockNo ? [{ description: "Block No.", value: value(valuation.blockNo) }] : []),
    ...(valuation.wardNo ? [{ description: "Ward No.", value: value(valuation.wardNo) }] : []),
    ...(valuation.village ? [{ description: "Village / Municipality / Corporation / CIDCO", value: value(valuation.village) }] : []),
    { description: "Door No., Street or Road (Pin Code)", value: address(valuation) },
    ...(valuation.location ? [{ number: "3.", description: "Description of the locality Residential / Commercial /Mixed", value: value(valuation.location) }] : []),
  ];
}

function pageFourRows(valuation: MakerValuation): PageTwoRow[] {
  return [
    { number: "4.", description: "Year of Construction", value: value(valuation.yearOfConstruction) },
    { description: "Age of building", value: `${value(valuation.ageOfBuilding)} Years` },
    { description: "Residual Life of Building", value: `${value(valuation.residualLife)} Years (Subjected to periodic maintenance)` },
    { number: "5.", description: "Numbers of Floors", value: value(valuation.nosOfFloor) },
    { number: "6.", description: "Type of Structure", value: value(valuation.typeOfStructure) },
    { number: "7.", description: "Number of Dwelling units in the building", value: value(valuation.nosOfUnitPerFloor) },
    { number: "8.", description: "Quality of Construction", value: value(valuation.qualityOfConstruction) },
    { number: "9.", description: "Appearance of the Building", value: value(valuation.appearance) },
    { number: "10.", description: "Maintenance of Building", value: value(valuation.maintenance) },
    { number: "11.", description: "Facilities Available", value: "" },
    { description: "Lift", value: value(valuation.nosOfLifts) },
    { description: "Protected Water Supply", value: value(valuation.protectedWaterSupply) },
    { description: "Underground Sewerage", value: value(valuation.undergroundSewerage) },
    { description: "Car Parking – Open/Covered", value: `${value(valuation.nosOfParking)} / ${value(valuation.openCoveredParking)}` },
    { description: "Does Compound wall exist?", value: value(valuation.compoundWall) },
    { description: "Is pavement laid around the Building", value: value(valuation.pavementLaidAroundBuilding) },
    { description: "III.   FLAT", section: true },
    ...(valuation.locatedOnFloor ? [{ number: "1.", description: "The floor on which the flat is situated", value: `${value(valuation.locatedOnFloor)} Floor` }] : []),
    ...(valuation.flatNo ? [{ number: "2.", description: "Door No. of the flat", value: `Flat No. ${value(valuation.flatNo)}` }] : []),
    { number: "3.", description: "Specifications of the flat", value: "" },
    { description: "Roof", value: value(valuation.typeOfStructure) },
    { description: "Flooring", value: value(valuation.flooring) },
    { description: "Doors", value: value(valuation.doors) },
    { description: "Windows", value: value(valuation.windows) },
    { description: "Fittings", value: value(valuation.fittings) },
    { description: "Finishing", value: value(valuation.finishing) },
    { number: "4.", description: "House Tax", value: "", descriptionBold: true },
    { description: "Assessment No.", value: value(valuation.assessmentNo) },
    { description: "Tax Paid in the name of", value: value(valuation.taxPaidInNameOf) },
    { description: "Tax Amount", value: money(valuation.taxAmount) },
    { number: "5.", description: "Electricity Service Connection No.", value: value(valuation.electricityServiceConnectionNo) },
    { description: "Meter Card is in the name of", value: `${value(valuation.meterCardInNameOf)}\nDate: ${value(valuation.meterCardDated)}` },
    { number: "6.", description: "How is the Maintenance of the flat", value: value(valuation.maintenance) },
    { number: "7.", description: "Sale Deed executed in the name of", value: value(valuation.nameOfOwner) },
    { number: "8.", description: "What is the undivided area of land as per sale Deed?", value: value(valuation.undividedAreaOfLand?.trim().toLowerCase() === "india" ? "NA" : valuation.undividedAreaOfLand) },
    { number: "9.", description: "What is the plinth area of the flat?", value: `Adopted Area: ${value(valuation.adoptedArea)} Sq.Ft.${valuation.adoptedAreaBasis ? ` ${valuation.adoptedAreaBasis}` : ""}` },
    { number: "10.", description: "What is the floor space index (app.)", value: value(valuation.floorSpaceIndex) },
    { number: "11.", description: "What is the carpet area of the flat?", value: `Physical Measured Area: ${formattedNumber(valuation.physicalMeasuredArea)} Sq.Ft.${valuation.physicalMeasuredAreaBasis ? ` ${valuation.physicalMeasuredAreaBasis}` : ""}\nDocumented Area: ${formattedNumber(valuation.documentedArea)} Sq.Ft.${valuation.documentedAreaBasis ? ` ${valuation.documentedAreaBasis}` : ""}` },
    { number: "12.", description: "Is it Posh / class/Medium/ Ordinary?", value: value(valuation.classOfLocality3) },
    { number: "13.", description: "Is it being used for Residential or Commercial purpose?", value: value(valuation.typeOfProperty) },
    { number: "14.", description: "Is it Owner-occupied or let out?", value: value(valuation.occupancy) },
  ];
}

function renderStructuredPage(
  document: PDFDocument,
  regular: PDFFont,
  bold: PDFFont,
  rows: PageTwoRow[],
  pageNumber: number,
): void {
  let page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const black = rgb(0.08, 0.08, 0.08);
  const tableX = 70;
  const numberWidth = 28;
  const descriptionWidth = 235;
  const valueWidth = PAGE_WIDTH - tableX * 2 - numberWidth - descriptionWidth;
  const fontSize = 11;
  const lineHeight = 13;
  const padding = 2;
  let y = PAGE_HEIGHT - 58;
  const title = "VALUATION REPORT";
  page.drawText(title, { x: (PAGE_WIDTH - bold.widthOfTextAtSize(title, 10)) / 2, y, size: 10, font: bold, color: black });
  y -= 18;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]!;
    if (row.boundarySite?.header === "columns") {
      const boundaryRows = rows.slice(rowIndex, rowIndex + 6);
      const boundaryHeight = boundaryRows.reduce((total, boundaryRow) => {
        const boundaryDescriptionLines = wrap(boundaryRow.description, regular, fontSize, descriptionWidth - padding * 2);
        const boundaryDeedLines = wrap(boundaryRow.boundarySite?.deed ?? "", regular, fontSize, valueWidth / 2 - padding * 2);
        const boundaryActualLines = wrap(boundaryRow.boundarySite?.actuals ?? "", regular, fontSize, valueWidth / 2 - padding * 2);
        return total + Math.max(boundaryDescriptionLines.length, boundaryDeedLines.length, boundaryActualLines.length, 1) * lineHeight + padding * 2;
      }, 0);
      if (y - boundaryHeight < 42) {
        page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - 58;
        page.drawText(title, { x: (PAGE_WIDTH - bold.widthOfTextAtSize(title, 10)) / 2, y, size: 10, font: bold, color: black });
        y -= 18;
      }
    }
    const descriptionLines = wrap(row.description, regular, fontSize, descriptionWidth - padding * 2);
    const valueLines = wrap(row.value ?? "", regular, fontSize, valueWidth - padding * 2);
    const boundaryDeedLines = row.boundarySite ? wrap(row.boundarySite.deed ?? "", regular, fontSize, valueWidth / 2 - padding * 2) : [];
    const boundaryActualLines = row.boundarySite ? wrap(row.boundarySite.actuals ?? "", regular, fontSize, valueWidth / 2 - padding * 2) : [];
    const height = row.section ? lineHeight + padding * 2 : Math.max(descriptionLines.length, valueLines.length, boundaryDeedLines.length, boundaryActualLines.length, 1) * lineHeight + padding * 2;
    if (y - height < 42) break;
    page.drawRectangle({ x: tableX, y: y - height, width: PAGE_WIDTH - tableX * 2, height, borderColor: black, borderWidth: 0.45 });
    if (row.section) {
      page.drawLine({ start: { x: tableX + numberWidth, y }, end: { x: tableX + numberWidth, y: y - height }, thickness: 0.45, color: black });
      page.drawText(row.sectionNumber ?? "", { x: tableX + 8, y: y - padding - fontSize, size: fontSize, font: bold, color: black });
      page.drawText(row.description, { x: tableX + numberWidth + padding, y: y - padding - fontSize, size: fontSize, font: bold, color: black });
    } else {
      page.drawLine({ start: { x: tableX + numberWidth, y }, end: { x: tableX + numberWidth, y: y - height }, thickness: 0.45, color: black });
      // For mergeValueContinue rows, draw the description divider line but erase the right border of the previous row
      // so the value area appears merged. We skip drawing the description→value divider on continuation rows.
      if (!row.mergeValueContinue) {
        page.drawLine({ start: { x: tableX + numberWidth + descriptionWidth, y }, end: { x: tableX + numberWidth + descriptionWidth, y: y - height }, thickness: 0.45, color: black });
      } else {
        // Erase the top border line of the value column for this continuation row to visually merge with above.
        page.drawLine({ start: { x: tableX + numberWidth + descriptionWidth, y }, end: { x: PAGE_WIDTH - tableX, y }, thickness: 0.6, color: rgb(1, 1, 1) });
        // Redraw only the description side of the divider (left of value area) to close the description column
        page.drawLine({ start: { x: tableX + numberWidth + descriptionWidth, y }, end: { x: tableX + numberWidth + descriptionWidth, y: y - height }, thickness: 0.45, color: black });
      }
      if (row.boundarySite) page.drawLine({ start: { x: tableX + numberWidth + descriptionWidth + valueWidth / 2, y }, end: { x: tableX + numberWidth + descriptionWidth + valueWidth / 2, y: y - height }, thickness: 0.45, color: black });
      if (row.number) page.drawText(row.number, { x: tableX + 8, y: y - padding - fontSize, size: fontSize, font: regular, color: black });
      descriptionLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: row.descriptionBold ? bold : regular, color: black }));
      if (row.boundarySite) {
        boundaryDeedLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + descriptionWidth + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: row.boundarySite?.header ? bold : regular, color: black }));
        boundaryActualLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + descriptionWidth + valueWidth / 2 + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: row.boundarySite?.header ? bold : regular, color: black }));
      } else if (!row.mergeValueContinue) {
        if (row.mergeValueDown && row.mergeValueDown > 1) {
          // Draw value centered vertically across the merged group of rows
          const mergeCount = row.mergeValueDown;
          const mergeRows = rows.slice(rowIndex, rowIndex + mergeCount);
          const totalMergeHeight = mergeRows.reduce((acc, mr) => {
            const dl = wrap(mr.description, regular, fontSize, descriptionWidth - padding * 2);
            return acc + Math.max(dl.length, 1) * lineHeight + padding * 2;
          }, 0);
          const valueCenterY = y - totalMergeHeight / 2 + (valueLines.length * lineHeight) / 2 - fontSize;
          valueLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + descriptionWidth + padding, y: valueCenterY - index * lineHeight, size: fontSize, font: regular, color: black }));
        } else {
          valueLines.forEach((line, index) => page.drawText(line, { x: tableX + numberWidth + descriptionWidth + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: row.placeholder ? bold : regular, color: row.placeholder ? rgb(0.8, 0, 0) : black }));
        }
      }
    }
    y -= height;
  }
  page.drawText("JBA Consulting & Advisory Services LLP", { x: PAGE_WIDTH - 70 - regular.widthOfTextAtSize("JBA Consulting & Advisory Services LLP", 7), y: 18, size: 7, font: regular, color: rgb(0.45, 0.45, 0.45) });
}

function structuredDocxTable(
  rows: PageTwoRow[],
  borders: { style: "single"; size: number; color: string },
  cellMargins: { top: number; bottom: number; left: number; right: number },
): Table {
  const cellBorders = { top: borders, bottom: borders, left: borders, right: borders };
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: borders, bottom: borders, left: borders, right: borders, insideHorizontal: borders, insideVertical: borders }, rows: rows.map((row) => {
    if (row.section) return new TableRow({ cantSplit: true, children: [new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.sectionNumber ?? "", bold: true, size: 23, font: "Arial" })] })] }), new TableCell({ columnSpan: 3, margins: cellMargins, borders: cellBorders, shading: { type: ShadingType.CLEAR, fill: "EDEDED" }, children: [new Paragraph({ children: [new TextRun({ text: row.description, bold: true, size: 23, font: "Arial" })] })] })] });
    if (row.boundarySite) return new TableRow({ cantSplit: true, children: [
      new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.number ?? "", size: 23, font: "Arial" })] })] }),
      new TableCell({ width: { size: 52, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ keepNext: Boolean(row.boundarySite), children: textRunsWithBreaks(row.description, 23) })] }),
      new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ keepNext: Boolean(row.boundarySite), children: [new TextRun({ text: row.boundarySite.deed ?? "", bold: Boolean(row.boundarySite.header), size: 23, font: "Arial" })] })] }),
      new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ keepNext: Boolean(row.boundarySite), children: [new TextRun({ text: row.boundarySite.actuals ?? "", bold: Boolean(row.boundarySite.header), size: 23, font: "Arial" })] })] }),
    ] });
    // mergeValueContinue: value cell is a vertical merge continuation (empty, merged with the row above)
    if (row.mergeValueContinue) return new TableRow({ cantSplit: true, children: [
      new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: "", size: 23, font: "Arial" })] })] }),
      new TableCell({ width: { size: 52, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: textRunsWithBreaks(row.description, 23) })] }),
      new TableCell({ columnSpan: 2, width: { size: 40, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, verticalMerge: VerticalMergeType.CONTINUE, children: [new Paragraph({ children: [] })] }),
    ] });
    return new TableRow({ cantSplit: true, children: [
      new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.number ?? "", size: 23, font: "Arial" })] })] }),
      new TableCell({ width: { size: 52, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ keepNext: Boolean(row.boundarySite), children: textRunsWithBreaks(row.description, 23) })] }),
      new TableCell({ columnSpan: 2, width: { size: 40, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, ...(row.mergeValueDown && row.mergeValueDown > 1 ? { verticalMerge: VerticalMergeType.RESTART } : {}), children: row.labeledValue ? row.labeledValue.map(([label, val]) => new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 23, font: "Arial" }), new TextRun({ text: val, size: 23, font: "Arial" })] })) : [new Paragraph({ children: row.placeholder ? [new TextRun({ text: row.value ?? "", size: 23, bold: true, color: "C00000", font: "Arial" })] : textRunsWithBreaks(row.value ?? "", 23) })] }),
    ] });
  }) });
}

function pageFiveRows(valuation: MakerValuation): PageTwoRow[] {
  return [
    { description: "IV.   MARKETABILITY", section: true },
    { number: "1.", description: "How is the marketability", value: value(valuation.marketability) },
    { number: "2.", description: "What are the factors favoring for an extra potential value?", value: value(valuation.positiveFactors) },
    { number: "3.", description: "Any negative factors are observed which affect the market value in general?", value: value(valuation.negativeFactors) },
    { description: "V.   RATE", section: true },
    { number: "1.", description: "After analyzing the comparable sale instances, what is the composite rate for similar flat with same specifications in the adjoining locality? (Along with details of reference of at least two latest deals/transactions with respect to adjacent properties in the areas)", value: `Prevailing rate of flats in the locality is ${value(valuation.rateRange!)} Per Sq. ft. on BUA` },
    { number: "2.", description: "Assuming it is a new construction, what is the adopted basic composite rate of the flat under valuation after comparing with the specifications and other factors with the flat under comparison (give details).", value: `${rate(valuation.adoptedRate)} Per Sq. ft. on BUA` },
    { number: "3.", description: "Break-up for the rate", value: "" },
    { description: "i) Building", value: rate(valuation.buildingRate) },
    { description: "ii) Land", value: rate(valuation.landRate) },
    { number: "4.", description: "Guideline rate obtained from registrar office (evidence thereof to be enclosed)", value: `${rate(valuation.govtReadyReckonerRatePerSqMtr)} Per Sq. mtr.\n${rate(valuation.govtReadyReckonerRatePerSqFt)} Per Sq. ft.` },
    { number: "VI.", description: "COMPOSITE RATE ADOPTED AFTER DEPRECIATION", section: true, sectionNumber: "VI." },
    { number: "a.", description: "Depreciated building rate", value: rate(valuation.buildingRate) },
    { description: "Replacement cost / Insurance Value of Flat with Services / Insurance Value (v (3) ii)", value: `Rs. ${value(valuation.insuranceValue)} /-` },
    { description: "Age of the building", value: `${value(valuation.ageOfBuilding)} Years` },
    { description: "Life of the building estimated", value: `${value(valuation.residualLife)} Years (Subject to proper maintenance)` },
    { description: "Actual works completed", value: `${value(valuation.actualWorksCompleted)}%` },
    { description: "Depreciation percentage assuming salvage value as 15% say", value: `${value(valuation.depreciationPercentage)}%` },
    { description: "Depreciated Ratio of the building", value: "N.A." },
    { number: "b.", description: "Total composite rate arrived for valuation", value: "" },
    { description: "Depreciated building rate (V (a))", value: rate(valuation.buildingRate) },
    { description: "Rate for Land and other V (3) ii", value: rate(valuation.landRate) },
    { description: "Total Composite Rate", value: `${rate(valuation.adoptedRate)} Per Sq. ft. on BUA` },
  ];
}

type AnnexureRow = { number: string; particulars: string; comment: string };

function annexureRows(valuation: MakerValuation): AnnexureRow[] {
  return [
    { number: "1", particulars: "background information of the asset being valued;", comment: `The property under consideration is Owned by ${value(valuation.nameOfOwner)}` },
    { number: "2", particulars: "purpose of valuation and appointing authority", comment: `As per the request from ${value(valuation.bankName)} (${value(valuation.branch)}) Branch, to assess fair market value of the property for Bank purpose.` },
    { number: "3", particulars: "identity of the valuer and any other experts involved in the valuation;", comment: `Reg. Valuer - Er. Jasmin A. Bhatt\nName of Engineer - ${value(valuation.engineerName)}\nName of Processing Officer - ${value(valuation.processingOfficerName)}` },
    { number: "4", particulars: "disclosure of valuer interest or conflict, if any;", comment: "We have no interest, either direct or indirect, in the property valued. Further, to state that we do not have relation or any connection with property owner / applicant directly or indirectly." },
    { number: "5", particulars: "date of appointment, valuation date and date of report;", comment: `Date of Appointment - ${reportDate(valuation.dateOfInspection)}\nInspection Date - ${reportDate(valuation.dateOfInspection)}\nValuation Date - ${reportDate(valuation.dateOfValuation)}` },
    { number: "6", particulars: "inspections and/or investigations undertaken;", comment: `Physical inspection done on ${reportDate(valuation.dateOfInspection)}` },
    { number: "7", particulars: "nature and sources of the information used or relied upon;", comment: "Market survey at the time of site visit / Online Price Indicators on real estate portals / Enquiries with Real estate agents / Ready Reckoner rates / Circle rates / Online Search for Registered Transactions" },
    { number: "8", particulars: "procedures adopted in carrying out the valuation and valuation standards followed;", comment: "Sales Comparison Method" },
    { number: "9", particulars: "restrictions on use of the report, if any;", comment: "Our Valuation is only for the use of the party to whom it is addressed and no responsibility is accepted to any third party for the whole or any part of its contents. The said report will not hold good / should not be used for any court / legal matters." },
    { number: "10", particulars: "major factors that were taken into account during the valuation;", comment: "Current Market conditions, demand and supply position, location, upswing in real estate prices, sustained demand for Residential flat, all round development of Industrial, commercial and residential application in the locality etc." },
    { number: "12", particulars: "Caveats, limitations and disclaimers to the extent they explain or elucidate the limitations faced by valuer, which shall not be for the purpose of implying responsibility for the valuation report.", comment: "Attached" },
  ];
}

function annexureParagraphs(valuation: MakerValuation): string[] {
  return [
    "I hereby declare that",
    `a) The information furnished in my valuation report dated ${reportDate(valuation.dateOfValuation)} is true and correct to the best of my knowledge and belief and I have made an impartial and true valuation of the property.`,
    "b) I have no direct or indirect interest in the property valued;",
    `c) I have personally inspected the property on ${reportDate(valuation.dateOfInspection)}. The work is not subcontracted to any other valuer and carried out by myself.`,
    "d) I have not been convicted of any offence and sentenced to a term of imprisonment;",
    "e) I have not been found guilty of misconduct in my professional capacity.",
    "f) I have read the IBA Circular No. LEGAL/CIR/9229 dated 10.04.2014 on Creation of Portal/Central Registry for Collecting and Disseminating Details of Recalcitrant Chartered Accountants, Advocates and Valuers and understand that same is adopted by the Bank and agree to be bound by the same",
    "g) I have read the International Valuation Standards (IVS) and the report submitted to the Bank for the respective asset class is in conformity to the Standards as enshrined for valuation in the IVS in General Standards and Standards as applicable.",
    "h) I abide by the Model Code of Conduct for employment of valuer in the Bank.",
    "i) I am registered under Section 34AB of the Wealth Tax Act, 1957.",
    "j) I am the proprietor / partner / authorized official of the firm / company, who is competent to sign this valuation report.",
    "k) Further, I hereby provide the following information.",
    "l) I/we have inspected and valued the right property.",
  ];
}

function renderDetailsOfValuationPdf(document: PDFDocument, regular: PDFFont, bold: PDFFont, valuation: MakerValuation): void {
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const black = rgb(0.08, 0.08, 0.08);
  const x = 36;
  const widths = [34, 166, 100, 100, 129];
  const headers = ["Sr. No.", "Description", "Built up Area Sq. ft.", "Rate per unit Rs.", "Estimated Value Rs."];
  const rows = [
    ["A.", "Market Value of the flat", formattedNumber(valuation.adoptedArea), rate(valuation.adoptedRate)],
    ["B.", "Car Parking", formattedNumber(valuation.nosOfParking), ""],
    ["", "Total / Fair Market Value", "", "", money(valuation.fairMarketValue)],
    ["1.", `Fair Market Value of the Property 100%`, "", "", money(valuation.fairMarketValue)],
    ["2.", `Realizable Value of the Property (${value(valuation.realizableValuePercent || "95")}%)`, "", "", money(valuation.realizableValue)],
    ["3.", `Distress Value of the Property (${value(valuation.distressValuePercent || "80")}%)`, "", "", money(valuation.distressValue)],
    ...(() => {
      const pct = parseFloat(String(valuation.actualWorksCompleted ?? "100").replace(/,/g, ""));
      if (!isFinite(pct) || pct >= 100) return [];
      const fmv = Math.round((Number(String(valuation.fairMarketValue ?? "0").replace(/,/g, "")) * pct) / 100);
      const rlPct = parseFloat(String(valuation.realizableValuePercent || "95"));
      const dsPct = parseFloat(String(valuation.distressValuePercent || "80"));
      const rl = Math.round((fmv * rlPct) / 100);
      const ds = Math.round((fmv * dsPct) / 100);
      return [
        ["4.", `Fair Market Value of the Property ${pct}% completion`, "", "", money(fmv)],
        ["5.", `Realizable Value of the Property (${isFinite(rlPct) ? rlPct.toFixed(2) : "95.00"}% of ${pct}% completion)`, "", "", money(rl)],
        ["6.", `Distress Value of the Property (${isFinite(dsPct) ? dsPct.toFixed(2) : "80.00"}% of ${pct}% completion)`, "", "", money(ds)],
      ];
    })(),
    ["", "Govt. Value", "", "", money(valuation.govtValue)],
    ["", "Rental Value", "", "", `Approx. ${formattedNumber(valuation.rentRangePerMonth)} /- per month`],
    ["", "Insurance Value", "Area in Sq. Ft.\n(Built up)", "Rate per\nSq. Ft.", "Amount in Rs."],
    ["", `Flat on ${value(valuation.locatedOnFloor)} Floor`, formattedNumber(valuation.adoptedArea), rate(valuation.buildingRate), money(valuation.insuranceValue)],
  ];
  let y = PAGE_HEIGHT - 70;
  page.drawText("Details of Valuation", { x, y, size: 14, font: bold, color: black }); y -= 18;
  const drawRow = (cells: string[], heights: number, header = false) => {
    let cursor = x;
    cells.forEach((cell, index) => { page.drawRectangle({ x: cursor, y: y - heights, width: widths[index]!, height: heights, borderColor: black, borderWidth: 0.45 }); const lines = wrap(cell, header || index === 1 ? bold : regular, 9, widths[index]! - 8); lines.forEach((line, lineIndex) => page.drawText(line, { x: cursor + 4, y: y - 11 - lineIndex * 10, size: 9, font: header || index === 1 ? bold : regular, color: black })); cursor += widths[index]!; }); y -= heights;
  };
  drawRow(headers, 34, true);
  rows.forEach((row) => drawRow(row, Math.max(24, ...row.map((cell, index) => wrap(cell, index === 1 ? bold : regular, 9, widths[index]! - 8).length * 10 + 8))));
  page.drawText("Remarks:-", { x, y: y - 20, size: 12, font: bold, color: black });
  page.drawText(value(valuation.remarks), { x: x + 40, y: y - 20, size: 10, font: regular, color: black });
}

function renderAnnexurePdf(document: PDFDocument, regular: PDFFont, bold: PDFFont, valuation: MakerValuation): void {
  const black = rgb(0.08, 0.08, 0.08);
  const red = rgb(0.8, 0, 0);
  const tableX = 70;
  const tableWidth = PAGE_WIDTH - tableX * 2;
  const colWidths: [number, number, number] = [30, 205, tableWidth - 235];
  const fontSize = 9;
  const lineHeight = 10.5;
  const padding = 4;
  let page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - 70;

  const newPage = () => {
    page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - 70;
  };

  const drawRow = (row: AnnexureRow) => {
    const leftLines = wrap(row.particulars, regular, fontSize, colWidths[1] - padding * 2);
    const rightLines = wrap(row.comment, regular, fontSize, colWidths[2] - padding * 2);
    const height = Math.max(leftLines.length, rightLines.length, 1) * lineHeight + padding * 2;
    if (y - height < 55) newPage();
    page.drawRectangle({ x: tableX, y: y - height, width: tableWidth, height, borderColor: black, borderWidth: 0.45 });
    page.drawLine({ start: { x: tableX + colWidths[0], y }, end: { x: tableX + colWidths[0], y: y - height }, thickness: 0.45, color: black });
    page.drawLine({ start: { x: tableX + colWidths[0] + colWidths[1], y }, end: { x: tableX + colWidths[0] + colWidths[1], y: y - height }, thickness: 0.45, color: black });
    page.drawText(row.number, { x: tableX + 8, y: y - padding - fontSize, size: fontSize, font: regular, color: black });
    leftLines.forEach((line, index) => page.drawText(line, { x: tableX + colWidths[0] + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: regular, color: black }));
    rightLines.forEach((line, index) => page.drawText(line, { x: tableX + colWidths[0] + colWidths[1] + padding, y: y - padding - fontSize - index * lineHeight, size: fontSize, font: regular, color: black }));
    y -= height;
  };

  const heading = "Annexure A";
  page.drawText(heading, { x: (PAGE_WIDTH - bold.widthOfTextAtSize(heading, 11)) / 2, y, size: 11, font: bold, color: black });
  y -= 15;
  const subheading = "DECLARATION FROM VALUERS";
  page.drawText(subheading, { x: (PAGE_WIDTH - bold.widthOfTextAtSize(subheading, 11)) / 2, y, size: 11, font: bold, color: black });
  y -= 22;
  for (const paragraph of annexureParagraphs(valuation)) {
    const lines = wrap(paragraph, regular, 9, PAGE_WIDTH - 120);
    for (const line of lines) {
      if (y < 55) newPage();
      page.drawText(line, { x: 70, y, size: 9, font: regular, color: black });
      y -= 10;
    }
    y -= 3;
  }

  y -= 5;
  for (const row of annexureRows(valuation)) drawRow(row);

  if (y < 175) newPage();
  y -= 25;
  page.drawText(`Date: ${reportDate(valuation.dateOfValuation)}`, { x: 70, y, size: 9, font: bold, color: red });
  page.drawText("Place: Mumbai", { x: 70, y: y - 14, size: 9, font: bold, color: black });
  page.drawText("JBA Consulting & Advisory Services LLP", { x: 350, y, size: 9, font: regular, color: black });
  page.drawText("Authorised Signature", { x: 400, y: y - 50, size: 9, font: bold, color: black });
  page.drawText("(Approved panel valuer)", { x: 395, y: y - 64, size: 8, font: regular, color: black });
  page.drawText(`The undersigned has inspected the property detailed in the Valuation Report dated ${reportDate(valuation.dateOfValuation)}. We are satisfied that the fair and reasonable market value of the property is ${money(valuation.marketValue)}.`, { x: 70, y: y - 108, size: 9, font: bold, color: black });
  page.drawText(`(In words: )`, { x: 70, y: y - 124, size: 9, font: bold, color: black });
}

function renderPropertyPhotosPage(document: PDFDocument, regular: PDFFont, bold: PDFFont): void {
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const title = "Property Photos";
  page.drawText(title, {
    x: (PAGE_WIDTH - bold.widthOfTextAtSize(title, 24)) / 2,
    y: PAGE_HEIGHT - 90,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.08, 0.08),
  });
  page.drawText("JBA Consulting & Advisory Services LLP", {
    x: 255,
    y: 28,
    size: 7,
    font: regular,
    color: rgb(0.45, 0.45, 0.45),
  });
}

function addDynamicPageNumbers(document: PDFDocument, regular: PDFFont): void {
  const pages = document.getPages();
  pages.forEach((page, index) => {
    page.drawText(`Page ${index + 1} of ${pages.length}`, {
      x: 54,
      y: 28,
      size: 7,
      font: regular,
      color: rgb(0.08, 0.08, 0.08),
    });
  });
}

function annexureDocxTable(
  valuation: MakerValuation,
  borders: { style: "single"; size: number; color: string },
  cellMargins: { top: number; bottom: number; left: number; right: number },
): Table {
  const cellBorders = { top: borders, bottom: borders, left: borders, right: borders };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: borders, bottom: borders, left: borders, right: borders, insideHorizontal: borders, insideVertical: borders },
    rows: annexureRows(valuation).map((row) => new TableRow({ cantSplit: true, children: [
      new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: [new TextRun({ text: row.number, size: 23, font: "Arial" })] })] }),
      new TableCell({ width: { size: 42, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: textRunsWithBreaks(row.particulars, 23) })] }),
      new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, margins: cellMargins, borders: cellBorders, children: [new Paragraph({ children: emphasizedTextRuns(row.comment, annexureMappedValues(valuation, row.number), 23) })] }),
    ] })),
  });
}

function emphasizedTextRuns(text: string, values: string[], size: number): TextRun[] {
  const targets = values.filter((item) => item && item !== EM_DASH);
  return text.split(/\r?\n/).flatMap((line, lineIndex) => {
    const runs: TextRun[] = [];
    let cursor = 0;
    while (cursor < line.length) {
      let matchIndex = line.length;
      let matchValue = "";
      for (const target of targets) {
        const index = line.indexOf(target, cursor);
        if (index >= 0 && index < matchIndex) {
          matchIndex = index;
          matchValue = target;
        }
      }
      if (!matchValue) {
        runs.push(new TextRun({ text: line.slice(cursor), size, font: "Arial" }));
        break;
      }
      if (matchIndex > cursor) runs.push(new TextRun({ text: line.slice(cursor, matchIndex), size, font: "Arial" }));
      runs.push(new TextRun({ text: matchValue, size, bold: true, font: "Arial" }));
      cursor = matchIndex + matchValue.length;
    }
    if (lineIndex > 0) runs.unshift(new TextRun({ break: 1 }));
    return runs;
  });
}

function annexureMappedValues(valuation: MakerValuation, rowNumber: string): string[] {
  switch (rowNumber) {
    case "1": return [value(valuation.nameOfOwner)];
    case "2": return [value(valuation.bankName), value(valuation.branch)];
    case "3": return [value(valuation.engineerName), value(valuation.processingOfficerName)];
    case "5": return [value(valuation.dateOfValuation), value(valuation.dateOfInspection)];
    case "6": return [value(valuation.dateOfInspection)];
    default: return [];
  }
}
