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
  ArrowLeft,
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
  "rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000]";
const muted = "text-black/75";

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
        className="relative select-none border-[3px] border-black shadow-[6px_6px_0px_0px_#000]"
        style={{ aspectRatio: `${size.width} / ${size.height}` }}
      >
        <PageCanvas doc={doc} number={number} grayscale={grayscale} />

        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute"
            style={{ ...keep, boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.55)" }}
          />
        </div>

        <div
          className="pointer-events-none absolute border-2 border-dashed border-[#FF1E8E]"
          style={keep}
        >
          {HANDLES.map((handle) => (
            <button
              key={handle.id}
              type="button"
              aria-label={`Page ${number}: ${LABELS[handle.id]}. Use arrow keys to adjust.`}
              className="group pointer-events-auto absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFDE59]"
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
              <span className="h-4 w-4 rounded-none border-2 border-black bg-[#FFDE59] shadow-[2px_2px_0px_0px_#000] transition-transform group-hover:scale-125 group-hover:bg-[#A3E635]" />
            </button>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-center">
        <span className="inline-block rounded-full border-2 border-black bg-white px-3 py-0.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000]">
          Page {number}
        </span>
      </figcaption>
    </figure>
  );
}

function CropControls({ page, crop, onChange }) {
  const toMm = (points) => Math.round((points * 25.4) / 72);
  const sides = ["top", "bottom", "left", "right"];

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black uppercase tracking-tight text-black">
            Trim margins
          </h3>
          <p className={`mt-0.5 text-xs font-bold ${muted}`}>
            Fine-tune each edge of the page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(NO_CROP)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 border-black bg-[#FFDE59] px-2.5 py-1.5 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] transition hover:bg-[#A3E635]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.5} />
          Reset
        </button>
      </div>

      <div className="mt-5 space-y-4">
        {sides.map((side) => {
          const length =
            side === "top" || side === "bottom" ? page?.height : page?.width;

          return (
            <label key={side} className="block">
              <span className="flex justify-between text-xs font-black uppercase text-black">
                <span>{side}</span>
                <span className="tabular-nums">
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
                className="mt-2 h-2 w-full cursor-pointer accent-[#FF1E8E]"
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
    <div className="flex min-h-[320px] items-center justify-center gap-3 rounded-xl border-[3px] border-black bg-[#FFF8DC] text-sm font-black uppercase tracking-wide text-black shadow-[4px_4px_0px_0px_#000]">
      <Loader2 className="h-5 w-5 animate-spin text-[#FF1E8E]" strokeWidth={2.5} />
      {text}
    </div>
  );
}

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
    if (flags & 2 || flags & 32) continue;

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
    .filter((i) => pages[i].node.Contents());
  const embedded = await output.embedPages(
    filled.map((i) => pages[i]),
    filled.map((i) => boxes[i])
  );
  const byIndex = new Map(filled.map((pageIndex, i) => [pageIndex, embedded[i]]));

  const sizeOf = ({ left, right, top, bottom, turns }) =>
    turns % 2
      ? { width: top - bottom, height: right - left }
      : { width: right - left, height: top - bottom };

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
    <section className="mx-auto w-full max-w-4xl px-5 pb-16 pt-12 sm:pt-16">
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <div className="mb-5 inline-flex -rotate-2 items-center gap-1.5 border-[3px] border-black bg-[#FFDE59] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-black shadow-[4px_4px_0px_0px_#000]">
          <Sparkles className="h-4 w-4" strokeWidth={2.5} />
          A smarter way to print
        </div>

        <h2 className="text-4xl font-black uppercase leading-[1.05] tracking-tight text-black sm:text-6xl">
          Make every page
          <span className="mt-3 inline-block -rotate-1 border-[3px] border-black bg-[#A3E635] px-4 py-1 shadow-[6px_6px_0px_0px_#000]">
            go further.
          </span>
        </h2>

        <p className="mx-auto mt-6 max-w-lg border-l-4 border-black pl-4 text-left text-sm font-bold leading-relaxed text-black/80 sm:text-base">
          Clean up PDF margins, save ink, and fit more notes onto fewer sheets.
          Everything starts right here in your browser.
        </p>
      </div>

      <div className="mx-auto my-8 h-3 max-w-2xl border-y-[3px] border-black bg-[repeating-linear-gradient(-45deg,#FFDE59,#FFDE59_10px,#000_10px,#000_20px)]" />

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
        className={`mx-auto flex max-w-2xl cursor-pointer flex-col items-center rounded-xl border-[3px] border-dashed px-6 py-12 text-center shadow-[6px_6px_0px_0px_#000] transition-all duration-150 sm:py-16 ${
          isDragging
            ? "scale-[1.01] border-black bg-[#A3E635]"
            : "border-black bg-[#FFF8DC] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#FFDE59]/40 hover:shadow-[9px_9px_0px_0px_#000]"
        }`}
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-xl border-[3px] border-black bg-[#FF1E8E] text-white shadow-[4px_4px_0px_0px_#000]">
          <UploadCloud className="h-8 w-8" strokeWidth={2.5} />
        </span>
        <span className="mt-5 text-xl font-black uppercase tracking-tight text-black">
          Drop your PDF here
        </span>
        <span className="mt-1.5 text-sm font-bold text-black/75">
          or browse files from your device
        </span>
        <span className="mt-6 inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-black px-6 py-3 text-xs font-black uppercase tracking-wider text-white shadow-[4px_4px_0px_0px_#A3E635]">
          <FileUp className="h-4 w-4" strokeWidth={2.5} />
          Choose PDF
        </span>
        <span className="mt-4 rounded-full border-2 border-black bg-white px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-black">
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
          className="mx-auto mt-4 max-w-2xl rounded-md border-[3px] border-black bg-[#FF5722] p-3 text-center text-sm font-black text-white shadow-[4px_4px_0px_0px_#000]"
        >
          {error}
        </p>
      )}

      <div className="mx-auto mt-10 flex max-w-2xl flex-wrap items-center justify-center gap-4 text-xs font-black uppercase tracking-wide text-black">
        <span className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-[#A3E635] px-4 py-2.5 shadow-[4px_4px_0px_0px_#000]">
          <ShieldCheck className="h-4 w-4" strokeWidth={2.5} />
          Files processed securely
        </span>
        <span className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-[#00D2FF] px-4 py-2.5 shadow-[4px_4px_0px_0px_#000]">
          <FileText className="h-4 w-4" strokeWidth={2.5} />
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
      className={`flex w-full items-center gap-3 rounded-lg border-[3px] border-black p-3.5 text-left transition-all duration-150 ${
        checked
          ? "bg-[#A3E635] shadow-[4px_4px_0px_0px_#000]"
          : "bg-white shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFF8DC]"
      }`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border-2 border-black bg-white text-black">
        <Icon className="h-5 w-5" strokeWidth={2.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-black uppercase tracking-tight text-black">
          {title}
        </span>
        {description && (
          <span className="mt-0.5 block text-xs font-bold leading-5 text-black/75">
            {description}
          </span>
        )}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-black transition-colors ${
          checked ? "bg-black" : "bg-white"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full border-2 border-black transition-transform ${
            checked
              ? "translate-x-5 bg-[#FFDE59]"
              : "translate-x-0.5 bg-[#FF1E8E]"
          }`}
        />
      </span>
    </button>
  );
}

function PerSheetPicker({ value, onChange, size }) {
  const [text, setText] = useState(String(value));
  const set = (next) => {
    const safe = clamp(Math.round(next) || 1, 1, MAX_PER_SHEET);
    setText(String(safe));
    onChange(safe);
  };
  const layout = size && bestLayout(value, size);
  const stepClass =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-md border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] transition hover:bg-[#FFDE59] disabled:opacity-40";

  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-tight text-black">
        <Grid2X2 className="h-4 w-4 text-[#FF1E8E]" strokeWidth={2.5} /> Pages per sheet
      </h3>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className={stepClass}
          disabled={value <= 1}
          onClick={() => set(value - 1)}
          aria-label="Fewer pages per sheet"
        >
          <Minus className="h-4 w-4" strokeWidth={2.5} />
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
          className="h-10 w-full min-w-0 rounded-md border-2 border-black bg-[#FFFDF5] text-center text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] outline-none focus:bg-[#FFDE59]"
        />
        <button
          type="button"
          className={stepClass}
          disabled={value >= MAX_PER_SHEET}
          onClick={() => set(value + 1)}
          aria-label="More pages per sheet"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
        </button>
      </div>
      <div className="mt-2.5 flex gap-1.5">
        {[1, 2, 4, 6, 9].map((number) => (
          <button
            key={number}
            type="button"
            onClick={() => set(number)}
            className={`flex-1 rounded-md border-2 border-black py-1.5 text-xs font-black transition ${
              value === number
                ? "bg-[#00D2FF] text-black shadow-[2px_2px_0px_0px_#000]"
                : "bg-white text-black/80 hover:bg-[#FFF8DC]"
            }`}
          >
            {number}
          </button>
        ))}
      </div>
      {layout && value > 1 && (
        <p className={`mt-2 text-xs font-bold ${muted}`}>
          {layout.cols} across × {layout.rows} down,{" "}
          {layout.landscape ? "landscape" : "portrait"} A4
          {value > 9 ? ". Text may be very small." : ""}
        </p>
      )}
    </div>
  );
}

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
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 space-y-6 self-start rounded-xl border-[3px] border-black bg-[#1F2421] px-5 py-6 shadow-[6px_6px_0px_0px_#000]">
        {error ? (
          <p
            role="alert"
            className="rounded-md border-[3px] border-black bg-[#FF5722] p-4 text-sm font-black text-white shadow-[4px_4px_0px_0px_#000]"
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
        className={`${card} order-first space-y-6 self-start overflow-hidden p-0 lg:sticky lg:top-24 lg:order-last lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`}
      >
        <div className="border-b-[3px] border-black bg-[#FFDE59] px-5 py-4">
          <p className="truncate text-sm font-black text-black">
            {file.name}
          </p>
          <p className="mt-1 text-xs font-bold text-black/80">
            {formatSize(file.size)}
            {sizes.length ? ` · ${sizes.length} pages` : ""} ·{" "}
            <button
              type="button"
              onClick={onRemove}
              className="font-black underline hover:text-[#FF1E8E]"
            >
              Change file
            </button>
          </p>
        </div>

        <div className="space-y-6 p-5 pt-0">
          <CropControls page={first} crop={crop} onChange={setCrop} />
          <div className="h-[3px] w-full bg-black" />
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
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border-[3px] border-black bg-[#FF1E8E] px-5 py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-[5px_5px_0px_0px_#000] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0px_0px_#000] disabled:cursor-not-allowed disabled:bg-black/25 disabled:text-black/50 disabled:shadow-none"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.5} /> Preparing your PDF…
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" strokeWidth={2.5} /> Download PDF
                </>
              )}
            </button>
            {processError && (
              <p
                role="alert"
                className="mt-3 rounded-md border-2 border-black bg-[#FF5722] p-3 text-xs font-black text-white shadow-[3px_3px_0px_0px_#000]"
              >
                {processError}
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default function PdfOptimizerPage() {
  const [file, setFile] = useState(null);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#FFFDF5] font-sans text-black antialiased">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,#00000018_1px,transparent_1px),linear-gradient(to_bottom,#00000018_1px,transparent_1px)] [background-size:40px_40px]"
      />

      <header className="sticky top-0 z-50 border-b-[3px] border-black bg-[#FFFDF5]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-8">
          <Link href="/" className="group inline-flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-lg border-[3px] border-black bg-[#FF1E8E] text-white shadow-[4px_4px_0px_0px_#000] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:shadow-[6px_6px_0px_0px_#000]">
              <FileText className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <div>
              <h1 className="text-lg font-black uppercase leading-none tracking-tight text-black">
                Paperwise
              </h1>
              <p className="mt-1 inline-block rounded-full border-2 border-black bg-[#A3E635] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                PDF Optimizer
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-md border-[3px] border-black bg-[#FFDE59] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wide text-black shadow-[3px_3px_0px_0px_#000] sm:flex">
              <ShieldCheck className="h-4 w-4" strokeWidth={2.5} />
              Simple. Private. Efficient.
            </div>

            {file ? (
              <button
                type="button"
                onClick={() => setFile(null)}
                className="inline-flex items-center gap-1.5 rounded-md border-[3px] border-black bg-white px-3.5 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] transition hover:bg-[#00D2FF]"
              >
                New file
              </button>
            ) : (
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-white px-3.5 py-2 text-xs font-black uppercase tracking-wide text-black shadow-[3px_3px_0px_0px_#000] transition hover:bg-[#FFDE59]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
                All Tools
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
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

      <footer className="mt-auto w-full">
        <div className="h-3 w-full border-t-[3px] border-black bg-[repeating-conic-gradient(#000_0%_25%,#fff_0%_50%)] [background-size:14px_14px]" />
        <div className="bg-black py-4 text-center text-xs font-black uppercase tracking-widest text-white">
          Paperwise · Make your study material work better for you.
        </div>
      </footer>
    </div>
  );
}