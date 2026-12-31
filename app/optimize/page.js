"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import {
  PDFDocument,
  PDFName,
  PDFArray,
  PDFDict,
  PDFNumber,
  PDFStream,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  drawObject,
} from "pdf-lib";
import {
  Download,
  Droplet,
  FileText,
  Grid2X2,
  Minus,
  Plus,
  Loader2,
  RotateCcw,
  UploadCloud,
  ShieldCheck,
  FileUp,
  Sparkles,
} from "lucide-react";
import { loadPdfjs } from "@/lib/pdfjs";
import { toBlackAndWhite } from "@/lib/blackWhite";

const NO_CROP = { top: 0, right: 0, bottom: 0, left: 0 };
const MIN_KEEP = 0.1;
const MAX_PER_SHEET = 64;
const A4 = { width: 595.28, height: 841.89 };
const OPPOSITE = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const clampSide = (crop, side, value) => ({
  ...crop,
  [side]: clamp(value, 0, 1 - MIN_KEEP - crop[OPPOSITE[side]]),
});

const card =
  "rounded-2xl border border-[#e6e8e3] bg-white shadow-[0_8px_30px_rgba(31,41,35,0.045)]";
const muted = "text-[#747d75]";

/* ---------- Open the PDF and read every page size ---------- */

function usePdfDocument(file) {
  const [state, setState] = useState({ doc: null, sizes: [], error: "" });

  useEffect(() => {
    let cancelled = false;
    let task;
    setState({ doc: null, sizes: [], error: "" });

    (async () => {
      const pdfjsLib = await loadPdfjs();
      const data = await file.arrayBuffer();
      if (cancelled) return;
      task = pdfjsLib.getDocument({ data });
      const doc = await task.promise;
      const sizes = [];
      for (let number = 1; number <= doc.numPages; number++) {
        const { width, height } = (await doc.getPage(number)).getViewport({
          scale: 1,
        });
        sizes.push({ width, height });
      }
      if (!cancelled) setState({ doc, sizes, error: "" });
    })().catch((err) => {
      if (cancelled) return;
      setState({
        doc: null,
        sizes: [],
        error:
          err?.name === "PasswordException"
            ? "This PDF is password protected. Remove the password and upload it again."
            : "This PDF could not be opened. It may be damaged.",
      });
    });

    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [file]);

  return state;
}

/* ---------- One page, drawn only while it is near the screen ---------- */

function PageCanvas({ doc, number, grayscale }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "800px 0px" }
    );
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let renderTask;

    doc
      .getPage(number)
      .then((page) => {
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: 1400 / Math.max(base.width, base.height),
        });
        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        renderTask = page.render({ canvas, viewport });
        return renderTask.promise;
      })
      .catch((err) => {
        if (err?.name !== "RenderingCancelledException") console.error(err);
      });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, number, visible]);

  return (
    <div ref={boxRef} className="h-full w-full bg-white">
      {visible && (
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{ filter: grayscale ? "grayscale(1)" : "none" }}
        />
      )}
    </div>
  );
}

/* ---------- Crop handles ---------- */

const HANDLES = [
  { id: "nw", sides: ["top", "left"], x: 0, y: 0, cursor: "nwse-resize" },
  { id: "n", sides: ["top"], x: 0.5, y: 0, cursor: "ns-resize" },
  { id: "ne", sides: ["top", "right"], x: 1, y: 0, cursor: "nesw-resize" },
  { id: "e", sides: ["right"], x: 1, y: 0.5, cursor: "ew-resize" },
  { id: "se", sides: ["bottom", "right"], x: 1, y: 1, cursor: "nwse-resize" },
  { id: "s", sides: ["bottom"], x: 0.5, y: 1, cursor: "ns-resize" },
  { id: "sw", sides: ["bottom", "left"], x: 0, y: 1, cursor: "nesw-resize" },
  { id: "w", sides: ["left"], x: 0, y: 0.5, cursor: "ew-resize" },
];

const LABELS = {
  nw: "Top left corner",
  n: "Top edge",
  ne: "Top right corner",
  e: "Right edge",
  se: "Bottom right corner",
  s: "Bottom edge",
  sw: "Bottom left corner",
  w: "Left edge",
};

function CropPage({ doc, number, size, crop, onChange, grayscale }) {
  const stageRef = useRef(null);
  const dragRef = useRef(null);

  const move = (start, sides, dx, dy) => {
    const delta = { top: dy, bottom: -dy, left: dx, right: -dx };
    onChange(
      sides.reduce(
        (next, side) => clampSide(next, side, start[side] + delta[side]),
        start
      )
    );
  };

  const startDrag = (event, sides) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { sides, x: event.clientX, y: event.clientY, crop };
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const rect = stageRef.current.getBoundingClientRect();
    move(
      drag.crop,
      drag.sides,
      (event.clientX - drag.x) / rect.width,
      (event.clientY - drag.y) / rect.height
    );
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const onKeyDown = (event, sides) => {
    const step = event.shiftKey ? 0.05 : 0.005;
    const movement = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    }[event.key];
    if (!movement) return;
    event.preventDefault();
    move(crop, sides, ...movement);
  };

  const pct = (value) => `${value * 100}%`;
  const keep = {
    top: pct(crop.top),
    right: pct(crop.right),
    bottom: pct(crop.bottom),
    left: pct(crop.left),
  };

  return (
    <figure
      className="mx-auto w-full"
      style={{ maxWidth: `min(420px, ${(62 * size.width) / size.height}vh)` }}
    >
      <div
        ref={stageRef}
        className="relative select-none shadow-lg"
        style={{ aspectRatio: `${size.width} / ${size.height}` }}
      >
        <PageCanvas doc={doc} number={number} grayscale={grayscale} />

        {/* Shaded = will be cut off */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute"
            style={{ ...keep, boxShadow: "0 0 0 9999px rgba(15, 22, 18, 0.5)" }}
          />
        </div>

        {/* Kept area. Only the handles catch touches, so the page still scrolls. */}
        <div
          className="pointer-events-none absolute border-2 border-dashed border-[#52745d]"
          style={keep}
        >
          {HANDLES.map((handle) => (
            <button
              key={handle.id}
              type="button"
              aria-label={`Page ${number}: ${LABELS[handle.id]}. Use arrow keys to adjust.`}
              className="group pointer-events-auto absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a9c7b2]"
              style={{
                left: pct(handle.x),
                top: pct(handle.y),
                cursor: handle.cursor,
              }}
              onPointerDown={(event) => startDrag(event, handle.sides)}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => onKeyDown(event, handle.sides)}
            >
              <span className="h-4 w-4 rounded-[4px] border-2 border-[#52745d] bg-white shadow-md transition-transform group-hover:scale-125" />
            </button>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs font-medium text-[#cfd6d0]">
        Page {number}
      </figcaption>
    </figure>
  );
}

/* ---------- Exact crop controls ---------- */

function CropControls({ page, crop, onChange }) {
  const toMm = (points) => Math.round((points * 25.4) / 72);
  const sides = ["top", "bottom", "left", "right"];

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold tracking-tight text-[#27332b]">
            Trim margins
          </h3>
          <p className={`mt-0.5 text-xs ${muted}`}>
            Fine-tune each edge of the page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(NO_CROP)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#55735e] transition hover:bg-[#f0f5f0]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      <div className="mt-5 space-y-4">
        {sides.map((side) => {
          const length =
            side === "top" || side === "bottom" ? page?.height : page?.width;

          return (
            <label key={side} className="block">
              <span className="flex justify-between text-xs font-semibold text-[#5f6a61]">
                <span className="capitalize">{side}</span>
                <span className="tabular-nums text-[#34483a]">
                  {(crop[side] * 100).toFixed(1)}%
                  {length ? ` · ${toMm(crop[side] * length)} mm` : ""}
                </span>
              </span>
              <input
                type="range"
                min="0"
                max="90"
                step="0.5"
                value={crop[side] * 100}
                onChange={(event) =>
                  onChange(
                    clampSide(crop, side, Number(event.target.value) / 100)
                  )
                }
                className="mt-2 h-1.5 w-full cursor-pointer accent-[#6f8f7a]"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}

function Spinner({ text }) {
  return (
    <div className="flex min-h-[320px] items-center justify-center gap-3 rounded-xl bg-[#f2f5f1] text-sm font-medium text-[#68736a]">
      <Loader2 className="h-5 w-5 animate-spin text-[#6f8f7a]" />
      {text}
    </div>
  );
}

/* ---------- Build the output PDF in the browser ---------- */

/* Best columns, rows and paper direction for any number of pages per sheet */
function bestLayout(count, size) {
  let best;
  for (const [sheetW, sheetH] of [
    [A4.width, A4.height],
    [A4.height, A4.width],
  ]) {
    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols);
      const cellW = sheetW / cols;
      const cellH = sheetH / rows;
      const scale = Math.min(cellW / size.width, cellH / size.height);
      const empty = cols * rows - count;
      if (
        !best ||
        scale > best.scale + 1e-6 ||
        (scale > best.scale - 1e-6 && empty < best.empty)
      ) {
        best = {
          cols,
          rows,
          scale,
          empty,
          // Keep full A4 sheet dimensions so printers/viewers don't add extra letterboxing margins
          sheetW,
          sheetH,
          cellW,
          cellH,
          landscape: sheetW > sheetH,
        };
      }
    }
  }
  return best;
}

/* The part of a page that is kept, in the page's own coordinates */
function keptBox(page, crop) {
  const turns = (((page.getRotation().angle / 90) % 4) + 4) % 4;
  const shown = [crop.top, crop.right, crop.bottom, crop.left];
  const [top, right, bottom, left] = [0, 1, 2, 3].map(
    (i) => shown[(i + turns) % 4]
  );

  const media = page.getMediaBox();
  const box = page.getCropBox();
  const x0 = Math.max(media.x, box.x);
  const y0 = Math.max(media.y, box.y);
  const width = Math.min(media.x + media.width, box.x + box.width) - x0;
  const height = Math.min(media.y + media.height, box.y + box.height) - y0;

  return {
    turns,
    left: x0 + left * width,
    right: x0 + width - right * width,
    bottom: y0 + bottom * height,
    top: y0 + height - top * height,
  };
}

/* Draw highlights, notes and form answers into the page, so they survive the layout */
function stampAnnotations(page) {
  const annots = page.node.Annots();
  if (!annots) return;
  const { context } = page.doc;
  const numbers = (array) =>
    array.asArray().map((_, i) => array.lookup(i, PDFNumber).asNumber());

  for (let index = 0; index < annots.size(); index++) {
    const annot = annots.lookupMaybe(index, PDFDict);
    if (!annot) continue;
    const flags = annot.lookupMaybe(PDFName.of("F"), PDFNumber)?.asNumber() ?? 0;
    if (flags & 2 || flags & 32) continue; // hidden

    const appearances = annot.lookupMaybe(PDFName.of("AP"), PDFDict);
    if (!appearances) continue;
    let ref = appearances.get(PDFName.of("N"));
    let stream = context.lookup(ref);
    if (stream instanceof PDFDict) {
      ref = stream.get(annot.get(PDFName.of("AS")));
      stream = ref && context.lookup(ref);
    }
    if (!(stream instanceof PDFStream)) continue;

    const rect = numbers(annot.lookup(PDFName.of("Rect"), PDFArray));
    const bbox = numbers(stream.dict.lookup(PDFName.of("BBox"), PDFArray));
    const matrix = stream.dict.lookupMaybe(PDFName.of("Matrix"), PDFArray);
    const [a, b, c, d, e, f] = matrix ? numbers(matrix) : [1, 0, 0, 1, 0, 0];
    const corners = [
      [0, 1],
      [2, 1],
      [0, 3],
      [2, 3],
    ].map(([i, j]) => [
      a * bbox[i] + c * bbox[j] + e,
      b * bbox[i] + d * bbox[j] + f,
    ]);
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const sx =
      Math.abs(rect[2] - rect[0]) / (Math.max(...xs) - Math.min(...xs) || 1);
    const sy =
      Math.abs(rect[3] - rect[1]) / (Math.max(...ys) - Math.min(...ys) || 1);

    stream.dict.set(PDFName.of("Subtype"), PDFName.of("Form"));
    const name = page.node.newXObject("Annot", ref);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        sx,
        0,
        0,
        sy,
        Math.min(rect[0], rect[2]) - Math.min(...xs) * sx,
        Math.min(rect[1], rect[3]) - Math.min(...ys) * sy
      ),
      drawObject(name),
      popGraphicsState()
    );
  }
}

async function buildPdf(file, crop, perSheet) {
  const cropped = Object.values(crop).some((value) => value > 0);
  if (!cropped && perSheet === 1) return file;

  const source = await PDFDocument.load(await file.arrayBuffer());
  const pages = source.getPages();
  const boxes = pages.map((page) => keptBox(page, crop));

  // 1 per sheet: just shrink the page boxes, which keeps links working
  if (perSheet === 1) {
    pages.forEach((page, i) => {
      const { left, bottom, right, top } = boxes[i];
      for (const set of [
        "setMediaBox",
        "setCropBox",
        "setTrimBox",
        "setBleedBox",
        "setArtBox",
      ]) {
        page[set](left, bottom, right - left, top - bottom);
      }
    });
    return new Blob([await source.save()], { type: "application/pdf" });
  }

  const output = await PDFDocument.create();
  pages.forEach(stampAnnotations);

  const filled = pages
    .map((_, i) => i)
    .filter((i) => pages[i].node.Contents()); // skip blank pages
  const embedded = await output.embedPages(
    filled.map((i) => pages[i]),
    filled.map((i) => boxes[i])
  );
  const byIndex = new Map(filled.map((pageIndex, i) => [pageIndex, embedded[i]]));

  const sizeOf = ({ left, right, top, bottom, turns }) =>
    turns % 2
      ? { width: top - bottom, height: right - left }
      : { width: right - left, height: top - bottom };

  // Use the largest cropped page dimensions across the PDF so mixed page sizes fit properly
  const refSize = boxes.reduce(
    (acc, box) => {
      const s = sizeOf(box);
      return {
        width: Math.max(acc.width, s.width),
        height: Math.max(acc.height, s.height),
      };
    },
    { width: 1, height: 1 }
  );

  const layout = bestLayout(perSheet, refSize);

  let sheet;
  pages.forEach((_, i) => {
    const slot = i % perSheet;
    if (slot === 0) sheet = output.addPage([layout.sheetW, layout.sheetH]);
    const item = byIndex.get(i);
    if (!item) return;

    const size = sizeOf(boxes[i]);
    const scale = Math.min(
      layout.cellW / size.width,
      layout.cellH / size.height
    );
    const x =
      (slot % layout.cols) * layout.cellW +
      (layout.cellW - size.width * scale) / 2;
    const y =
      layout.sheetH -
      (Math.floor(slot / layout.cols) + 1) * layout.cellH +
      (layout.cellH - size.height * scale) / 2;

    const w = item.width * scale;
    const h = item.height * scale;
    const { turns } = boxes[i];
    const [ox, oy] = [
      [0, 0],
      [0, w],
      [w, h],
      [h, 0],
    ][turns];

    sheet.drawPage(item, {
      x: x + ox,
      y: y + oy,
      xScale: scale,
      yScale: scale,
      rotate: degrees(-90 * turns),
    });
  });

  return new Blob([await output.save()], { type: "application/pdf" });
}

const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

function Uploader({ onSelect }) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");

  const handleFile = (file) => {
    if (!file) return;

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("That file doesn't look like a PDF. Please choose a PDF.");
      return;
    }

    setError("");
    onSelect(file);
  };

  return (
    <section className="mx-auto w-full max-w-4xl px-4 pb-20 pt-12 sm:pt-20">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#dce5dc] bg-white text-[#587560] shadow-sm">
          <Sparkles className="h-6 w-6" />
        </div>
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#718678]">
          A smarter way to print
        </p>
        <h2 className="text-4xl font-semibold tracking-[-0.045em] text-[#263129] sm:text-6xl">
          Make every page
          <span className="block text-[#718b78]">go further.</span>
        </h2>
        <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-[#737d74] sm:text-base">
          Clean up PDF margins, save ink, and fit more notes onto fewer sheets.
          Everything starts right here in your browser.
        </p>
      </div>

      <label
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setIsDragging(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          handleFile(event.dataTransfer.files?.[0]);
        }}
        className={`mx-auto mt-10 flex max-w-2xl cursor-pointer flex-col items-center rounded-3xl border border-dashed px-6 py-12 text-center transition duration-300 sm:py-16 ${
          isDragging
            ? "scale-[1.01] border-[#6f8f7a] bg-[#edf3ed] shadow-lg"
            : "border-[#cbd7cc] bg-white/80 hover:border-[#789681] hover:bg-white hover:shadow-[0_16px_45px_rgba(45,65,48,0.07)]"
        }`}
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#edf3ed] text-[#5e7d66]">
          <UploadCloud className="h-8 w-8" />
        </span>
        <span className="mt-5 text-lg font-semibold tracking-tight text-[#2d3930]">
          Drop your PDF here
        </span>
        <span className="mt-1.5 text-sm text-[#89928a]">
          or browse files from your device
        </span>
        <span className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2d3930] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#405548]">
          <FileUp className="h-4 w-4" />
          Choose PDF
        </span>
        <span className="mt-4 text-[11px] font-medium uppercase tracking-[0.12em] text-[#a0a8a1]">
          PDF files only
        </span>
        <input
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          onChange={(event) => {
            handleFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>

      {error && (
        <p
          role="alert"
          className="mx-auto mt-4 max-w-2xl text-center text-sm font-medium text-rose-700"
        >
          {error}
        </p>
      )}

      <div className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-medium text-[#89938a]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#789681]" />
          Files processed securely
        </span>
        <span className="inline-flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-[#789681]" />
          No account required
        </span>
      </div>
    </section>
  );
}

function Toggle({ icon: Icon, title, description, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition duration-200 ${
        checked
          ? "border-[#cbd9cd] bg-[#f3f7f2]"
          : "border-[#e8ebe6] bg-white hover:bg-[#fafbf9]"
      }`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf3ed] text-[#63806a]">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[#344037]">
          {title}
        </span>
        {description && (
          <span className="mt-0.5 block text-xs leading-5 text-[#89928a]">
            {description}
          </span>
        )}
      </span>
      <span
        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#6f8f7a]" : "bg-[#dce1dc]"
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </span>
    </button>
  );
}

/* ---------- Pages per sheet ---------- */

function PerSheetPicker({ value, onChange, size }) {
  const [text, setText] = useState(String(value));
  const set = (next) => {
    const safe = clamp(Math.round(next) || 1, 1, MAX_PER_SHEET);
    setText(String(safe));
    onChange(safe);
  };
  const layout = size && bestLayout(value, size);
  const stepClass =
    "flex h-10 w-10 items-center justify-center rounded-xl border border-[#e6e8e3] hover:bg-[#f4f7f3] disabled:opacity-35";

  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-bold text-[#27332b]">
        <Grid2X2 className="h-4 w-4 text-[#718b78]" /> Pages per sheet
      </h3>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className={stepClass}
          disabled={value <= 1}
          onClick={() => set(value - 1)}
          aria-label="Fewer pages per sheet"
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="number"
          min="1"
          max={MAX_PER_SHEET}
          value={text}
          aria-label="Pages per sheet"
          onChange={(event) => {
            setText(event.target.value);
            const number = Number(event.target.value);
            if (
              Number.isInteger(number) &&
              number >= 1 &&
              number <= MAX_PER_SHEET
            )
              onChange(number);
          }}
          onBlur={() => set(Number(text))}
          className="h-10 w-full min-w-0 rounded-xl border border-[#e6e8e3] text-center font-bold"
        />
        <button
          type="button"
          className={stepClass}
          disabled={value >= MAX_PER_SHEET}
          onClick={() => set(value + 1)}
          aria-label="More pages per sheet"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 flex gap-1.5">
        {[1, 2, 4, 6, 9].map((number) => (
          <button
            key={number}
            type="button"
            onClick={() => set(number)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
              value === number
                ? "bg-[#2e3c32] text-white"
                : "bg-[#f0f5ef] text-[#55735e]"
            }`}
          >
            {number}
          </button>
        ))}
      </div>
      {layout && value > 1 && (
        <p className={`mt-2 text-xs ${muted}`}>
          {layout.cols} across × {layout.rows} down,{" "}
          {layout.landscape ? "landscape" : "portrait"} A4
          {value > 9 ? ". Text may be very small." : ""}
        </p>
      )}
    </div>
  );
}

/* ---------- Pages on the left, controls on the right ---------- */

function Workspace({ file, onRemove }) {
  const [crop, setCrop] = useState(NO_CROP);
  const [perSheet, setPerSheet] = useState(4);
  const [blackWhite, setBlackWhite] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processError, setProcessError] = useState("");
  const { doc, sizes, error } = usePdfDocument(file);

  const first = sizes[0];
  const keptSize = first && {
    width: first.width * (1 - crop.left - crop.right),
    height: first.height * (1 - crop.top - crop.bottom),
  };

  const handleDownload = async () => {
    setIsProcessing(true);
    setProcessError("");

    try {
      let result = await buildPdf(file, crop, perSheet);

      if (blackWhite) result = await toBlackAndWhite(result);

      const url = URL.createObjectURL(result);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Optimized_${file.name}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error(err);
      setProcessError(
        /encrypted/i.test(err?.message)
          ? "This PDF is protected, so it can't be changed. Please use an unprotected copy."
          : "The PDF could not be created."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 space-y-5 self-start rounded-2xl bg-[#3a423c] px-4 py-5">
        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 p-4 text-sm font-medium text-rose-700"
          >
            {error}
          </p>
        ) : doc ? (
          sizes.map((size, i) => (
            <CropPage
              key={i}
              doc={doc}
              number={i + 1}
              size={size}
              crop={crop}
              onChange={setCrop}
              grayscale={blackWhite}
            />
          ))
        ) : (
          <Spinner text="Opening your PDF…" />
        )}
      </section>

      <aside
        className={`${card} order-first space-y-6 self-start p-5 lg:sticky lg:top-24 lg:order-last lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#2e3931]">
            {file.name}
          </p>
          <p className="mt-0.5 text-xs text-[#929b93]">
            {formatSize(file.size)}
            {sizes.length ? ` · ${sizes.length} pages` : ""} ·{" "}
            <button
              type="button"
              onClick={onRemove}
              className="font-semibold text-[#55735e] hover:underline"
            >
              Change file
            </button>
          </p>
        </div>

        <CropControls page={first} crop={crop} onChange={setCrop} />
        <PerSheetPicker
          value={perSheet}
          onChange={setPerSheet}
          size={keptSize}
        />
        <Toggle
          icon={Droplet}
          title="Black and white"
          description="Saves colour ink."
          checked={blackWhite}
          onChange={setBlackWhite}
        />

        <div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isProcessing || !doc}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2e3c32] text-sm font-semibold text-white hover:bg-[#405748] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Preparing your
                PDF…
              </>
            ) : (
              <>
                <Download className="h-4 w-4" /> Download PDF
              </>
            )}
          </button>
          {processError && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700"
            >
              {processError}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

export default function PdfOptimizerPage() {
  const [file, setFile] = useState(null);

  return (
    <div className="min-h-screen bg-[#f6f7f4] font-sans text-[#29342c] antialiased selection:bg-[#dce8dd] selection:text-[#2e4935]">
      <Link href="/" className="block px-4 py-2 text-sm font-semibold text-[#55735e]">
        ← All tools
      </Link>
      <header className="sticky top-0 z-50 border-b border-[#e6eae4] bg-[#f8f9f6]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2e3c32] text-white shadow-sm">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-[#29342c] sm:text-base">
                Paperwise
              </h1>
              <p className="text-[10px] font-medium tracking-[0.08em] text-[#8a958b]">
                PDF OPTIMIZER
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-[#e4e9e2] bg-white/70 px-3 py-1.5 text-[11px] font-medium text-[#78867b] sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-[#789681]" />
            Simple. Private. Efficient.
          </div>
          {file && (
            <button
              type="button"
              onClick={() => setFile(null)}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-[#718678] transition hover:bg-[#edf3ed] hover:text-[#34483a]"
            >
              New file
            </button>
          )}
        </div>
      </header>

      <main>
        {file ? (
          <Workspace
            key={`${file.name}-${file.size}-${file.lastModified}`}
            file={file}
            onRemove={() => setFile(null)}
          />
        ) : (
          <Uploader onSelect={setFile} />
        )}
      </main>

      <footer className="border-t border-[#e8ebe6] px-4 py-5 text-center text-[11px] text-[#a0a8a1]">
        Made for clearer notes and fewer printed pages.
      </footer>
    </div>
  );
}
