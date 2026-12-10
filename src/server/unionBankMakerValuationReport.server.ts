import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  ImageRun,
  PageBreak,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalMergeType,
  WidthType,
} from "docx";
import { LOGO_BASE64 } from "@/server/logoBase64";
import type { MakerValuation } from "@/types";

const NA = "N.A.";

function display(input: unknown): string {
  const text = input == null ? "" : String(input).trim();
  return text || NA;
}

function displayDate(input: unknown): string {
  const text = display(input);
  if (text === NA) return text;
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : text;
}

function address(v: MakerValuation): string {
  return [
    v.flatNo && `Flat No. ${v.flatNo}`,
    v.locatedOnFloor && `${v.locatedOnFloor} Floor`,
    v.wing && `Wing ${v.wing}`,
    v.buildingName,
    v.landmark,
    v.roadNameArea,
    v.plotNo && `Plot No. ${v.plotNo}`,
    v.ctsNo && `C.T.S No. ${v.ctsNo}`,
    v.sNo && `S. No. ${v.sNo}`,
    v.other,
    v.village && `Village ${v.village}`,
    v.location,
    v.taluka && `Taluka ${v.taluka}`,
    v.district && `District ${v.district}`,
    v.pinCode,
  ].filter(Boolean).join(", ") || NA;
}

function paragraph(text: string, options: { bold?: boolean; center?: boolean; size?: number } = {}) {
  return new Paragraph({
    ...(options.center ? { alignment: AlignmentType.CENTER } : {}),
    spacing: { after: 90 },
    children: [new TextRun({ text, ...(options.bold ? { bold: true } : {}), size: options.size ?? 20, font: "Arial" })],
  });
}

function textRuns(text: string, options: { bold?: boolean; size?: number } = {}): TextRun[] {
  return text.split(/\r?\n/).flatMap((line, index) => [
    ...(index > 0 ? [new TextRun({ break: 1 })] : []),
    new TextRun({ text: line, ...(options.bold ? { bold: true } : {}), size: options.size ?? 19, font: "Arial" }),
  ]);
}

const GRID = { number: 7, letter: 7, description: 32, colon: 4, value: 50 } as const;
const GRID_BORDER = { style: BorderStyle.SINGLE, size: 4, color: "666666" } as const;
const GRID_MARGINS = { top: 70, bottom: 70, left: 90, right: 90 };

function gridCell(
  text: string,
  width: number,
  options: { bold?: boolean; span?: number; merge?: typeof VerticalMergeType.RESTART | typeof VerticalMergeType.CONTINUE } = {},
): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    margins: GRID_MARGINS,
    borders: { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER },
    ...(options.span ? { columnSpan: options.span } : {}),
    ...(options.merge ? { verticalMerge: options.merge } : {}),
    children: [new Paragraph({ children: textRuns(text, { ...(options.bold ? { bold: true } : {}), size: 19 }) })],
  });
}

/** Numbered point with a value: number | description (spans letter column) | : | value */
function row(label: string, value: unknown): TableRow {
  const match = label.match(/^(\d+\.)\s*(.*)$/);
  const number = match?.[1] ?? "";
  const description = match?.[2] ?? label;
  return new TableRow({
    cantSplit: true,
    children: [
      gridCell(number, GRID.number),
      gridCell(description, GRID.letter + GRID.description, { span: 2 }),
      gridCell(":", GRID.colon),
      gridCell(display(value), GRID.value),
    ],
  });
}

/** Heading-only point (no value, no colon). */
function headingRow(number: string, text: string): TableRow {
  return new TableRow({
    cantSplit: true,
    children: [
      gridCell(number, GRID.number),
      gridCell(text, GRID.letter + GRID.description + GRID.colon + GRID.value, { span: 4 }),
    ],
  });
}

function sectionRow(text: string): TableRow {
  return new TableRow({
    cantSplit: true,
    children: [
      gridCell("I.", GRID.number, { bold: true }),
      gridCell(text.replace(/^I\.\s*/, ""), 100 - GRID.number, { bold: true, span: 4 }),
    ],
  });
}

/** Lettered sub-points: merged number | letter | description | : | value */
function groupedRows(number: string, entries: Array<[string, unknown]>): TableRow[] {
  return entries.map(([label, value], index) => {
    const labelMatch = label.match(/^([a-z]\))\s*(.*)$/i);
    const letter = labelMatch?.[1] ?? "";
    const description = labelMatch?.[2] ?? label;
    return new TableRow({
      cantSplit: true,
      children: [
        index === 0
          ? gridCell(number, GRID.number, { merge: VerticalMergeType.RESTART })
          : gridCell("", GRID.number, { merge: VerticalMergeType.CONTINUE }),
        gridCell(letter, GRID.letter),
        gridCell(description, GRID.description),
        gridCell(":", GRID.colon),
        gridCell(display(value), GRID.value),
      ],
    });
  });
}
function table(rows: TableRow[]): Table {
  const borders = { style: BorderStyle.SINGLE, size: 4, color: "666666" } as const;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: borders, bottom: borders, left: borders, right: borders, insideHorizontal: borders, insideVertical: borders },
    rows,
  });
}

function documentRows(v: MakerValuation): TableRow[] {
  const pairs = [
    [v.documentsName1, v.documentsDetails1],
    [v.documentsName2, v.documentsDetails2],
    [v.documentsName3, v.documentsDetails3],
    [v.documentsName4, v.documentsDetails4],
    [v.documentsName5, v.documentsDetails5],
    [v.documentsName6, v.documentsDetails6],
  ];
  return pairs.map(([name, details], index) => row(`${String.fromCharCode(97 + index)}) ${display(name)}`, details));
}

export async function generateUnionBankMakerValuationReportDocx(valuation: MakerValuation): Promise<string> {
  const watermarkHeader = new Header({
    children: [new Paragraph({ children: [new ImageRun({
      data: Buffer.from(LOGO_BASE64, "base64"),
      transformation: { width: 147, height: 147 },
      floating: {
        horizontalPosition: { relative: "page", align: "center" },
        verticalPosition: { relative: "page", align: "center" },
        behindDocument: true,
      },
      type: "png",
    })] })],
  });

  const page1 = [
    new Paragraph({ spacing: { after: 1500 }, children: [] }),
    paragraph("VALUATION OF IMMOVABLE PROPERTY", { bold: true, center: true, size: 26 }),
    paragraph(`(${display(valuation.purchaserName)})`, { center: true, size: 21 }),
    paragraph(address(valuation), { center: true, size: 20 }),
    new Paragraph({ spacing: { after: 250 }, children: [] }),
    paragraph("Valuation Done for:", { bold: true, center: true, size: 21 }),
    paragraph(`${display(valuation.bankName)}, ${display(valuation.branch)} Branch.`, { center: true, size: 21 }),
    new Paragraph({ spacing: { after: 500 }, children: [] }),
    paragraph("JBA CONSULTING & ADVISORY SERVICES LLP", { bold: true, center: true, size: 22 }),
    paragraph("(An ISO 9001:2015 Certified Company)", { center: true, size: 19 }),
    paragraph("Mumbai Office: - Office No. 203, Second Floor, A Wing, Preesha Paradise, Natakwala Lane, Near Tahsildar Office, Borivali (West), Mumbai - 400 092.", { center: true, size: 18 }),
    paragraph("Hand Phone : +91 7718043860", { center: true, size: 19 }),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const page2 = [
    paragraph("TO,", { bold: true, size: 21 }),
    paragraph(`${display(valuation.bankName)},`, { size: 21 }),
    paragraph(`${display(valuation.branch)} Branch`, { size: 21 }),
    paragraph("VALUATION REPORT (IN RESPECT OF RESIDENTIAL FLAT)", { bold: true, center: true, size: 22 }),
    paragraph("(To be filled in by the Approved Valuer)", { center: true, size: 19 }),
    paragraph(`REF. NO.  ${display(valuation.refNo)}`, { size: 20 }),
    table([
      sectionRow("I. GENERAL"),
      row("1. Purpose for which the valuation is made", `To ascertain ${display(valuation.purposeOfValuation)} of property for Bank Loan Purpose.`),
      ...groupedRows("2.", [
        ["a) Date of inspection", displayDate(valuation.dateOfInspection)],
        ["b) Date on which the valuation is made", displayDate(valuation.dateOfValuation)],
      ]),
      ...groupedRows("3.", [
        [`a) ${display(valuation.documentsName1)}`, valuation.documentsDetails1],
        ["b) Approved plan / Occupancy certificate", valuation.documentsDetails2],
        [`c) ${display(valuation.documentsName3)}`, valuation.documentsDetails3],
        [`d) ${display(valuation.documentsName4)}`, valuation.documentsDetails4],
        [`e) ${display(valuation.documentsName5)}`, valuation.documentsDetails5],
        [`f) ${display(valuation.documentsName6)}`, valuation.documentsDetails6],
      ]),
      row("4. Name of the owner(s) and his / their address (es) with Phone no. (details of share of each owner in case of joint ownership)", `${display(valuation.nameOfOwner)}\n${display(valuation.address)}`),
      row("5. Brief description of the property", `The subject property is located on ${display(valuation.locatedOnFloor)} Floor in the ${display(valuation.buildingName)} building comprised ${display(valuation.nosOfFloor)} with ${display(valuation.nosOfLifts)} Lift And ${display(valuation.nosOfStaircase)} Staircase.`),
      headingRow("6.", "Location of property"),
      ...groupedRows("", [
        ["a) Plot No. / Survey No.", `${display(valuation.plotNo)}, C.T.S No. ${display(valuation.ctsNo)}, S. No. ${display(valuation.sNo)}`],
        ["b) Door No.", `Flat No. ${display(valuation.flatNo)}`],
        ["c) T. S. No. / Village", `Village ${display(valuation.village)}`],
        ["d) Ward / Taluka", `Taluka ${display(valuation.taluka)}`],
        ["e) Mandal / District", `District ${display(valuation.district)} (Pin Code ${display(valuation.pinCode)})`],
        ["f) Date of issue and validity of layout of approved map / plan / Occupancy Certificate", valuation.documentsDetails2],
        ["g) Approved map / plan issuing authority / OC", valuation.municipalCorporation],
        ["h) Whether genuineness or authenticity of approved map / plan is verified", valuation.genuinenessOrAuthenticity],
        ["i) Any other comments by our empanelled valuers on authentic of approved plan", valuation.anyOtherComments],
      ]),
    ]),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const page3 = [
    paragraph("I. GENERAL", { bold: true, center: true, size: 22 }),
    table([
      row("7. Postal address of the property", address(valuation)),
      row("8. City / Town", valuation.location),
      ...groupedRows("", [
        ["a) Residential Area", valuation.locality],
        ["b) Commercial Area", NA],
        ["c) Industrial Area", NA],
      ]),
      headingRow("9.", "Classification of the area"),
      ...groupedRows("", [
        ["a) High / Middle / Poor", valuation.classOfLocality1],
        ["b) Urban / Semi Urban / Rural", valuation.classOfLocality2],
      ]),
      row("10. Coming under Corporation limit / Village Panchayat / Municipality", valuation.municipalCorporation),
      row("11. Whether covered under any State / Central Govt. enactments", valuation.anyOtherComments),
      headingRow("12.", "Boundaries of the property"),
      ...groupedRows("", [
        ["a) North", valuation.boundaryPropertyNorth],
        ["b) South", valuation.boundaryPropertySouth],
        ["c) East", valuation.boundaryPropertyEast],
        ["d) West", valuation.boundaryPropertyWest],
      ]),
    ]),
  ];

  const doc = new Document({
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 720, bottom: 720, left: 1000, right: 1000 } } },
      headers: { default: watermarkHeader },
      children: [...page1, ...page2, ...page3],
    }],
  });
  return Buffer.from(await Packer.toBuffer(doc)).toString("base64");
}
