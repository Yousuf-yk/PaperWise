"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Upload,
  File,
  FileText,
  FileImage,
  FileSpreadsheet,
  FileCode,
  X,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowDown,
  FileOutput,
} from "lucide-react";

/* What each file type can become. Anything not listed is not offered. */
const CONVERSIONS = {
  jpg: ["png", "webp", "pdf"],
  png: ["jpg", "webp", "pdf"],
  webp: ["jpg", "png", "pdf"],
  gif: ["jpg", "png", "pdf"],
  bmp: ["jpg", "png", "pdf"],
  pdf: ["jpg", "png", "txt"],
  docx: ["txt", "html"],
  txt: ["pdf"],
  csv: ["xlsx", "json"],
  xlsx: ["csv", "json"],
  json: ["csv", "xlsx"],
};

const ACCEPT = [...Object.keys(CONVERSIONS), "jpeg"].map((e) => `.${e}`).join(",");
const MAX_SIZE = 50 * 1024 * 1024;

const getExtension = (filename) => {
  const ext = filename?.includes(".") ? filename.split(".").pop().toLowerCase() : "";
  return ext === "jpeg" ? "jpg" : ext;
};

const getFileIcon = (extension) => {
  if (["jpg", "png", "webp", "gif", "bmp"].includes(extension)) return FileImage;
  if (["csv", "xlsx"].includes(extension)) return FileSpreadsheet;
  if (extension === "json") return FileCode;
  if (["pdf", "docx", "txt"].includes(extension)) return FileText;
  return File;
};

const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

/* ---------- Converters (libraries load only when needed) ---------- */

const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

const textBlob = (text, type = "text/plain") => new Blob([text], { type: `${type};charset=utf-8` });

const canvasToBlob = (canvas, format) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.type === MIME[format]
          ? resolve(blob)
          : reject(new Error(`Your browser cannot create ${format.toUpperCase()} files.`)),
      MIME[format],
      0.92
    )
  );

const newCanvas = (width, height, fill) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (fill) {
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
  }
  return { canvas, context };
};

async function convertImage(file, target) {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("This image could not be read. It may be damaged.");
  });
  // JPG has no transparency, so put a white background behind it
  const { canvas, context } = newCanvas(image.width, image.height, target === "jpg" ? "#fff" : null);
  context.drawImage(image, 0, 0);

  if (target !== "pdf") return { blob: await canvasToBlob(canvas, target), ext: target };

  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const png = await doc.embedPng(await (await canvasToBlob(canvas, "png")).arrayBuffer());
  // Fit the longer side to the longer side of A4
  const scale = 842 / Math.max(png.width, png.height);
  const width = png.width * scale;
  const height = png.height * scale;
  doc.addPage([width, height]).drawImage(png, { x: 0, y: 0, width, height });
  return { blob: new Blob([await doc.save()], { type: "application/pdf" }), ext: "pdf" };
}

async function convertPdf(file, target) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });

  try {
    const doc = await task.promise.catch((err) => {
      throw new Error(
        err?.name === "PasswordException"
          ? "This PDF is password protected."
          : "This PDF could not be read. It may be damaged."
      );
    });

    if (target === "txt") {
      const pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const content = await (await doc.getPage(n)).getTextContent();
        pages.push(content.items.map((i) => (i.str ?? "") + (i.hasEOL ? "\n" : "")).join(""));
      }
      if (!pages.join("").trim()) throw new Error("No text found. This looks like a scanned PDF.");
      return { blob: textBlob(pages.join("\n\n")), ext: "txt" };
    }

    const images = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 3000 / Math.max(base.width, base.height)) });
      const { canvas } = newCanvas(Math.round(viewport.width), Math.round(viewport.height), "#fff");
      await page.render({ canvas, viewport }).promise;
      images.push(await canvasToBlob(canvas, target));
    }
    if (images.length === 1) return { blob: images[0], ext: target };

    // Several pages: put all the images in one ZIP
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    images.forEach((image, i) => zip.file(`page-${String(i + 1).padStart(3, "0")}.${target}`, image));
    return { blob: await zip.generateAsync({ type: "blob" }), ext: "zip" };
  } finally {
    task.destroy();
  }
}

async function convertDocx(file, target) {
  const { default: mammoth } = await import("mammoth");
  const input = { arrayBuffer: await file.arrayBuffer() };
  const result = await (target === "txt" ? mammoth.extractRawText(input) : mammoth.convertToHtml(input)).catch(() => {
    throw new Error("This Word file could not be read. It may be damaged.");
  });
  if (target === "txt") return { blob: textBlob(result.value), ext: "txt" };

  // Drop links that could run scripts when the HTML file is opened
  const body = new DOMParser().parseFromString(result.value, "text/html").body;
  body.querySelectorAll("a[href]").forEach((a) => {
    if (!/^(https?:|mailto:|#)/i.test(a.getAttribute("href"))) a.removeAttribute("href");
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${body.innerHTML}</body></html>`;
  return { blob: textBlob(html, "text/html"), ext: "html" };
}

/* Text is drawn as page images, so Hindi and other languages display correctly */
async function convertText(file) {
  const { PDFDocument } = await import("pdf-lib");
  const text = (await file.text()).replace(/\r\n?/g, "\n").replace(/\t/g, "    ");
  const [W, H, margin, lineHeight] = [1240, 1754, 110, 38];
  const font = "26px sans-serif";
  const measure = newCanvas(1, 1).context;
  measure.font = font;

  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/(\s+)/)) {
      if (measure.measureText(line + word).width <= W - margin * 2) {
        line += word;
        continue;
      }
      if (line.trim()) lines.push(line);
      line = "";
      // Break words that are wider than a whole line
      for (const char of word.trimStart()) {
        if (measure.measureText(line + char).width > W - margin * 2) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
  }

  const perPage = Math.floor((H - margin * 2) / lineHeight);
  if (lines.length > perPage * 200) throw new Error("This text file is too long. The limit is 200 pages.");

  const doc = await PDFDocument.create();
  for (let start = 0; start < lines.length; start += perPage) {
    const { canvas, context } = newCanvas(W, H, "#fff");
    context.font = font;
    context.fillStyle = "#000";
    context.textBaseline = "top";
    lines.slice(start, start + perPage).forEach((line, i) => context.fillText(line, margin, margin + i * lineHeight));
    const image = await doc.embedPng(await (await canvasToBlob(canvas, "png")).arrayBuffer());
    doc.addPage([595.28, 841.89]).drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  return { blob: new Blob([await doc.save()], { type: "application/pdf" }), ext: "pdf" };
}

/* ---------- Tables: CSV, Excel, JSON ---------- */

const cellValue = (value) => {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().replace("T00:00:00.000Z", "");
  if (typeof value !== "object") return value;
  if (value.richText) return value.richText.map((part) => part.text).join("");
  if ("result" in value) return cellValue(value.result);
  if ("text" in value) return cellValue(value.text);
  return value.error ?? "";
};

async function readRows(file, extension) {
  if (extension === "csv") {
    const { default: Papa } = await import("papaparse");
    return Papa.parse((await file.text()).replace(/^\uFEFF/, ""), { skipEmptyLines: true }).data;
  }

  if (extension === "json") {
    let data;
    try {
      data = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
    } catch {
      throw new Error("This is not a valid JSON file.");
    }
    const isRecord = (row) => row && typeof row === "object" && !Array.isArray(row);
    if (!Array.isArray(data) || !data.length || !data.every(isRecord)) {
      throw new Error('JSON must be a list of records, like [{"name": "Asha", "marks": 90}].');
    }
    const headers = [...new Set(data.flatMap(Object.keys))];
    const show = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : v);
    return [headers, ...data.map((row) => headers.map((h) => show(Object.hasOwn(row, h) ? row[h] : "")))];
  }

  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer()).catch(() => {
    throw new Error("This Excel file could not be read. It may be damaged or protected.");
  });
  const rows = [];
  book.worksheets[0]?.eachRow((row) => {
    rows.push(Array.from({ length: row.cellCount }, (_, i) => cellValue(row.getCell(i + 1).value)));
  });
  return rows;
}

async function convertTable(file, extension, target) {
  const rows = await readRows(file, extension);
  if (!rows.length) throw new Error("This file has no data.");

  if (target === "csv") {
    const { default: Papa } = await import("papaparse");
    // BOM lets Excel show non-English text correctly
    return { blob: textBlob("\uFEFF" + Papa.unparse(rows, { escapeFormulae: true }), "text/csv"), ext: "csv" };
  }

  if (target === "json") {
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    const seen = new Set();
    const headers = Array.from({ length: width }, (_, i) => {
      const base = String(rows[0][i] ?? "") || `column${i + 1}`;
      let name = base;
      for (let n = 2; seen.has(name); n++) name = `${base}_${n}`;
      seen.add(name);
      return name;
    });
    const records = rows.slice(1).map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""])));
    return { blob: textBlob(JSON.stringify(records, null, 2), "application/json"), ext: "json" };
  }

  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Sheet1").addRows(rows);
  return { blob: new Blob([await book.xlsx.writeBuffer()]), ext: "xlsx" };
}

function convertFile(file, extension, target) {
  if (!CONVERSIONS[extension]?.includes(target)) throw new Error("This conversion is not supported.");
  if (["jpg", "png", "webp", "gif", "bmp"].includes(extension)) return convertImage(file, target);
  if (extension === "pdf") return convertPdf(file, target);
  if (extension === "docx") return convertDocx(file, target);
  if (extension === "txt") return convertText(file);
  return convertTable(file, extension, target);
}

const FileConverter = () => {
  const inputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [targetFormat, setTargetFormat] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const extension = file ? getExtension(file.name) : "";
  const Icon = getFileIcon(extension);

  const handleFile = (selectedFile) => {
    if (!selectedFile || loading) return;

    const problem = !CONVERSIONS[getExtension(selectedFile.name)]
      ? "This file type can't be converted. See the supported types below."
      : selectedFile.size > MAX_SIZE
        ? "This file is too large. The limit is 50 MB."
        : "";

    if (problem) {
      removeFile();
      setError(problem);
      return;
    }

    setFile(selectedFile);
    setTargetFormat("");
    setError("");
    setSuccess(false);
  };

  const removeFile = () => {
    setFile(null);
    setTargetFormat("");
    setError("");
    setSuccess(false);

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const handleConvert = async () => {
    if (!file || !targetFormat) return;

    setLoading(true);
    setError("");
    setSuccess(false);

    try {
      const { blob, ext } = await convertFile(file, extension, targetFormat);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${file.name.replace(/\.[^.]+$/, "")}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      setSuccess(true);
    } catch (err) {
      console.error(err);
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const availableFormats = CONVERSIONS[extension] || [];

  return (
    <main className="relative isolate flex min-h-screen flex-col overflow-hidden bg-[#f6f7f4] px-4 py-7 font-sans text-[#29342c] sm:px-6 sm:py-10">

      {/* Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-[#dfe9df]/70 blur-3xl" />
        <div className="absolute -bottom-48 -right-40 h-[32rem] w-[32rem] rounded-full bg-[#e9ede5]/80 blur-3xl" />
        <div className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(#819283_0.7px,transparent_0.7px)] [background-size:22px_22px]" />
      </div>

      {/* Header */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <Link href="/" className="group inline-flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2e3c32] text-white shadow-sm transition-transform duration-300 group-hover:-rotate-6">
            <FileText className="h-5 w-5" />
          </span>

          <span>
            <span className="block text-sm font-bold tracking-tight text-[#29342c]">
              Paperwise
            </span>
            <span className="block text-[10px] font-semibold tracking-[0.16em] text-[#8a958b]">
              STUDENT PDF TOOLS
            </span>
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-[#e2e8e0] bg-white/70 px-3.5 py-2 text-xs font-medium text-[#718075] transition hover:bg-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to tools
        </Link>
      </header>

      {/* Main */}
      <section className="mx-auto w-full max-w-5xl flex-1 py-14 sm:py-20">

        {/* Heading */}
        <div className="mb-10 text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#dce5dc] bg-white/80 px-3.5 py-2 text-[10px] font-bold tracking-[0.16em] text-[#6e8673] shadow-sm">
            <RefreshCw className="h-3.5 w-3.5" />
            SIMPLE FILE CONVERSION
          </div>

          <h1 className="text-4xl font-semibold tracking-[-0.055em] text-[#27332b] sm:text-5xl">
            File Converter
          </h1>

          <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-[#758077]">
            Convert your files into the formats you need.
            Upload, choose a format, and download.
          </p>
        </div>

        {/* Converter */}
        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-[1fr_1fr]">

          {/* Left: Upload */}
          <div className="flex flex-col rounded-[1.5rem] border border-[#e3e9e1] bg-white/90 p-5 shadow-[0_12px_40px_rgba(40,58,43,0.04)] sm:p-7">

            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#354338]">
                  Upload file
                </h2>
                <p className="mt-1 text-xs text-[#929d93]">
                  Select a file from your device
                </p>
              </div>

              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#edf3ed] text-[#66816c]">
                <Upload className="h-4 w-4" />
              </span>
            </div>

            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            {!file ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFile(e.dataTransfer.files?.[0]);
                }}
                className={`flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 text-center transition-all duration-200 ${
                  isDragging
                    ? "border-[#78917d] bg-[#edf3ed]"
                    : "border-[#dce5dc] bg-[#fafbf9] hover:border-[#9bb09d] hover:bg-[#f5f8f4]"
                }`}
              >
                <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#edf3ed] text-[#66816c]">
                  <Upload className="h-7 w-7" />
                </span>

                <span className="text-sm font-semibold text-[#405747]">
                  Drop your file here
                </span>

                <span className="mt-2 text-xs text-[#929d93]">
                  or click to browse your device
                </span>

                <span className="mt-5 rounded-lg bg-[#2e3c32] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#526c58]">
                  Choose file
                </span>
              </button>
            ) : (
              <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-2xl border border-[#e3e9e1] bg-[#fafbf9] p-5 text-center">

                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#edf3ed] text-[#66816c]">
                  <Icon className="h-8 w-8" />
                </span>

                <h3 className="mt-5 max-w-full break-all text-sm font-semibold text-[#354338]">
                  {file.name}
                </h3>

                <p className="mt-2 text-xs text-[#929d93]">
                  {formatSize(file.size)} · {extension.toUpperCase()}
                </p>

                <button
                  type="button"
                  onClick={removeFile}
                  disabled={loading}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-[#e3e9e1] bg-white px-3 py-2 text-xs font-medium text-[#8b7777] transition hover:border-red-200 hover:text-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                  Remove file
                </button>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2 text-[11px] text-[#929d93]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#88a08c]" />
              Your file stays on your device. Nothing is uploaded.
            </div>
          </div>

          {/* Right: Format */}
          <div className="flex flex-col rounded-[1.5rem] border border-[#e3e9e1] bg-white/90 p-5 shadow-[0_12px_40px_rgba(40,58,43,0.04)] sm:p-7">

            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#354338]">
                  Output format
                </h2>
                <p className="mt-1 text-xs text-[#929d93]">
                  Choose your desired file format
                </p>
              </div>

              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#edf3ed] text-[#66816c]">
                <FileOutput className="h-4 w-4" />
              </span>
            </div>

            <div className="flex flex-1 flex-col">
              <label className="mb-2 text-xs font-semibold text-[#657468]">
                Convert to
              </label>

              <div className="relative">
                <select
                  value={targetFormat}
                  onChange={(e) => {
                    setTargetFormat(e.target.value);
                    setError("");
                    setSuccess(false);
                  }}
                  disabled={!file || loading}
                  className="w-full appearance-none rounded-xl border border-[#e3e9e1] bg-[#fafbf9] px-4 py-3.5 pr-10 text-sm font-medium text-[#405747] outline-none transition focus:border-[#8ca48f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">
                    {file ? "Select output format" : "Upload a file first"}
                  </option>

                  {availableFormats.map((format) => (
                    <option key={format} value={format}>
                      {format.toUpperCase()}
                    </option>
                  ))}
                </select>

                <ArrowDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a958b]" />
              </div>

              {extension === "pdf" && (targetFormat === "jpg" || targetFormat === "png") && (
                <p className="mt-2 text-xs text-[#929d93]">PDFs with several pages download as a ZIP of images.</p>
              )}
              {(extension === "xlsx" && targetFormat) && (
                <p className="mt-2 text-xs text-[#929d93]">Only the first sheet is converted.</p>
              )}

              {/* Conversion Preview */}
              <div className="my-7 flex flex-1 flex-col items-center justify-center rounded-2xl border border-[#e8ede6] bg-[#fafbf9] p-5">

                <div className="flex w-full items-center justify-center gap-3">

                  <div className="flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-[#e3e9e1] bg-white text-[#66816c]">
                    <Icon className="h-6 w-6" />
                    <span className="mt-1 text-[9px] font-bold">
                      {extension ? extension.toUpperCase() : "FILE"}
                    </span>
                  </div>

                  <div className="flex flex-1 items-center justify-center">
                    <div className="h-px flex-1 bg-[#dce5dc]" />
                    <RefreshCw className="mx-2 h-4 w-4 text-[#78917d]" />
                    <div className="h-px flex-1 bg-[#dce5dc]" />
                  </div>

                  <div className={`flex h-16 w-16 flex-col items-center justify-center rounded-xl border ${
                    targetFormat
                      ? "border-[#dce5dc] bg-[#edf3ed] text-[#66816c]"
                      : "border-dashed border-[#dce5dc] bg-white text-[#b3beb3]"
                  }`}>
                    <FileOutput className="h-6 w-6" />
                    <span className="mt-1 text-[9px] font-bold">
                      {targetFormat
                        ? targetFormat.toUpperCase()
                        : "OUTPUT"}
                    </span>
                  </div>
                </div>

                <p className="mt-5 text-xs font-medium text-[#929d93]">
                  {targetFormat
                    ? `Ready to convert to ${targetFormat.toUpperCase()}`
                    : "Your converted file will appear here"}
                </p>
              </div>

              {/* Convert Button */}
              <button
                type="button"
                onClick={handleConvert}
                disabled={!file || !targetFormat || loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2e3c32] px-5 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#526c58] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Converting...
                  </>
                ) : (
                  <>
                    Convert & Download
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {success && (
                <p className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-[#66816c]">
                  <CheckCircle2 className="h-4 w-4" />
                  File converted and downloaded!
                </p>
              )}

              {error && (
                <p className="mt-4 flex items-center justify-center gap-2 text-xs text-red-600">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Supported conversions */}
        <div className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white/90 p-5">
          <h2 className="text-sm font-semibold text-[#354338]">What you can convert</h2>
          <ul className="mt-3 grid gap-2 text-xs text-[#657468] sm:grid-cols-2">
            <li><b>JPG, PNG, WEBP</b> → the other two, or PDF</li>
            <li><b>GIF, BMP</b> → JPG, PNG or PDF</li>
            <li><b>PDF</b> → JPG, PNG or TXT</li>
            <li><b>Word (DOCX)</b> → TXT or HTML</li>
            <li><b>TXT</b> → PDF</li>
            <li><b>CSV, Excel, JSON</b> → each other</li>
          </ul>
        </div>

        {/* Bottom note */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[11px] font-medium text-[#929d93]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#88a08c]" />
            Simple file conversion
          </span>

          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-[#88a08c]" />
            Multiple file formats
          </span>
        </div>
      </section>

      {/* Footer */}
      <footer className="mx-auto w-full max-w-6xl border-t border-[#e5eae3] pt-5 text-center text-[11px] text-[#a0a99f]">
        Paperwise · Make your study material work better for you.
      </footer>
    </main>
  );
};

export default FileConverter;