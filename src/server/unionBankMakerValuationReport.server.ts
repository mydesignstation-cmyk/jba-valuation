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
  TabStopType,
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
  options: {
    bold?: boolean;
    center?: boolean;
    span?: number;
    merge?: typeof VerticalMergeType.RESTART | typeof VerticalMergeType.CONTINUE;
  } = {},
): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    margins: GRID_MARGINS,
    borders: { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER },
    ...(options.span ? { columnSpan: options.span } : {}),
    ...(options.merge ? { verticalMerge: options.merge } : {}),
    children: [new Paragraph({
      ...(options.center ? { alignment: AlignmentType.CENTER } : {}),
      children: textRuns(text, { ...(options.bold ? { bold: true } : {}), size: 19 }),
    })],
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
      gridCell(text.match(/^([IVX]+\.?)\s/)?.[1] ?? "", GRID.number, { bold: true }),
      gridCell(text.replace(/^[IVX]+\.?\s*/, ""), 100 - GRID.number, { bold: true, span: 4 }),
    ],
  });
}

/** Lettered sub-points: merged number | letter | description | : | value */
function groupedRows(number: string, entries: Array<[string, unknown]>): TableRow[] {
  return entries.map(([label, value], index) => {
    const labelMatch = label.match(/^([a-z]{1,4}\))\s*(.*)$/i);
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
/** Value cell with several paragraphs; each part is [text, bold]. */
function richCell(lines: Array<Array<[string, boolean]>>, width: number): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    margins: GRID_MARGINS,
    borders: { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER },
    children: lines.map((parts) => new Paragraph({
      spacing: { after: 120 },
      children: parts.map(([text, bold]) => new TextRun({ text, ...(bold ? { bold: true } : {}), size: 19, font: "Arial" })),
    })),
  });
}

/** Row with free number text: number | label (spans letter column) | : | value */
function numRow(number: string, label: string, value: string | undefined | TableCell, blank = false, noColon = false): TableRow {
  return new TableRow({
    cantSplit: true,
    children: [
      gridCell(number, GRID.number),
      gridCell(label, GRID.letter + GRID.description, { span: 2 }),
      gridCell(noColon ? "" : ":", GRID.colon),
      value instanceof TableCell ? value : gridCell(blank ? "" : display(value), GRID.value),
    ],
  });
}

/**
 * Value cell split into two equal columns (A | B) using a nested table, so the
 * outer table keeps the same column grid as every other row.
 */
function pairCell(left: string, right: string, opts: { bold?: boolean } = {}): TableCell {
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } as const;
  const half = (text: string, divider: boolean) => new TableCell({
    width: { size: 50, type: WidthType.PERCENTAGE },
    margins: GRID_MARGINS,
    borders: { top: none, bottom: none, left: none, right: divider ? GRID_BORDER : none },
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: textRuns(text, { ...(opts.bold ? { bold: true } : {}), size: 19 }),
    })],
  });
  return new TableCell({
    width: { size: GRID.value, type: WidthType.PERCENTAGE },
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    borders: { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER },
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: GRID_BORDER },
        rows: [new TableRow({ cantSplit: true, children: [half(left, true), half(right, false)] })],
      }),
      new Paragraph({ spacing: { before: 0, after: 0, line: 20 }, children: [] }),
    ],
  });
}

/**
 * Point 12: Boundaries of the property.
 * Header value: "Flat Boundary (Boundary of property as per approved plan)".
 * North/South/East/West rows have no letter column; the number cell is merged down.
 */
function boundaryRows(v: MakerValuation): TableRow[] {
  const sides: Array<[string, unknown]> = [
    ["North", v.boundaryPropertyNorth],
    ["South", v.boundaryPropertySouth],
    ["East", v.boundaryPropertyEast],
    ["West", v.boundaryPropertyWest],
  ];
  return [
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("12", GRID.number, { merge: VerticalMergeType.RESTART }),
        gridCell("Boundaries of the property", GRID.letter + GRID.description, { span: 2 }),
        gridCell(":", GRID.colon),
        richCell([[["Flat Boundary ", true], [display(v.boundaryPropertyMeasured), true]]], GRID.value),
      ],
    }),
    ...sides.map(([label, value]) => new TableRow({
      cantSplit: true,
      children: [
        gridCell("", GRID.number, { merge: VerticalMergeType.CONTINUE }),
        gridCell(label, GRID.letter + GRID.description, { span: 2 }),
        gridCell(":", GRID.colon),
        gridCell(display(value), GRID.value),
      ],
    })),
  ];
}

/** Point 13: Dimensions of the site (A: as per deed, B: actuals). */
function dimensionRows(v: MakerValuation): TableRow[] {
  const side = (label: string, deed: unknown, actual: unknown) => new TableRow({
    cantSplit: true,
    children: [
      gridCell("", GRID.number),
      gridCell(label, GRID.letter + GRID.description, { span: 2 }),
      gridCell("", GRID.colon),
      pairCell(display(deed), display(actual)),
    ],
  });
  return [
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("13", GRID.number),
        gridCell("Dimensions of the site", GRID.letter + GRID.description, { span: 2 }),
        gridCell(":", GRID.colon),
        pairCell("A", "B"),
      ],
    }),
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("", GRID.number),
        gridCell("", GRID.letter + GRID.description, { span: 2 }),
        gridCell("", GRID.colon),
        pairCell("As per the Deed", "Actuals", { bold: true }),
      ],
    }),
    side("North", NA, v.boundarySiteNorth),
    side("South", NA, v.boundarySiteSouth),
    side("East", NA, v.boundarySiteEast),
    side("West", NA, v.boundarySiteWest),
  ];
}

/** Indian-format number without currency prefix; N.A. when empty. */
function num(input: unknown): string {
  const text = display(input);
  if (text === NA) return text;
  const number = Number(text.replace(/,/g, ""));
  return Number.isFinite(number)
    ? number.toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : text;
}

/** Percent value; N.A. when empty. */
function pct(input: unknown): string {
  const text = display(input);
  return text === NA ? text : `${num(text)}%`;
}

/**
 * Details of Valuation table, 5 columns:
 * Sr. No. | Description | Qty. | Rate per unit Rs. | Estimated Value Rs.
 * Rows 2–9 have no values: Qty, Rate and Estimated Value merge into one
 * blank block spanning those rows.
 */
function detailsTable(v: MakerValuation): Table {
  const W = { sr: 7, desc: 34, qty: 14, rate: 14, value: 31 } as const;
  const blockWidth = W.qty + W.rate + W.value;
  // Rows 2–8 share one merged cell holding the single Other amount value.
  const otherItems = [
    "Wardrobes",
    "Showcases",
    "Kitchen Arrangements",
    "Superfine Finish",
    "Interior Decorations",
    "Electricity deposits / electrical fittings, etc.,",
    "Extra collapsible gates / grill works etc.,",
  ];

  return table([
    new TableRow({
      cantSplit: true,
      tableHeader: true,
      children: [
        gridCell("Sr. No.", W.sr, { bold: true }),
        gridCell("Description", W.desc, { bold: true, center: true }),
        gridCell("Qty.", W.qty, { bold: true, center: true }),
        gridCell("Rate per unit Rs.", W.rate, { bold: true, center: true }),
        gridCell("Estimated Value Rs.", W.value, { bold: true, center: true }),
      ],
    }),
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("1", W.sr),
        gridCell("Present value of the Flat", W.desc),
        gridCell(`${num(v.adoptedArea)} sq.ft. ${display(v.adoptedAreaBasis)}`, W.qty, { center: true }),
        gridCell(num(v.adoptedRate), W.rate, { center: true }),
        gridCell(num(v.marketValue), W.value),
      ],
    }),
    ...otherItems.map((item, index) => new TableRow({
      cantSplit: true,
      children: [
        gridCell(String(index + 2), W.sr),
        gridCell(item, W.desc),
        gridCell(index === 0 ? num(v.otherAmount) : "", blockWidth, {
          bold: true,
          span: 3,
          merge: index === 0 ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE,
        }),
      ],
    })),
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("9", W.sr),
        gridCell("Potential value, if any", W.desc),
        gridCell("", W.qty),
        gridCell("", W.rate),
        gridCell("", W.value),
      ],
    }),
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("10", W.sr),
        gridCell("Others : Parking", W.desc),
        gridCell("", W.qty),
        gridCell("", W.rate),
        gridCell(num(v.carParkingValue), W.value, { bold: true }),
      ],
    }),
    new TableRow({
      cantSplit: true,
      children: [
        gridCell("", W.sr),
        gridCell("Fair Market Value", W.desc, { bold: true }),
        gridCell("", W.qty),
        gridCell("", W.rate),
        gridCell(num(v.fairMarketValue), W.value, { bold: true }),
      ],
    }),
  ]);
}

type RunPart = [text: string, bold: boolean, underline?: boolean];

function mixed(
  parts: RunPart[],
  options: { align?: "center" | "right" | "justify"; before?: number; after?: number; indent?: number; size?: number; tabRight?: boolean } = {},
): Paragraph {
  const alignment =
    options.align === "center" ? AlignmentType.CENTER
      : options.align === "right" ? AlignmentType.RIGHT
        : options.align === "justify" ? AlignmentType.JUSTIFIED
          : undefined;
  return new Paragraph({
    ...(alignment ? { alignment } : {}),
    spacing: { before: options.before ?? 0, after: options.after ?? 160 },
    ...(options.indent ? { indent: { left: options.indent, hanging: options.indent > 360 ? 360 : 0 } } : {}),
    ...(options.tabRight ? { tabStops: [{ type: TabStopType.RIGHT, position: 9906 }] } : {}),
    children: parts.map(([text, bold, underline]) => new TextRun({
      text,
      ...(bold ? { bold: true } : {}),
      ...(underline ? { underline: {} } : {}),
      size: options.size ?? 20,
      font: "Arial",
    })),
  });
}

/** Convert a numeric valuation to Indian-numbering words for report conclusions. */
function amountInWords(input: unknown): string {
  const raw = display(input);
  if (raw === NA) return NA;
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value) || value < 0) return raw;
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const underThousand = (n: number): string => {
    const parts: string[] = [];
    if (n >= 100) { parts.push(ones[Math.floor(n / 100)] + " Hundred"); n %= 100; }
    if (n >= 20) parts.push(tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : ""));
    else if (n > 0) parts.push(ones[n]);
    return parts.join(" ");
  };
  const whole = Math.floor(value);
  const chunks: Array<[number, string]> = [
    [Math.floor(whole / 10000000), "Crore"],
    [Math.floor((whole % 10000000) / 100000), "Lakh"],
    [Math.floor((whole % 100000) / 1000), "Thousand"],
    [whole % 1000, ""],
  ];
  const words = chunks.filter(([n]) => n > 0).map(([n, label]) => underThousand(n) + (label ? " " + label : "")).join(" ");
  const paise = Math.round((value - whole) * 100);
  return `Rupees ${words || "Zero"}${paise ? " and " + underThousand(paise) + " Paise" : ""} Only`;
}

/** Pages after Details of Valuation: conclusion, signatures, manager note, attachment title pages. */
function conclusionPages(v: MakerValuation): Array<Paragraph | Table> {
  const remarks = display(v.remarks).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const valuer = [
    "Vr. Jasmin Bhatt - MRICS",
    "B-Tech (Civil), MSc (Valuation), MBA in Finance,",
    "Govt. Registered Valuer (IBBI), Chartered Surveyor,",
    "Structural Engineer, Town Planner, Project Management Consultant.",
  ];
  const titlePage = (title: string, last = false) => [
    mixed([[title, true]], { align: "center", before: 240, after: 240, size: 22 }),
    ...(last ? [] : [new Paragraph({ children: [new PageBreak()] })]),
  ];

  return [
    mixed([
      ["After careful study of all relevant factors like Condition of Property & Infrastructural facilities of Property Under Consideration, Proximity to Market, Means of Transport & other Public Utilities also the quality of construction and depreciation for the years of use and its location advantages and prevalent rates of similar properties with this subject property in this area; we find that the rates of similar properties which have been sold in the range of ", false],
      [`${display(v.rateRange)} per sq.ft.  On Adopted ${display(v.adoptedAreaBasis)}.`, true],
    ], { align: "justify" }),
    mixed([
      ["Considering the above-mentioned factors and keeping in view, size, shape, location of floor, age of the structure, accumulated depreciation, demand and supply of the similar properties in this area, constructional specification, we have adopted its fair market rate of the subject property is ", false],
      [`${num(v.adoptedRate)} per sq.ft. on Adopted ${display(v.adoptedAreaBasis)}`, true],
      [" as most reasonable rate for calculating the Fair Market Value of this property. As we have mentioned area of the subject property is ", false],
      [`${num(v.adoptedArea)} sq.ft. Adopted ${display(v.adoptedAreaBasis)}`, true],
      [" and same have been considered for the purpose of this valuation exercise.", false],
    ], { align: "justify" }),
    mixed([
      ["As a result of my appraisal and analysis, it is my considered opinion that the present fair market value of the above property in the prevailing condition with aforesaid specifications is", false],
    ], { align: "justify", after: 280 }),
    mixed([["The Fair Market Value is ", true], [num(v.fairMarketValue), true], [" (In words: ", false], [amountInWords(v.fairMarketValue), false], [")", false]], { after: 280 }),
    mixed([["The Realizable Value is ", true], [num(v.realizableValue), true], [" (In words: ", false], [amountInWords(v.realizableValue), false], [")", false]], { after: 280 }),
    mixed([["The distress value is ", true], [num(v.distressValue), true], [" (In words: ", false], [amountInWords(v.distressValue), false], [")", false]], { after: 280 }),
    mixed([[`Monthly Rental of the subject property ${display(v.rentRangePerMonth)}`, true]], { after: 280 }),
    mixed([["Encl:", false]]),
    mixed([["1.\tDeclaration from the Valuer in Format E (Annexure II of The Policy on Valuation of Properties and Empanelment of Valuers).", false]], { align: "justify", indent: 720 }),
    mixed([["2.\tModel code of conduct for Valuer (Annexure III of The Policy on Valuation of Properties and Empanelment of Valuers).", false]], { align: "justify", indent: 720 }),
    mixed([["Remark:-", true, true]], { before: 120 }),
    ...remarks.map((line) => mixed([[line.replace(/\t+/g, " "), false]], { indent: 360, after: 60 })),
    mixed([["Place: Mumbai\tFor JBA Consulting & Advisory Services LLP", true]], { before: 240, tabRight: true }),
    mixed([[`Date: ${displayDate(v.dateOfValuation)}`, true]], { after: 900 }),
    mixed([["Authorised Signature", true, true]], { align: "right", after: 0 }),
    mixed([["(Approved Panel Valuer)", true]], { align: "right", after: 0 }),
    ...valuer.map((line) => mixed([[line, true]], { align: "right", after: 0, size: 16 })),
    new Paragraph({ children: [new PageBreak()] }),
    mixed([
      ["The undersigned has inspected the property detailed in the Valuation Report dated on ", true],
      [displayDate(v.dateOfValuation), true],
      [". We are satisfied that the fair and reasonable market value of the property is Rs. --------- (In words: - -----------------------------------------------------------------------).", true],
    ], { align: "justify", before: 720, after: 1200 }),
    mixed([["Signature", true]], { align: "right", after: 0 }),
    mixed([["(Name of the Branch Manager with Seal)", true]], { align: "right" }),
    new Paragraph({ children: [new PageBreak()] }),
    ...titlePage("PROPERTY PHOTOGRAPH"),
    ...titlePage(`Screen shot of longitude/latitude and co-ordinates of property using GPS/Various Apps/Internet sites ${display(v.latitude)}, ${display(v.longitude)}`),
    ...titlePage("Ready Reckoner"),
    ...titlePage("Documents"),
    ...formatEPages(v),
    new Paragraph({ children: [new PageBreak()] }),
    ...annexureThreePages(v),
    new Paragraph({ children: [new PageBreak()] }),
    ...proformaInvoicePage(v),
  ];
}

function annexCell(children: Paragraph[], width: number): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    margins: { top: 40, bottom: 40, left: 90, right: 90 },
    borders: { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER },
    children,
  });
}

/** Format E (Annexure II): declaration list and the information table. */
function formatEPages(v: MakerValuation): Array<Paragraph | Table> {
  const inspection = displayDate(v.dateOfInspection);
  const valuationDate = displayDate(v.dateOfValuation);
  const item = (n: number, text: string) => mixed([[`${n}.\t${text}`, false]], { align: "justify", indent: 720 });
  const cellText = (text: string, opts: { bold?: boolean; center?: boolean } = {}) =>
    text.split("\n").map((line) => mixed([[line, !!opts.bold]], { align: opts.center ? "center" : "justify", after: 0, size: 18 }));
  const W = { sr: 6, part: 41, comment: 53 } as const;
  const tableRow = (sr: string, particulars: string, comment: Paragraph[]) => new TableRow({
    cantSplit: true,
    children: [
      annexCell(cellText(sr), W.sr),
      annexCell(cellText(particulars), W.part),
      annexCell(comment, W.comment),
    ],
  });

  const infoTable = new Table({
    width: { size: 94, type: WidthType.PERCENTAGE },
    indent: { size: 600, type: WidthType.DXA },
    borders: { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER, insideHorizontal: GRID_BORDER, insideVertical: GRID_BORDER },
    rows: [
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          annexCell(cellText("Sr. No.", { bold: true }), W.sr),
          annexCell(cellText("Particulars", { bold: true }), W.part),
          annexCell(cellText("Valuer comment", { bold: true, center: true }), W.comment),
        ],
      }),
      tableRow("1", "background information of the asset being valued;", [
        mixed([["The property under consideration is purchased by ", false], [display(v.purchaserName), true]], { align: "justify", after: 0, size: 18 }),
      ]),
      tableRow("2", "purpose of valuation and appointing authority", cellText(`As per the request from ${display(v.bankName)} ${display(v.branch)} Branch to assess ${display(v.purposeOfValuation)} of the property for Banking Purpose.`)),
      tableRow("3", "identity of the valuer and any other experts involved in the valuation;", cellText(`Er. Jasmin A. Bhatt – Reg. Valuer\n${display(v.engineerName)} – Valuation Engineer\n${display(v.processingOfficerName)} – Processing Officer`)),
      tableRow("4", "disclosure of valuer interest or conflict, if any;", cellText("We have no interest, either direct or indirect, in the property valued. Further, to state that we do not have relation or any connection with property owner / applicant directly or indirectly. Further to state that we are an independent valuer and in no way related to property owner / applicant")),
      tableRow("5", "date of appointment, valuation date and date of report;", cellText(`Date of Appointment– ${inspection}\nValuation Date – ${valuationDate}\nDate of Report – ${valuationDate}`)),
      tableRow("6", "inspections and/or investigations undertaken;", cellText(`Physical inspection done on ${inspection}`)),
      tableRow("7", "nature and sources of the information used or relied upon;", cellText("Market survey at the time of site visit\n• Enquiries with Real estate agents\n• Ready Reckoner rates/ Circle rates\n• Existing data of valuation assignments carried out by us")),
      tableRow("8", "procedures adopted in carrying out the valuation and valuation standards followed;", cellText("Sales Comparison Method")),
      tableRow("9", "restrictions on use of the report, if any;", cellText("Our Valuation is only for the use of the party to whom it is addressed and no responsibility is accepted to any third party for the whole or any part of its contents. The said report will not hold good / should not be used for any court / legal matters.")),
      tableRow("10", "major factors that were taken into account during the valuation;", cellText("Current Market conditions, demand and supply position, Residential Flat size, location, upswing in real estate prices, sustained demand for residential Flat, all round development of commercial and residential application in the locality etc.")),
      tableRow("12", "Caveats, limitations and disclaimers to the extent they explain or elucidate the limitations faced by valuer, which shall not be for the purpose of limiting his responsibility for the valuation report.", cellText("Attached")),
    ],
  });

  return [
    mixed([["Format E (Annexure II)", true]], { align: "center", before: 240 }),
    mixed([["Declaration: We hereby declare that;", false]]),
    item(1, `This is information furnished in our valuation report dated ${valuationDate} is true and correct to the best of my knowledge and belief and we have made an impartial and true valuation of the property.`),
    item(2, "We have no direct or indirect interest in property valued;"),
    item(3, `We have personally inspected the property on ${inspection}. The work is not sub-contracted to any other valuer and carried out by myself`),
    item(4, "The estimated future life of the building/ structure considered on the basis of data available from the site enquiries. Maximum age of structure considered 60 years."),
    item(5, "We have not been convicted of any offence and sentenced to term of imprisonment;"),
    item(6, "We have not been found guilty of misconduct in my professional capacity."),
    item(7, "We have read to Handbook on Policy, Standards and procedure for Real Estate Valuation, 2011 of the IBA and this report is conformity to the Standards\" enshrined for valuation in the Part – B of the above handbook to the best ability."),
    item(8, "We have read the International Valuation Standards (IVS) and the report submitted to the Bank for the respective assets class is in conformity to the Standards\" as enshrined for valuation in the IVS in \"General Standards\" And Asset Standards\" as applicable."),
    item(9, "We abide by the Model Code of Conduct for empanelment of valuer in the Bank. (Annexure III-A signed copy of same to be taken and kept along with the declaration)."),
    item(10, "We are registered under Section 34 AB of the Wealth Tax Act, 1957"),
    item(11, "I am the proprietor/partner/authorized official of the firm/company, who is competent to sign this valuation report."),
    item(12, "Further, I hereby provide the following information"),
    infoTable,
  ];
}

/** Annexure III: Model Code of Conduct for Valuers (30 points). */
function annexureThreePages(v: MakerValuation): Paragraph[] {
  const heading = (text: string) => mixed([[text, true]], { before: 120, after: 0 });
  const clause = (text: string) => mixed([[text, false]], { align: "justify" });
  const valuer = [
    "Vr. Jasmin Bhatt - MRICS",
    "B-Tech (Civil), MSc (Valuation), MBA in Finance,",
    "Govt. Registered Valuer (IBBI), Chartered Surveyor,",
    "Structural Engineer, Town Planner, Project Management Consultant.",
  ];

  return [
    mixed([["Annexure III", true]], { align: "center", before: 240, after: 60 }),
    mixed([["MODEL CODE OF CONDUCT FOR VALUERS", true]], { align: "center", after: 0 }),
    mixed([["{Adopted in line with Companies (Registered Valuers and Valuation Rules, 2017)}", true]], { align: "center" }),
    mixed([["All valuers empanelled with bank shall strictly adhere to the following code of conduct:", false]]),
    heading("Integrity and Fairness"),
    clause("1. A valuer shall, in the conduct of his/its business, follow high standards of integrity and fairness in all his/its dealings with his/its clients and other valuers."),
    clause("2. A valuer shall maintain integrity by being honest, straightforward, and forthright in all professional relationships."),
    clause("3. A valuer shall endeavour to ensure that he/it provides true and adequate information and shall not misrepresent any facts or situations."),
    clause("4. A valuer shall refrain from being involved in any action that would bring disrepute to the profession."),
    clause("5 A valuer shall keep public interest foremost while delivering his services."),
    heading("Professional Competence and Due Care"),
    clause("6. A valuer shall render at all times high standards of service, exercise due diligence, ensure proper care and exercise independent professional judgment."),
    clause("7. A valuer shall carry out professional services in accordance with the relevant technical and professional standards that may be specified from time to time"),
    clause("8. A valuer shall continuously maintain professional knowledge and skill to provide competent professional service based on up-to-date developments in practice, prevailing regulations/guidelines and techniques."),
    clause("9. In the preparation of a valuation report, the valuer shall not disclaim liability for his/its expertise or deny his/its duty of care, except to the extent that the assumptions are based on statements of fact provided by the company or its auditors or consultants or information available in public domain and not generated by the valuer."),
    clause("10. A valuer shall not carry out any instruction of the client insofar as they are incompatible with the requirements of integrity, objectivity and independence."),
    clause("11. A valuer shall clearly state to his client the services that he would be competent to provide and the services for which he would be relying on other valuers or professionals or for which the client can have a separate arrangement with other valuers."),
    heading("Independence and Disclosure of Interest"),
    clause("12. A valuer shall act with objectivity in his/its professional dealings by ensuring that his/its decisions are made without the presence of any bias, conflict of interest, coercion, or undue influence of any party, whether directly connected to the valuation assignment or not."),
    clause("13. A valuer shall not take up an assignment if he/it or any of his/its relatives or associates is not independent in terms of association to the company."),
    clause("14. A valuer shall maintain complete independence in his/its professional relationships and shall conduct the valuation independent of external influences."),
    clause("15. A valuer shall wherever necessary disclose to the clients, possible sources of conflicts of duties and interests, while providing unbiased services."),
    clause("16. A valuer shall not deal in securities of any subject company after any time when he/it first becomes aware of the possibility of his/its association with the valuation, and in accordance with the Securities and Exchange Board of India (Prohibition of Insider Trading) Regulations, 2015 or till the time the valuation report becomes public, whichever is earlier."),
    clause("17. A valuer shall not indulge in \u201cmandate snatching\u201d or offering \u201cconvenience valuations\u201d in order to cater to a company or client\u2019s needs."),
    clause("18. As an independent valuer, the valuer shall not charge success fee (Success fees may be defined as a compensation / incentive paid to any third party for successful closure of transaction. In this case, approval of credit proposals)."),
    clause("19. In any fairness opinion or independent expert opinion submitted by a valuer, if there has been a prior engagement in an unconnected transaction, the valuer shall declare the association with the company during the last five years."),
    heading("Confidentiality"),
    clause("20. A valuer shall not use or divulge to other clients or any other party any confidential information about the subject company, which has come to his/its knowledge without proper and specific authority or unless there is a legal or professional right or duty to disclose."),
    heading("Information Management"),
    clause("21. A valuer shall ensure that he/ it maintains written contemporaneous records for any decision taken, the reasons for taking the decision, and the information and evidence in support of such decision. This shall be maintained so as to sufficiently enable a reasonable person to take a view on the appropriateness of his /its decisions and actions."),
    clause("22. A valuer shall appear, co-operate and be available for inspections and investigations carried out by the authority, any person authorised by the authority, the registered valuers organisation with which he/it is registered or any other statutory regulatory body."),
    clause("23. A valuer shall provide all information and records as may be required by the authority, the Tribunal, Appellate Tribunal, the registered valuers organisation with which he/it is registered, or any other statutory regulatory body."),
    clause("24. A valuer while respecting the confidentiality of information acquired during the course of performing professional services, shall maintain proper working papers for a period of three years or such longer period as required in its contract for a specific valuation, for production before a regulatory authority or for a peer review. In the event of a pending case before the Tribunal or Appellate Tribunal, the record shall be maintained till the disposal of the case."),
    heading("Gifts and hospitality:"),
    clause("25. A valuer or his/its relative shall not accept gifts or hospitality which undermines or affects his independence as a valuer."),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 160 },
      children: [
        new TextRun({ text: "Explanation.\u2014", italics: true, size: 20, font: "Arial" }),
        new TextRun({ text: " For the purposes of this code the term \u2018relative\u2019 shall have the same meaning as defined in clause (77) of Section 2 of the Companies Act, 2013 (18 of 2013).", size: 20, font: "Arial" }),
      ],
    }),
    clause("26. A valuer shall not offer gifts or hospitality or a financial or any other advantage to a public servant or any other person with a view to obtain or retain work for himself / itself, or to obtain or retain an advantage in the conduct of profession for himself / itself."),
    heading("Remuneration and Costs."),
    clause("27. A valuer shall provide services for remuneration which is charged in a transparent manner, is a reasonable reflection of the work necessarily and properly undertaken, and is not inconsistent with the applicable rules."),
    clause("28. A valuer shall not accept any fees or charges other than those which are disclosed in a written contract with the person to whom he would be rendering service."),
    heading("Occupation, employability and restrictions."),
    clause("29. A valuer shall refrain from accepting too many assignments, if he/it is unlikely to be able to devote adequate time to each of his/ its assignments."),
    clause("30. A valuer shall not conduct business which in the opinion of the authority or the registered valuer organisation discredits the profession."),
    mixed([[`Date: ${displayDate(v.dateOfValuation)}\tFor JBA Consulting & Advisory Services LLP`, true]], { before: 480, after: 360, tabRight: true }),
    mixed([["Place: Mumbai", true]], { after: 600 }),
    mixed([["Authorised Signature", true, true]], { align: "right", after: 0 }),
    mixed([["(Approved Panel Valuer)", true]], { align: "right", after: 0 }),
    ...valuer.map((line) => mixed([[line, true]], { align: "right", after: 0, size: 16 })),
  ];
}

/** Proforma invoice page (fixed fee Rs. 4,000 + 9% CGST + 9% SGST). */
function proformaInvoicePage(v: MakerValuation): Array<Paragraph | Table> {
  const line = (parts: RunPart[]) => mixed(parts, { after: 0 });
  const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } as const;
  const W = { sr: 7, details: 73, amount: 20 } as const;
  const cell = (
    children: Paragraph[],
    width: number,
    opts: { hideBorders?: boolean } = {},
  ) => new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    margins: { top: 20, bottom: 20, left: 80, right: 80 },
    borders: opts.hideBorders
      ? { top: noBorder, bottom: noBorder, left: noBorder, right: GRID_BORDER }
      : { top: GRID_BORDER, bottom: GRID_BORDER, left: GRID_BORDER, right: GRID_BORDER },
    children,
  });
  const text = (value: string, opts: { bold?: boolean; align?: "center" | "right" } = {}) =>
    mixed([[value, !!opts.bold]], { after: 0, ...(opts.align ? { align: opts.align } : {}) });
  const chargeRow = (label: string, amount: string) => new TableRow({
    cantSplit: true,
    children: [
      cell([text("")], W.sr, { hideBorders: true }),
      cell([text(label)], W.details),
      cell([text(amount, { align: "right" })], W.amount),
    ],
  });

  const invoiceTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          cell([text("Sr.", { bold: true })], W.sr),
          cell([text("Details of the property under consideration", { bold: true, align: "center" })], W.details),
          cell([text("Amount", { bold: true, align: "center" })], W.amount),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell([text("01")], W.sr),
          cell([
            line([["Name of client: ", true], [display(v.purchaserName), true]]),
            line([["Add: ", true], [address(v), false]]),
          ], W.details),
          cell([text("Rs. 4,000.00", { align: "right" })], W.amount),
        ],
      }),
      chargeRow("Add CGST 9%", "Rs. 360.00"),
      chargeRow("Add SGST 9%", "Rs. 360.00"),
      chargeRow("Total Amount payable", "Rs. 4,720.00"),
      chargeRow("Say, Total Amount payable", "Rs. 4,720.00"),
    ],
  });

  return [
    mixed([["Company Letterhead", false]], { align: "center", before: 240, after: 600 }),
    mixed([["Proforma Invoice NO. 69A/2026-27", true], [`\tDate: ${displayDate(v.dateOfValuation)}`, true]], { tabRight: true, after: 240 }),
    line([["To,", false]]),
    line([[display(v.purchaserName), true]]),
    line([["Sub: Bill for professional services \u2013 Valuation work", false]]),
    line([["CC: The Manager,", false]]),
    line([[`${display(v.bankName)}, ${display(v.branch)} Branch.`, false]]),
    line([["Amount of property valuation: ", true], [num(v.fairMarketValue), true]]),
    invoiceTable,
    line([["Amount in words Rs. ", true], ["Four Thousand Seven Hundred Twenty Rupees Only.", true, true]]),
    line([["You are requested release the payments at earliest.", false]]),
    line([["GST IN No. 27AALFJ0811H1ZJ", false]]),
    line([["PAN No. AALFJ0811H", false]]),
    line([["Bank Account Details:", true]]),
    line([["Bank Name: Union Bank of India", false]]),
    line([["Account Name & Number:", true]]),
    line([["JBA Consulting & Advisory Services LLP", false]]),
    line([["Current A/C No.: 358201010051107, IFSC Code: UBIN0535826", false]]),
    line([["Shop No. 1, Ronit Arcade, Opp. MTNL S.V.Road, Kandivali (W)", false]]),
    mixed([["Mumbai 400067", false]], { after: 360 }),
    line([["Thanking you.", false]]),
    mixed([["Sincerely yours,", false]], { after: 600 }),
    line([["JBA Consulting & Advisory Services LLP", false]]),
    line([["(Accounts)", false]]),
  ];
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
  return pairs
    .filter(([name, details]) => Boolean(String(name ?? "").trim() || String(details ?? "").trim()))
    .map(([name, details], index) => row(`${String.fromCharCode(97 + index)}) ${display(name)}`, details));
}

export async function generateUnionBankMakerValuationReportDocx(valuation: MakerValuation): Promise<string> {
  const watermarkHeader = new Header({
    children: [new Paragraph({ children: [new ImageRun({
      data: Buffer.from(LOGO_BASE64, "base64"),
      transformation: { width: 191, height: 191 },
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
    paragraph(display(valuation.purchaserName), { center: true, size: 21 }),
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
        ["a) Plot No. / Survey No.", `Plot No.: ${display(valuation.plotNo)}, C.T.S No. ${display(valuation.ctsNo)}, S. No. ${display(valuation.sNo)}`],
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
      row("11. Whether covered under any State / Central Govt. enactments (e.g. Urban Land Ceiling Act) or notified under agency area / scheduled area / cantonment area", valuation.anyOtherComments),
      ...boundaryRows(valuation),
      ...dimensionRows(valuation),
      numRow("14", "Extent of the site", richCell([
        [["Area (As per physical measurement): ", true], [`${display(valuation.physicalMeasuredArea)} ${display(valuation.physicalMeasuredAreaBasis)}`, false]],
        [["Area (As per Document): ", true], [`${display(valuation.documentedArea)} ${display(valuation.documentedAreaBasis)}`, false]],
        [["Area (As per Approved Plan): ", true], [`${display(valuation.approvedPlanArea)} ${display(valuation.approvedPlanAreaBasis)}`, false]],
        [["Built Up Area: ", true], [`${display(valuation.builtUpArea)} sq.ft. ${display(valuation.builtUpAreaBasis)}`, false]],
        [["Adopted Area: ", true], [`${display(valuation.adoptedArea)} sq.ft. ${display(valuation.adoptedAreaBasis)}`, false]],
      ], GRID.value)),
      numRow("14.1", "Latitude, Longitude & Co-ordinates of Building", `${display(valuation.latitude)}, ${display(valuation.longitude)}`),
      numRow("15", "Extent of the site considered for valuation (least of 13 A & 13 B)", richCell([
        [["Adopted Area: ", true], [`${display(valuation.adoptedArea)} sq.ft. ${display(valuation.adoptedAreaBasis)}`, false]],
      ], GRID.value)),
      numRow("16", "Whether occupied by the owner / tenant? If occupied by tenant, since how long? Rent received per month.", `${display(valuation.occupancy)}${valuation.occupancy === "Other" && valuation.occupancyRemarks?.trim() ? ` - ${valuation.occupancyRemarks.trim()}` : ""}`),
      sectionRow("II. APARTMENT BUILDING"),
      numRow("1.", "Nature of the Apartment", `${display(valuation.configurationInShort)} ${display(valuation.typeOfProperty)}: ${display(valuation.configurationFullDescription)}`),
      numRow("2.", "Location", `Village ${display(valuation.village)}, ${display(valuation.location)}`),
      numRow("", "Plot No. / C.T.S. No. / S. No.", [valuation.plotNo && `Plot No. ${display(valuation.plotNo)}`, valuation.ctsNo && `C.T.S No. ${display(valuation.ctsNo)}`, valuation.sNo && `S. No. ${display(valuation.sNo)}`].filter(Boolean).join(", ") || NA),
      numRow("", "Block No.", valuation.blockNo),
      numRow("", "Ward No.", valuation.wardNo),
      numRow("", "Village/ Municipality / Corporation", valuation.location),
      numRow("", "Door No., Street or Road (Pin Code)", `Flat No. ${display(valuation.flatNo)}, ${display(valuation.locatedOnFloor)} Floor, Wing ${display(valuation.wing)}, ${display(valuation.buildingName)}, ${display(valuation.landmark)}, ${display(valuation.roadNameArea)}, Village ${display(valuation.village)}, ${display(valuation.location)}, Taluka ${display(valuation.taluka)}, District ${display(valuation.district)} ${display(valuation.pinCode)}`),
      numRow("3.", "Description of the locality Residential /Commercial / Mixed", valuation.locality),
      numRow("4.", "Year of Construction", valuation.yearOfConstruction),
      numRow("5.", "Number of Floors", valuation.nosOfFloor),
      numRow("6.", "Type of Structure", valuation.typeOfStructure),
      numRow("7.", "Number of Dwelling units in the building", valuation.nosOfUnitPerFloor),
      numRow("8.", "Quality of Construction", valuation.qualityOfConstruction),
      numRow("9.", "Appearance of the Building", valuation.appearance),
      numRow("10.", "Maintenance of the Building", valuation.maintenance),
      numRow("11.", "Facilities Available", "", true),
      numRow("", "Lift", `${display(valuation.nosOfLifts)} Lift`),
      numRow("", "Protected Water Supply", valuation.protectedWaterSupply),
      numRow("", "Underground Sewerage", valuation.undergroundSewerage),
      numRow("", "Car Parking - Open/ Covered", valuation.nosOfParking),
      numRow("", "Is Compound wall existing?", valuation.compoundWall),
      numRow("", "Is pavement laid around the Building", valuation.pavementLaidAroundBuilding),
      sectionRow("III UNIT"),
      numRow("1", "The floor on which the Flat is situated", `${display(valuation.locatedOnFloor)} Floor`),
      numRow("2", "Door No. of the Flat", `Flat No. ${display(valuation.flatNo)}`),
    ]),
    new Paragraph({ children: [new PageBreak()] }),
    table([
      numRow("3", "Specifications of the Flat", "", true, true),
      numRow("", "Roof", valuation.typeOfStructure),
      numRow("", "Flooring", valuation.flooring),
      numRow("", "Doors", valuation.doors),
      numRow("", "Windows", valuation.windows),
      numRow("", "Fittings", valuation.fittings),
      numRow("", "Finishing", valuation.finishing),
      numRow("4", "House Tax", "", true, true),
      numRow("", "Assessment No.", valuation.assessmentNo),
      numRow("", "Tax paid in the name of", valuation.taxPaidInNameOf),
      numRow("", "Tax amount", valuation.taxAmount),
      numRow("5", "Electricity Service Connection no.", valuation.electricityServiceConnectionNo),
      numRow("", "Meter Card is in the name of", valuation.meterCardInNameOf),
      numRow("6", "How is the maintenance of the Flat?", valuation.maintenance),
      numRow("7", "Sale Deed executed in the name of", valuation.nameOfOwner),
      numRow("8", "What is the undivided area of land as per Sale Deed?", NA),
      numRow("9", "What is the plinth area of the flat/shop?", `${display(valuation.builtUpArea)} sq.ft. ${display(valuation.builtUpAreaBasis)}`),
      numRow("10", "What is the floor space index (app.)", `As per ${display(valuation.municipalCorporation)} Norms`),
      numRow("11", "What is the Carpet Area of the Flat?", richCell([
        [["Area (As per physical measurement): ", true], [`${display(valuation.physicalMeasuredArea)} sq.ft. ${display(valuation.physicalMeasuredAreaBasis)}`, false]],
      ], GRID.value)),
      numRow("12", "Is it Posh/ I class / Medium / Ordinary?", valuation.classOfLocality3),
      numRow("13", "Is it being used for Residential or Commercial purpose?", valuation.residentialOrCommercialPurpose?.trim() ? `${valuation.residentialOrCommercialPurpose.trim()} Purpose` : NA),
      numRow("14", "Is it Owner-occupied or let out?", valuation.occupancy),
      numRow("15", "If rented, what is the monthly rent?", valuation.rentRangePerMonth),
      numRow("16", "Configuration of Flat", `${display(valuation.configurationInShort)} ${display(valuation.typeOfProperty)}: ${display(valuation.configurationFullDescription)}`),
      sectionRow("IV MARKETABILITY"),
      numRow("1", "How is the marketability?", valuation.marketability),
      numRow("2", "What are the factors favouring for an extra Potential Value?", valuation.positiveFactors),
      numRow("3", "Any negative factors are observed which affect the market value in general?", valuation.negativeFactors),
      sectionRow("V Rate"),
      numRow("1", "Assuming it is a new construction, what is the adopted basic composite rate of the Flat under valuation after comparing with the specifications and other factors with the Flat under comparison (give details).", `${num(valuation.adoptedRate)} ${display(valuation.adoptedAreaBasis)}`),
      numRow("2", "Break - up for the rate", "", true),
      ...groupedRows("", [
        ["i) Building + Services", num(valuation.buildingRate)],
        ["ii) Land + Others", num(valuation.landRate)],
      ]),
    ]),
    new Paragraph({ children: [new PageBreak()] }),
    table([
      numRow("3", "Guideline rate obtained from the Registrar's office (evidence thereof to be enclosed)", `${num(valuation.govtReadyReckonerRatePerSqMtr)} per sq.mtr. (i.e. ${num(valuation.govtReadyReckonerRatePerSqFt)} per sq.ft.)`),
      sectionRow("VI COMPOSITE RATE ADOPTED AFTER DEPRECIATION"),
      numRow("a.", "Depreciated building rate", "", true),
      numRow("", "Replacement cost / Insurance Value of Flat with Services / Insurable Value (v (3) i)", num(valuation.insuranceValue)),
      numRow("", "Age of the building", `${display(valuation.ageOfBuilding)} Years`),
      numRow("", "Life of the building estimated", `${display(valuation.residualLife)} Years (Subject to proper maintenance)`),
      numRow("", "Actual works completed", pct(valuation.actualWorksCompleted)),
      numRow("", "Depreciation percentage assuming the salvage value as 15%Say", pct(valuation.depreciationPercentage)),
      numRow("", "Depreciated Ratio of the building", NA),
      numRow("b.", "Total composite rate arrived for valuation", NA),
      numRow("", "Depreciated building rate VI (a)", num(valuation.buildingRate)),
      numRow("", "Rate for Land & other V (3)ii", num(valuation.landRate)),
      numRow("", "Total Composite Rate on Built up area", num(valuation.adoptedRate)),
    ]),
    new Paragraph({ spacing: { before: 240, after: 120 }, children: [new TextRun({ text: "Details of Valuation:", bold: true, size: 20, font: "Arial" })] }),
    detailsTable(valuation),
    new Paragraph({ children: [new PageBreak()] }),
    ...conclusionPages(valuation),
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
