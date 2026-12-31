// Replaces extract_text.py: pull out the text, reflow it, put 2 or 4 pages on a sheet
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { loadPdfjs } from "./pdfjs";

const A4 = [595.28, 841.89];
const MARGIN = 34;

// Join pdf.js text pieces into paragraphs, remembering each one's font size
async function readParagraphs(file) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });

  try {
    const doc = await task.promise;
    const paragraphs = [];

    for (let n = 1; n <= doc.numPages; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      const lines = [];
      let line = { text: "", size: 0, y: 0 };

      for (const item of items) {
        if (item.str?.trim()) {
          line.size = Math.max(line.size, item.height);
          line.y = item.transform[5];
        }
        line.text += item.str ?? "";
        if (item.hasEOL) {
          if (line.text.trim()) lines.push(line);
          line = { text: "", size: 0, y: 0 };
        }
      }
      if (line.text.trim()) lines.push(line);

      let previous = null;
      for (const current of lines) {
        const text = current.text.trim();
        const sameParagraph =
          previous &&
          Math.abs(current.size - previous.size) < 1 &&
          previous.y - current.y > 0 &&
          previous.y - current.y < current.size * 1.7 &&
          !/^([•▪■●○□\uf0a7*-]|\d+[.)])\s/.test(text);

        if (sameParagraph) paragraphs.at(-1).text += ` ${text}`;
        else paragraphs.push({ text, size: current.size });
        previous = current;
      }
    }
    return paragraphs;
  } finally {
    task.destroy();
  }
}

export async function extractText(file, { pagesPerSheet, bwMode }) {
  const paragraphs = await readParagraphs(file);
  if (!paragraphs.length) {
    throw new Error("No text found. This looks like a scanned PDF.");
  }

  // Body text size = the size used by most of the characters
  const weight = new Map();
  for (const { size, text } of paragraphs) {
    weight.set(size, (weight.get(size) || 0) + text.length);
  }
  const bodySize = [...weight].sort((a, b) => b[1] - a[1])[0][0] || 11;

  const draft = await PDFDocument.create();
  const regular = await draft.embedFont(StandardFonts.Helvetica);
  const bold = await draft.embedFont(StandardFonts.HelveticaBold);

  // The built-in fonts only have English / Western European characters
  const supported = new Set(regular.getCharacterSet());
  let total = 0;
  let missing = 0;
  const clean = (text) =>
    [...text.normalize("NFKC").replace(/[•▪■●○□\uf0a7]/g, "-").replace(/\s+/g, " ")]
      .map((char) => {
        total++;
        if (supported.has(char.codePointAt(0))) return char;
        missing++;
        return "?";
      })
      .join("");

  let page = draft.addPage(A4);
  let y = A4[1] - MARGIN;
  const maxWidth = A4[0] - MARGIN * 2;
  const headingColor = bwMode ? rgb(0, 0, 0) : rgb(0.12, 0.3, 0.55);

  for (const paragraph of paragraphs) {
    const heading = paragraph.size >= bodySize * 1.2 && paragraph.text.length < 160;
    const size = heading ? (paragraph.size >= bodySize * 1.5 ? 15 : 12) : 10;
    const font = heading ? bold : regular;
    const color = heading ? headingColor : rgb(0, 0, 0);
    const fits = (text) => font.widthOfTextAtSize(text, size) <= maxWidth;

    // Word wrap, breaking very long words letter by letter
    const lines = [];
    let line = "";
    for (const word of clean(paragraph.text).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (!fits(line + char)) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);

    if (heading) y -= 6;
    for (const text of lines) {
      if (y - size < MARGIN) {
        page = draft.addPage(A4);
        y = A4[1] - MARGIN;
      }
      page.drawText(text, { x: MARGIN, y: y - size, size, font, color });
      y -= size * 1.4;
    }
    y -= 4;
  }

  if (missing > total * 0.2) {
    throw new Error("This PDF's language is not supported yet. Only English-like text works.");
  }

  // Place 2 pages (landscape) or 4 pages (portrait) on each sheet
  const output = await PDFDocument.create();
  const embedded = await output.embedPdf(await draft.save(), draft.getPageIndices());
  const [sheetW, sheetH] = pagesPerSheet === 2 ? [A4[1], A4[0]] : A4;
  const cellW = sheetW / 2;
  const cellH = pagesPerSheet === 2 ? sheetH : sheetH / 2;
  const scale = Math.min(cellW / A4[0], cellH / A4[1]);

  let sheet;
  embedded.forEach((item, i) => {
    const slot = i % pagesPerSheet;
    if (slot === 0) sheet = output.addPage([sheetW, sheetH]);
    sheet.drawPage(item, {
      x: (slot % 2) * cellW + (cellW - A4[0] * scale) / 2,
      y: sheetH - (Math.floor(slot / 2) + 1) * cellH + (cellH - A4[1] * scale) / 2,
      xScale: scale,
      yScale: scale,
    });
  });

  return new Blob([await output.save()], { type: "application/pdf" });
}
