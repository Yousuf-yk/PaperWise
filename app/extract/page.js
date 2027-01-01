"use client";

import Link from "next/link";
import React, { useState } from "react";
import {
  ArrowLeft,
  UploadCloud,
  FileText,
  Download,
  Loader2,
  CheckSquare,
  FileOutput,
  ShieldCheck,
} from "lucide-react";
import { extractText } from "@/lib/extractText";

const TextExtractorTool = () => {
  const [file, setFile] = useState(null);
  const [pagesPerSheet, setPagesPerSheet] = useState(4);
  const [bwMode, setBwMode] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected && selected.type === "application/pdf") {
      setFile(selected);
    }
  };

  const handleProcess = async () => {
    if (!file) return;
    setIsProcessing(true);

    try {
      const blob = await extractText(file, { pagesPerSheet, bwMode });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `TextFlow_${file.name}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error(error);
      alert(error.message || "Could not extract text.");
    } finally {
      setIsProcessing(false);
    }
  };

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
            All Tools
          </Link>
        </header>

        <section className="mx-auto w-full max-w-4xl flex-1 py-12 sm:py-16">
          <div className="mb-10 flex flex-col items-center text-center">
            <div className="mb-4 inline-flex -rotate-2 items-center gap-1.5 border-[3px] border-black bg-[#FF1E8E] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-white shadow-[4px_4px_0px_0px_#000]">
              <FileOutput className="h-4 w-4" strokeWidth={2.5} />
              Clean PDF Text Flow
            </div>

            <h1 className="text-4xl font-black uppercase tracking-tight text-black sm:text-6xl">
              <span className="inline-block border-[3px] border-black bg-[#A3E635] px-4 py-1 shadow-[6px_6px_0px_0px_#000]">
                Pure Text Extractor
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-lg border-l-4 border-black pl-4 text-left text-sm font-bold leading-relaxed text-black/80 sm:text-base">
              Strip heavy formatting and reflow clean PDF text into compact,
              printer-friendly sheets.
            </p>
          </div>

          <div className="mb-8 h-3 w-full border-y-[3px] border-black bg-[repeating-linear-gradient(-45deg,#FFDE59,#FFDE59_10px,#000_10px,#000_20px)]" />

          <div className="flex flex-col gap-6">
            <div className="flex flex-col overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000]">
              <div className="flex items-center justify-between border-b-[3px] border-black bg-[#FFDE59] px-6 py-4">
                <div>
                  <h2 className="text-lg font-black uppercase tracking-tight text-black">
                    Upload PDF
                  </h2>
                  <p className="text-xs font-bold text-black/80">
                    Select a PDF file to extract clean text
                  </p>
                </div>

                <span className="flex h-10 w-10 items-center justify-center rounded-lg border-[3px] border-black bg-white text-black shadow-[3px_3px_0px_0px_#000]">
                  <UploadCloud className="h-5 w-5" strokeWidth={2.5} />
                </span>
              </div>

              <div className="p-6">
                <div className="flex flex-col items-center justify-center rounded-xl border-[3px] border-dashed border-black bg-[#FFF8DC] p-8 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-xl border-[3px] border-black bg-[#FF1E8E] text-white shadow-[4px_4px_0px_0px_#000]">
                    <UploadCloud className="h-8 w-8" strokeWidth={2.5} />
                  </div>

                  <h3 className="max-w-full break-all text-lg font-black uppercase tracking-tight text-black">
                    {file ? file.name : "Upload PDF to Extract Text"}
                  </h3>

                  <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-md border-[3px] border-black bg-black px-6 py-3 text-xs font-black uppercase tracking-wider text-white shadow-[4px_4px_0px_0px_#A3E635] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_0px_#A3E635] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0px_0px_#A3E635]">
                    <span>{file ? "Change File" : "Select File"}</span>
                    <input
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </label>
                </div>

                <div className="mt-5 flex items-center gap-2 rounded-md border-2 border-black bg-[#FFFDF5] px-3 py-2 text-xs font-bold text-black">
                  <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  Your PDF is processed locally in your browser.
                </div>
              </div>
            </div>

            <div className="flex flex-col overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000]">
              <div className="flex items-center justify-between border-b-[3px] border-black bg-[#00D2FF] px-6 py-4">
                <div>
                  <h2 className="text-lg font-black uppercase tracking-tight text-black">
                    Layout Settings
                  </h2>
                  <p className="text-xs font-bold text-black/80">
                    Customize how extracted text is arranged
                  </p>
                </div>

                <span className="flex h-10 w-10 items-center justify-center rounded-lg border-[3px] border-black bg-white text-black shadow-[3px_3px_0px_0px_#000]">
                  <FileText className="h-5 w-5" strokeWidth={2.5} />
                </span>
              </div>

              <div className="flex flex-col gap-5 p-6">
                <label className="flex cursor-not-allowed items-center gap-3 rounded-lg border-[3px] border-black bg-[#FFF8DC] px-4 py-3 opacity-85">
                  <CheckSquare
                    className="h-6 w-6 shrink-0 text-[#FF1E8E]"
                    strokeWidth={2.5}
                  />
                  <span className="text-sm font-black uppercase tracking-tight text-black">
                    Extract Text to New PDF (Removes Formatting)
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-3 rounded-lg border-[3px] border-black bg-white px-4 py-3 shadow-[3px_3px_0px_0px_#000] transition hover:bg-[#FFF8DC]">
                  <input
                    type="checkbox"
                    checked={bwMode}
                    onChange={(e) => setBwMode(e.target.checked)}
                    className="h-5 w-5 accent-[#FF1E8E]"
                  />
                  <span className="text-sm font-black uppercase tracking-tight text-black">
                    Black & White Text (Ink Saver)
                  </span>
                </label>

                <div className="mt-1 flex flex-col gap-3">
                  <span className="text-xs font-black uppercase tracking-wider text-black">
                    Pages per Sheet
                  </span>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label
                      className={`cursor-pointer rounded-lg border-[3px] border-black p-4 text-center text-sm font-black uppercase tracking-wide transition-all duration-150 ${
                        pagesPerSheet === 2
                          ? "bg-[#FFDE59] text-black shadow-[5px_5px_0px_0px_#000]"
                          : "bg-white text-black/75 shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFF8DC]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pages"
                        value={2}
                        className="hidden"
                        checked={pagesPerSheet === 2}
                        onChange={() => setPagesPerSheet(2)}
                      />
                      2 Pages (Landscape)
                    </label>

                    <label
                      className={`cursor-pointer rounded-lg border-[3px] border-black p-4 text-center text-sm font-black uppercase tracking-wide transition-all duration-150 ${
                        pagesPerSheet === 4
                          ? "bg-[#A3E635] text-black shadow-[5px_5px_0px_0px_#000]"
                          : "bg-white text-black/75 shadow-[3px_3px_0px_0px_#000] hover:bg-[#FFF8DC]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pages"
                        value={4}
                        className="hidden"
                        checked={pagesPerSheet === 4}
                        onChange={() => setPagesPerSheet(4)}
                      />
                      4 Pages (Portrait)
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {file && (
              <button
                type="button"
                onClick={handleProcess}
                disabled={isProcessing}
                className="flex w-full items-center justify-center gap-2 rounded-lg border-[3px] border-black bg-[#FF1E8E] px-6 py-4 text-base font-black uppercase tracking-wider text-white shadow-[5px_5px_0px_0px_#000] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0px_0px_#000] disabled:cursor-not-allowed disabled:bg-black/25 disabled:text-black/50 disabled:shadow-none"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin" strokeWidth={2.5} />
                    Processing & Flowing Text...
                  </>
                ) : (
                  <>
                    <Download className="h-6 w-6" strokeWidth={2.5} />
                    Extract Text & Download
                  </>
                )}
              </button>
            )}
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

export default TextExtractorTool;