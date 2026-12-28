/**
 * Dependency-free PDF 1.4 writer for printable HOSTELOS reports.
 *
 * Produces a valid single/multi-page A4 document using the built-in PDF
 * Helvetica fonts (so Telugu/Hindi text is transliterated/ASCII-sanitised;
 * CSV remains the UTF-8 export for spreadsheet use). Pure function over the
 * report data — unit-testable and safe to run in the browser.
 */

export interface PdfReportData {
  title: string;
  subtitle?: string;
  generatedAt: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | null>[];
  totals?: Record<string, string | number>;
  categoryDistribution?: { category: string; count: number; pct: number }[];
  observations?: string[];
}

interface DrawLine {
  text: string;
  size: number;
  bold: boolean;
}

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN_X = 40;
const TOP_Y = PAGE_HEIGHT - 40;
const BOTTOM_Y = 40;

/** PDF literal string escaping + latin-1 sanitisation. */
export function escapePdfText(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  let out = "";
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 63;
    // ASCII-only output keeps PDF byte offsets exact after UTF-8 Blob encoding.
    const safe = code >= 32 && code <= 126 ? ch : "?";
    if (safe === "\\" || safe === "(" || safe === ")") out += `\\${safe}`;
    else out += safe;
  }
  return out;
}

function wrapLine(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
    while (current.length > maxChars) {
      lines.push(current.slice(0, maxChars));
      current = current.slice(maxChars);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function pushWrapped(
  lines: DrawLine[],
  text: string,
  opts: { size?: number; bold?: boolean; maxChars?: number; indent?: string } = {},
): void {
  const size = opts.size ?? 9;
  const bold = opts.bold ?? false;
  const maxChars = opts.maxChars ?? Math.max(20, Math.floor((PAGE_WIDTH - MARGIN_X * 2) / (size * 0.5)));
  const wrapped = wrapLine(text, maxChars);
  wrapped.forEach((line, i) => {
    lines.push({
      text: i === 0 ? line : `${opts.indent ?? ""}${line}`,
      size,
      bold,
    });
  });
}

function buildLines(data: PdfReportData): DrawLine[] {
  const lines: DrawLine[] = [];
  pushWrapped(lines, data.title, { size: 15, bold: true, maxChars: 70 });
  if (data.subtitle) pushWrapped(lines, data.subtitle, { size: 10, maxChars: 105 });
  pushWrapped(lines, `Generated: ${data.generatedAt}`, { size: 8, maxChars: 115 });
  lines.push({ text: "", size: 6, bold: false });

  if (data.columns.length > 0) {
    lines.push({ text: "REPORT TABLE", size: 10, bold: true });
    const header = data.columns.map((c) => c.label).join(" | ");
    pushWrapped(lines, header, { size: 8, bold: true });
    lines.push({ text: "-".repeat(100), size: 8, bold: false });
    if (data.rows.length === 0) {
      pushWrapped(lines, "No records in this period.", { size: 9 });
    }
    for (const row of data.rows) {
      const line = data.columns
        .map((c) => {
          const v = row[c.key];
          return v === null || v === undefined ? "-" : String(v);
        })
        .join(" | ");
      pushWrapped(lines, line, { size: 8 });
    }
    const hasDisplayableTotals =
      !!data.totals && data.columns.some((c) => data.totals && data.totals[c.key] !== undefined);
    if (hasDisplayableTotals && data.totals) {
      lines.push({ text: "-".repeat(100), size: 8, bold: false });
      const totalsLine = data.columns
        .map((c, i) => {
          if (i === 0) return "TOTAL";
          const v = data.totals?.[c.key];
          return v === undefined ? "" : String(v);
        })
        .filter((s) => s !== "")
        .join(" | ");
      if (totalsLine) pushWrapped(lines, totalsLine, { size: 8, bold: true });
    }
    lines.push({ text: "", size: 6, bold: false });
  }

  if (data.categoryDistribution && data.categoryDistribution.length > 0) {
    lines.push({ text: "CATEGORY DISTRIBUTION", size: 10, bold: true });
    for (const item of data.categoryDistribution) {
      pushWrapped(lines, `- ${item.category}: ${item.count} (${item.pct}%)`, { size: 9 });
    }
    lines.push({ text: "", size: 6, bold: false });
  }

  if (data.observations && data.observations.length > 0) {
    lines.push({ text: "OBSERVATIONS", size: 10, bold: true });
    for (const item of data.observations) {
      pushWrapped(lines, `- ${item}`, { size: 9, indent: "  " });
    }
  }
  return lines;
}

interface PdfPage {
  lines: DrawLine[];
}

function paginate(lines: DrawLine[]): PdfPage[] {
  const pages: PdfPage[] = [];
  let page: PdfPage = { lines: [] };
  let y = TOP_Y;
  for (const line of lines) {
    const lineHeight = Math.max(9, line.size * 1.45);
    if (y - lineHeight < BOTTOM_Y && page.lines.length > 0) {
      pages.push(page);
      page = { lines: [] };
      y = TOP_Y;
    }
    page.lines.push(line);
    y -= lineHeight;
  }
  if (page.lines.length > 0) pages.push(page);
  if (pages.length === 0) pages.push({ lines: [] });
  return pages;
}

function pageContent(page: PdfPage, pageNumber: number, pageCount: number): string {
  const ops: string[] = [];
  let y = TOP_Y;
  for (const line of page.lines) {
    const lineHeight = Math.max(9, line.size * 1.45);
    if (line.text) {
      const font = line.bold ? "F2" : "F1";
      ops.push(
        `BT /${font} ${line.size} Tf 1 0 0 1 ${MARGIN_X} ${Math.round(y)} Tm (${escapePdfText(line.text)}) Tj ET`,
      );
    }
    y -= lineHeight;
  }
  ops.push(
    `BT /F1 8 Tf 1 0 0 1 ${MARGIN_X} 24 Tm (HOSTELOS report - page ${pageNumber} of ${pageCount}) Tj ET`,
  );
  return ops.join("\n");
}

/** Build a complete PDF document and return it as a Latin-1 binary string. */
export function buildReportPdf(data: PdfReportData): string {
  const pages = paginate(buildLines(data));
  // Object numbers: 1 Catalog, 2 Pages, 3 F1, 4 F2, then page/content pairs.
  const objects: string[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  const kids: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    kids.push(`${5 + i * 2} 0 R`);
  }
  objects[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  for (let i = 0; i < pages.length; i++) {
    const pageObj = 5 + i * 2;
    const contentObj = pageObj + 1;
    const content = pageContent(pages[i], i + 1, pages.length);
    objects[pageObj] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>`;
    objects[contentObj] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  }

  let pdf = "%PDF-1.4\n%HOSTELOS\n";
  const offsets: number[] = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefStart = pdf.length;
  const total = objects.length;
  pdf += `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return pdf;
}
