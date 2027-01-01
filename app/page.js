import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  FileText,
  Scissors,
  FileOutput,
  ShieldCheck,
  Sparkles,
  Layers3,
  RefreshCw,
} from "lucide-react";

const tools = [
  {
    to: "/optimize",
    icon: Scissors,
    title: "PDF Resizer",
    description: "Adjust margins and pages for printing",
    headerBg: "bg-[#FFDE59]",
    iconBg: "bg-[#FFDE59]",
    badge: "POPULAR",
    badgeBg: "bg-white",
  },
  {
    to: "/extract",
    icon: FileOutput,
    title: "Text Extraction",
    description: "Extract clean text from PDFs",
    headerBg: "bg-[#A3E635]",
    iconBg: "bg-[#FF1E8E]",
    iconColor: "text-white",
  },
  {
    to: "/convert",
    icon: RefreshCw,
    title: "File Converter",
    description: "Convert files into different formats",
    headerBg: "bg-[#00D2FF]",
    iconBg: "bg-[#FF6B35]",
    iconColor: "text-black",
  },
];

const Home = () => {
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

          <div className="hidden rotate-2 items-center gap-2 border-[3px] border-black bg-[#FFDE59] px-4 py-2 text-xs font-black uppercase leading-tight tracking-wide text-black shadow-[4px_4px_0px_0px_#000] sm:inline-flex">
            <ShieldCheck className="h-5 w-5 shrink-0" strokeWidth={2.5} />
            <span>
              Simple. Private.
              <br />
              Efficient.
            </span>
          </div>
        </header>

        <section className="relative flex flex-1 flex-col justify-center py-14 sm:py-20">
          <div className="relative mx-auto mb-12 flex max-w-4xl flex-col items-center text-center">
            <div className="mb-5 inline-flex -rotate-3 items-center gap-1.5 border-[3px] border-black bg-[#FF5722] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-black shadow-[4px_4px_0px_0px_#000]">
              <Sparkles className="h-4 w-4" strokeWidth={2.5} />
              Your PDF Workspace
            </div>

            <h1 className="text-4xl font-black uppercase leading-[1.05] tracking-tight text-black sm:text-6xl lg:text-7xl">
              Less paper clutter.
              <span className="relative mt-4 inline-block -rotate-1 border-[3px] border-black bg-[#A3E635] px-4 py-2 shadow-[6px_6px_0px_0px_#000]">
                More room to focus.
              </span>
            </h1>

            <div className="mx-auto mt-3 h-3 w-full max-w-2xl border-[3px] border-t-0 border-black bg-[repeating-conic-gradient(#000_0%_25%,#fff_0%_50%)] [background-size:12px_12px]" />

            <div className="mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-4 border-[3px] border-black bg-[#FFF8DC] px-6 py-4 text-left shadow-[6px_6px_0px_0px_#000]">
              <p className="flex-1 text-sm font-bold leading-relaxed text-black sm:text-base">
                Simple tools to organize, optimize, and work with your PDFs.
                Everything you need, without the unnecessary complexity.
              </p>
              <span className="rotate-2 rounded-md border-2 border-black bg-white px-3 py-1 text-xs font-black uppercase tracking-wide text-black shadow-[2px_2px_0px_0px_#000]">
                100% Free
              </span>
            </div>
          </div>

          <div className="mb-8 flex items-center gap-4">
            <div className="h-3 flex-1 border-y-[3px] border-black bg-[repeating-linear-gradient(-45deg,#FFDE59,#FFDE59_10px,#000_10px,#000_20px)]" />
          </div>

          <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="inline-block border-b-[4px] border-[#FF1E8E] text-2xl font-black uppercase tracking-tight text-black">
                  Explore Tools
                </h2>
                <p className="mt-1 text-xs font-bold text-black/80">
                  Choose a tool to get started
                </p>
              </div>

              <span className="rounded-full border-[3px] border-black bg-[#FF1E8E] px-4 py-1 text-xs font-black uppercase tabular-nums tracking-wider text-white shadow-[3px_3px_0px_0px_#000]">
                {String(tools.length).padStart(2, "0")} Tools
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => {
                const Icon = tool.icon;

                return (
                  <Link
                    key={tool.to}
                    href={tool.to}
                    className="group relative flex flex-col overflow-hidden rounded-xl border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000] transition-all duration-150 hover:-translate-x-1 hover:-translate-y-1 hover:shadow-[10px_10px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0px_0px_#000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black"
                  >
                    {tool.badge && (
                      <span
                        className={`absolute right-3 top-3 z-10 rotate-6 border-2 border-black px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-black shadow-[2px_2px_0px_0px_#000] ${tool.badgeBg}`}
                      >
                        {tool.badge}
                      </span>
                    )}

                    <div
                      className={`flex h-20 items-end border-b-[3px] border-black px-5 pb-3 ${tool.headerBg}`}
                    >
                      <span
                        className={`flex h-12 w-12 items-center justify-center rounded-lg border-[3px] border-black shadow-[3px_3px_0px_0px_#000] ${tool.iconBg} ${tool.iconColor || "text-black"}`}
                      >
                        <Icon className="h-6 w-6" strokeWidth={2.5} />
                      </span>
                    </div>

                    <div className="flex flex-1 items-end justify-between gap-4 p-5">
                      <div>
                        <h3 className="text-lg font-black uppercase tracking-tight text-black">
                          {tool.title}
                        </h3>
                        <p className="mt-1 text-xs font-bold leading-5 text-black/75">
                          {tool.description}
                        </p>
                      </div>

                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border-[3px] border-black bg-white text-black transition-colors duration-150 group-hover:bg-black group-hover:text-white">
                        <ArrowUpRight className="h-5 w-5" strokeWidth={2.5} />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-4 text-xs font-black uppercase tracking-wide text-black">
            <span className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-[#A3E635] px-4 py-2.5 shadow-[4px_4px_0px_0px_#000]">
              <ShieldCheck className="h-4 w-4" strokeWidth={2.5} />
              Straightforward Tools
            </span>

            <span className="inline-flex items-center gap-2 rounded-md border-[3px] border-black bg-[#00D2FF] px-4 py-2.5 shadow-[4px_4px_0px_0px_#000]">
              <Layers3 className="h-4 w-4" strokeWidth={2.5} />
              Built for Students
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

export default Home;