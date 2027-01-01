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
  const { canvas, context } = newCanvas(image.width, image.height, target === "jpg" ? "#fff" : null);
  context.drawImage(image, 0, 0);

  if (target !== "pdf") return { blob: await canvasToBlob(canvas, target), ext: target };

  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const png = await doc.embedPng(await (await canvasToBlob(canvas, "png")).arrayBuffer());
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

  const body = new DOMParser().parseFromString(result.value, "text/html").body;
  body.querySelectorAll("a[href]").forEach((a) => {
    if (!/^(https?:|mailto:|#)/i.test(a.getAttribute("href"))) a.removeAttribute("href");
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${body.innerHTML}</body></html>`;
  return { blob: textBlob(html, "text/html"), ext: "html" };
}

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
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#FFFDF5] font-sans text-black">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,#00000018_1px,transparent_1px),linear-gradient(to_bottom,#00000018_1px,transparent_1px)] [background-size:40px_40px]"
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 py-8 sm:px-8 sm:py-10">
        <header className="flex items-center justify-between">
          <Link href="/" className="group inline-flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-lg border-[3px] border-black bg-[#FF1E8E] text-white shadow-[4px_4px_0px_0px_#000] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:shadow-[6px_6px_0px_0px_#000]">
              <FileText className="h-6 w-6" strokeWidth={2.5} />
            </span>

            <span>
              <span className="block text-xl font-black uppercase leading-none tracking-tight text-black">
                Paperwise
              </span>
              <span className="mt-1 inline-block rounded-full border-2 border-black bg-[#A3E635] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                Student PDF Tools
              </span>
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-white px-4 py-2 text-xs font-black uppercase tracking-wide text-black shadow-[4px_4px_0px_0px_#000] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#FFDE59] hover:shadow-[6px_6px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0px_0px_#000]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
            Back to Tools
          </Link>
        </header>

        <section className="mx-auto w-full max-w-5xl flex-1 py-12 sm:py-16">
          <div className="mb-10 flex flex-col items-center text-center">
            <div className="mb-4 inline-flex -rotate-2 items-center gap-1.5 border-[3px] border-black bg-[#00D2FF] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-black shadow-[4px_4px_0px_0px_#000]">
              <RefreshCw className="h-4 w-4" strokeWidth={2.5} />
              Simple File Conversion
            </div>

            <h1 className="text-4xl font-black uppercase tracking-tight text-black sm:text-6xl">
              <span className="inline-block border-[3px] border-black bg-[#FFDE59] px-4 py-1 shadow-[6px_6px_0px_0px_#000]">
                File Converter
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-lg border-l-4 border-black pl-4 text-left text-sm font-bold leading-relaxed text-black/80 sm:text-base">
              Convert your files into the formats you need. Upload, choose a
              format, and download.
            </p>
          </div>

          <div className="mb-8 h-3 w-full border-y-[3px] border-black bg-[repeating-linear-gradient(-45deg,#FFDE59,#FFDE59_10px,#000_10px,#000_20px)]" />

          <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
            <div className="flex flex-col overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000]">
              <div className="flex items-center justify-between border-b-[3px] border-black bg-[#FFDE59] px-6 py-4">
                <div>
                  <h2 className="text-lg font-black uppercase tracking-tight text-black">
                    Upload File
                  </h2>
                  <p className="text-xs font-bold text-black/80">
                    Select a file from your device
                  </p>
                </div>

                <span className="flex h-10 w-10 items-center justify-center rounded-lg border-[3px] border-black bg-white text-black shadow-[3px_3px_0px_0px_#000]">
                  <Upload className="h-5 w-5" strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5 sm:p-6">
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
                    className={`flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-xl border-[3px] border-dashed px-5 text-center transition-all duration-150 ${
                      isDragging
                        ? "border-black bg-[#A3E635]"
                        : "border-black bg-[#FFF8DC] hover:bg-[#FFDE59]/40"
                    }`}
                  >
                    <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-xl border-[3px] border-black bg-[#FF1E8E] text-white shadow-[4px_4px_0px_0px_#000]">
                      <Upload className="h-8 w-8" strokeWidth={2.5} />
                    </span>

                    <span className="text-base font-black uppercase tracking-tight text-black">
                      Drop your file here
                    </span>

                    <span className="mt-1.5 text-xs font-bold text-black/75">
                      or click to browse your device
                    </span>

                    <span className="mt-5 rounded-md border-[3px] border-black bg-black px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[4px_4px_0px_0px_#A3E635]">
                      Choose File
                    </span>
                  </button>
                ) : (
                  <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-xl border-[3px] border-black bg-[#FFF8DC] p-5 text-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-xl border-[3px] border-black bg-[#A3E635] text-black shadow-[4px_4px_0px_0px_#000]">
                      <Icon className="h-8 w-8" strokeWidth={2.5} />
                    </span>

                    <h3 className="mt-5 max-w-full break-all text-sm font-black text-black">
                      {file.name}
                    </h3>

                    <p className="mt-2 inline-block rounded-full border-2 border-black bg-white px-3 py-0.5 text-xs font-black uppercase text-black">
                      {formatSize(file.size)} · {extension.toUpperCase()}
                    </p>

                    <button
                      type="button"
                      onClick={removeFile}
                      disabled={loading}
                      className="mt-5 inline-flex items-center gap-1.5 rounded-md border-[3px] border-black bg-white px-3.5 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] transition hover:bg-[#FF1E8E] hover:text-white disabled:opacity-50"
                    >
                      <X className="h-4 w-4" strokeWidth={2.5} />
                      Remove File
                    </button>
                  </div>
                )}

                <div className="mt-5 flex items-center gap-2 rounded-md border-2 border-black bg-[#FFFDF5] px-3 py-2 text-xs font-bold text-black">
                  <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  Your file stays on your device. Nothing is uploaded.
                </div>
              </div>
            </div>

            <div className="flex flex-col overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000]">
              <div className="flex items-center justify-between border-b-[3px] border-black bg-[#A3E635] px-6 py-4">
                <div>
                  <h2 className="text-lg font-black uppercase tracking-tight text-black">
                    Output Format
                  </h2>
                  <p className="text-xs font-bold text-black/80">
                    Choose your desired file format
                  </p>
                </div>

                <span className="flex h-10 w-10 items-center justify-center rounded-lg border-[3px] border-black bg-white text-black shadow-[3px_3px_0px_0px_#000]">
                  <FileOutput className="h-5 w-5" strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <label className="mb-2 text-xs font-black uppercase tracking-wider text-black">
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
                    className="w-full appearance-none rounded-lg border-[3px] border-black bg-[#FFFDF5] px-4 py-3.5 pr-10 text-sm font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] outline-none transition focus:bg-[#FFDE59] disabled:cursor-not-allowed disabled:opacity-50"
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

                  <ArrowDown
                    className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-black"
                    strokeWidth={2.5}
                  />
                </div>

                {extension === "pdf" && (targetFormat === "jpg" || targetFormat === "png") && (
                  <p className="mt-2.5 text-xs font-bold text-black/75">
                    PDFs with several pages download as a ZIP of images.
                  </p>
                )}
                {extension === "xlsx" && targetFormat && (
                  <p className="mt-2.5 text-xs font-bold text-black/75">
                    Only the first sheet is converted.
                  </p>
                )}

                <div className="my-6 flex flex-1 flex-col items-center justify-center rounded-xl border-[3px] border-black bg-[#FFFDF5] p-5">
                  <div className="flex w-full items-center justify-center gap-3">
                    <div className="flex h-20 w-20 flex-col items-center justify-center rounded-lg border-[3px] border-black bg-[#FFDE59] text-black shadow-[4px_4px_0px_0px_#000]">
                      <Icon className="h-7 w-7" strokeWidth={2.5} />
                      <span className="mt-1 text-[10px] font-black uppercase">
                        {extension ? extension.toUpperCase() : "FILE"}
                      </span>
                    </div>

                    <div className="flex flex-1 items-center justify-center">
                      <div className="h-[3px] flex-1 bg-black" />
                      <span className="mx-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-[#FF1E8E] text-white">
                        <RefreshCw className="h-4 w-4" strokeWidth={2.5} />
                      </span>
                      <div className="h-[3px] flex-1 bg-black" />
                    </div>

                    <div
                      className={`flex h-20 w-20 flex-col items-center justify-center rounded-lg border-[3px] border-black shadow-[4px_4px_0px_0px_#000] ${
                        targetFormat
                          ? "bg-[#00D2FF] text-black"
                          : "border-dashed bg-white text-black/40"
                      }`}
                    >
                      <FileOutput className="h-7 w-7" strokeWidth={2.5} />
                      <span className="mt-1 text-[10px] font-black uppercase">
                        {targetFormat ? targetFormat.toUpperCase() : "OUTPUT"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-5 text-xs font-black uppercase tracking-wide text-black/80">
                    {targetFormat
                      ? `Ready to convert to ${targetFormat.toUpperCase()}`
                      : "Your converted file will appear here"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleConvert}
                  disabled={!file || !targetFormat || loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border-[3px] border-black bg-[#FF1E8E] px-5 py-4 text-sm font-black uppercase tracking-wider text-white shadow-[5px_5px_0px_0px_#000] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0px_0px_#000] disabled:cursor-not-allowed disabled:bg-black/20 disabled:text-black/50 disabled:shadow-none"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="h-5 w-5 animate-spin" strokeWidth={2.5} />
                      Converting...
                    </>
                  ) : (
                    <>
                      Convert & Download
                      <ArrowRight className="h-5 w-5" strokeWidth={2.5} />
                    </>
                  )}
                </button>

                {success && (
                  <p className="mt-4 flex items-center justify-center gap-2 rounded-md border-2 border-black bg-[#A3E635] px-3 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000]">
                    <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
                    File converted and downloaded!
                  </p>
                )}

                {error && (
                  <p className="mt-4 flex items-center justify-center gap-2 rounded-md border-2 border-black bg-[#FF5722] px-3 py-2 text-xs font-black text-white shadow-[3px_3px_0px_0px_#000]">
                    <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                    {error}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000]">
            <div className="border-b-[3px] border-black bg-[#00D2FF] px-5 py-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-black">
                What You Can Convert
              </h2>
            </div>
            <ul className="grid gap-3 p-5 text-xs font-bold text-black sm:grid-cols-2 lg:grid-cols-3">
              <li className="rounded-md border-2 border-black bg-[#FFF8DC] px-3 py-2">
                <b className="font-black">JPG, PNG, WEBP</b> → the other two, or PDF
              </li>
              <li className="rounded-md border-2 border-black bg-[#FFF8DC] px-3 py-2">
                <b className="font-black">GIF, BMP</b> → JPG, PNG or PDF
              </li>
              <li className="rounded-md border-2 border-black bg-[#FFF8DC] px-3 py-2">
                <b className="font-black">PDF</b> → JPG, PNG or TXT
              </li>
              <li className="rounded-md border-2 border-black bg-[#FFF8DC] px-3 py-2">
                <b className="font-black">Word (DOCX)</b> → TXT or HTML
              </li>
              <li className="rounded-md border-2 border-black bg-[#FFF8DC] px-3 py-2">
                <b className="font-black">TXT</b> → PDF
              </li>
              <li className="rounded-md border-2 border-black bg-[#FFF8DC] px-3 py-2">
                <b className="font-black">CSV, Excel, JSON</b> → each other
              </li>
            </ul>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4 text-xs font-black uppercase tracking-wide text-black">
            <span className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-[#A3E635] px-4 py-2.5 shadow-[4px_4px_0px_0px_#000]">
              <ShieldCheck className="h-4 w-4" strokeWidth={2.5} />
              Simple File Conversion
            </span>

            <span className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-[#00D2FF] px-4 py-2.5 shadow-[4px_4px_0px_0px_#000]">
              <FileText className="h-4 w-4" strokeWidth={2.5} />
              Multiple File Formats
            </span>
          </div>
        </section>
      </div>

      <footer className="w-full">
        <div className="h-3 w-full border-t-[3px] border-black bg-[repeating-conic-gradient(#000_0%_25%,#fff_0%_50%)] [background-size:14px_14px]" />
        <div className="bg-black py-4 text-center text-xs font-black uppercase tracking-widest text-white">
          Paperwise · Make your study material work better for you.
        </div>
      </footer>
    </main>
  );
};

export default FileConverter;