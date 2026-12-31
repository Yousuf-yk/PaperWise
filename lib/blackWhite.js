// Replaces process_pdf.py: white background, black text (ink saver)
import { PDFDocument } from "pdf-lib";
import { loadPdfjs } from "./pdfjs";

const BLOCK = 21; // size of the neighbourhood around each pixel
const C = 15; // how much darker than the neighbourhood counts as "ink"

// Adaptive threshold. An "integral image" makes the neighbourhood average fast.
function threshold({ data }, width, height) {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }

  const W = width + 1;
  const sum = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row;
    }
  }

  const r = Math.floor(BLOCK / 2);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const total = sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0];
      const mean = total / ((x1 - x0) * (y1 - y0));
      const value = gray[y * width + x] > mean - C ? 255 : 0;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = value;
    }
  }
}

export async function toBlackAndWhite(blob) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: await blob.arrayBuffer() });

  try {
    const source = await task.promise;
    const output = await PDFDocument.create();
    const canvas = document.createElement("canvas");

    for (let n = 1; n <= source.numPages; n++) {
      const page = await source.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(2, 3000 / Math.max(size.width, size.height)),
      });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;

      const context = canvas.getContext("2d");
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      threshold(image, canvas.width, canvas.height);
      context.putImageData(image, 0, 0);

      const png = await output.embedPng(canvas.toDataURL("image/png"));
      output
        .addPage([size.width, size.height])
        .drawImage(png, { x: 0, y: 0, width: size.width, height: size.height });
    }

    return new Blob([await output.save()], { type: "application/pdf" });
  } finally {
    task.destroy();
  }
}
