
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
  },
  {
    to: "/extract",
    icon: FileOutput,
    title: "Text Extraction",
    description: "Extract clean text from PDFs",
  },

  {
  to: "/convert",
  icon: RefreshCw,
  title: "File Converter",
  description: "Convert files into different formats",
},
  // Add more tools here
  // {
  //   to: "/merge",
  //   icon: FileText,
  //   title: "PDF Merger",
  //   description: "Combine multiple PDF files",
  // },
];

const Home = () => {
  return (
    <main className="relative isolate flex min-h-screen flex-col overflow-hidden bg-[#f6f7f4] px-5 py-8 font-sans text-[#29342c] sm:px-8 sm:py-10">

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

        <div className="hidden items-center gap-2 rounded-full border border-[#e2e8e0] bg-white/70 px-3.5 py-2 text-xs font-medium text-[#718075] shadow-sm sm:inline-flex">
          <ShieldCheck className="h-4 w-4 text-[#789681]" />
          Simple. Private. Efficient.
        </div>
      </header>

      {/* Main */}
      <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center py-20 sm:py-24">

        {/* Hero */}
        <div className="mb-14 max-w-2xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#dce5dc] bg-white/80 px-3.5 py-2 text-[10px] font-bold tracking-[0.16em] text-[#6e8673] shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            YOUR PDF WORKSPACE
          </div>

          <h1 className="text-4xl font-semibold leading-[1.1] tracking-[-0.055em] text-[#27332b] sm:text-6xl">
            Less paper clutter.
            <span className="mt-2 block text-[#78917d]">
              More room to focus.
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-7 text-[#758077] sm:text-base">
            Simple tools to organize, optimize, and work with your PDFs.
            Everything you need, without the unnecessary complexity.
          </p>
        </div>

        {/* Tools */}
        <div>
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#354338]">
                Explore tools
              </h2>
              <p className="mt-1 text-xs text-[#929d93]">
                Choose a tool to get started
              </p>
            </div>

            <span className="text-xs font-medium tabular-nums text-[#929d93]">
              {String(tools.length).padStart(2, "0")} TOOLS
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {tools.map((tool) => {
              const Icon = tool.icon;

              return (
                <Link
                  key={tool.to}
                  href={tool.to}
                  className="group relative flex min-h-[155px] flex-col justify-between overflow-hidden rounded-2xl border border-[#e3e9e1] bg-white/80 p-4 shadow-[0_5px_20px_rgba(40,58,43,0.025)] transition-all duration-300 hover:-translate-y-1 hover:border-[#c9d8ca] hover:bg-white hover:shadow-[0_12px_30px_rgba(40,58,43,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78917d] focus-visible:ring-offset-2 sm:min-h-[170px] sm:p-5"
                >
                  <div className="flex items-start justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf3ed] text-[#5f7d66] transition-all duration-300 group-hover:bg-[#2e3c32] group-hover:text-white">
                      <Icon className="h-5 w-5" strokeWidth={1.8} />
                    </span>

                    <ArrowUpRight className="h-4 w-4 text-[#b2bcb2] transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#526c58]" />
                  </div>

                  <div className="mt-5">
                    <h3 className="text-sm font-semibold tracking-tight text-[#354338] sm:text-base">
                      {tool.title}
                    </h3>

                    <p className="mt-1 text-[11px] leading-5 text-[#929d93]">
                      {tool.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Bottom Info */}
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-[11px] font-medium text-[#929d93]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#88a08c]" />
            Straightforward tools
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Layers3 className="h-4 w-4 text-[#88a08c]" />
            Built for students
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

export default Home;
