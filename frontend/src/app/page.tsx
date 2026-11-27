"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { FilePdf } from "@phosphor-icons/react";
import { Navigation } from "@/components/landing/navigation";
import { HeroSection } from "@/components/landing/hero-section";
import { FeaturesSection } from "@/components/landing/features-section";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { IntegrationsSection } from "@/components/landing/integrations-section";
import { CtaSection } from "@/components/landing/cta-section";
import { FooterSection } from "@/components/landing/footer-section";
import { SectionSeparator } from "@/components/landing/section-separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const SAMPLE_CONTEXT = `Candidate Summary:
Backend Software Engineer (2.5 years) working with Python, Go, PostgreSQL, and Redis.
- Built an API gateway middleware serving 40k RPS using Redis token-bucket rate limiting and Prometheus alerts.
- Led migration of a notification service to Kafka + worker queues with retry and dead-letter handling.
- Resolved a production caching outage by introducing circuit breakers and fail-open fallbacks.

Target Job Description:
Mid-level Backend Engineer focused on distributed systems, high-throughput APIs, reliability trade-offs, and cross-team ownership.`;

export default function Home() {
  const router = useRouter();
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [parsingPdf, setParsingPdf] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [error, setError] = useState("");

  const [selectedType, setSelectedType] = useState<
    "behavioral" | "technical" | "system_design"
  >("behavioral");
  const [level, setLevel] = useState<"intern" | "junior" | "mid">("mid");
  const [questionCount, setQuestionCount] = useState<3 | 5>(3);
  const [targetRole, setTargetRole] = useState("");
  const [focusTopic, setFocusTopic] = useState("");
  const [candidateContext, setCandidateContext] = useState("");

  useEffect(() => {
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (backendUrl) {
      fetch(backendUrl, { mode: "no-cors" }).catch(() => {});
    }
  }, []);

  const handleUploadPdf = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setParsingPdf(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/parse-resume", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not read PDF file.");
      }
      setCandidateContext(typeof data.text === "string" ? data.text : "");
      setUploadedFileName(file.name);
    } catch (caught: unknown) {
      setError(
        caught instanceof Error ? caught.message : "Failed to parse PDF."
      );
    } finally {
      setParsingPdf(false);
      e.target.value = "";
    }
  };

  const handleStartSession = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interview_type: selectedType,
          level,
          question_count: questionCount,
          target_role: targetRole,
          focus_topic: focusTopic,
          candidate_context: candidateContext,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to create LiveKit session");
      }

      const data = await res.json();
      sessionStorage.setItem("interview_session", JSON.stringify(data));
      router.push("/interview");
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "An unexpected error occurred";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleStartClick = () => {
    setIsConfigOpen(true);
  };

  const handleSelectTrack = (
    track: "behavioral" | "technical" | "system_design"
  ) => {
    setSelectedType(track);
    setIsConfigOpen(true);
  };

  return (
    <main className="relative min-h-screen overflow-x-hidden">
      <Navigation onStartClick={handleStartClick} />
      <HeroSection onStartClick={handleStartClick} />
      <FeaturesSection onSelectTrack={handleSelectTrack} />
      <SectionSeparator />
      <HowItWorksSection />
      <SectionSeparator />
      <IntegrationsSection />
      <SectionSeparator />
      <CtaSection onStartClick={handleStartClick} />
      <FooterSection />

      <Dialog open={isConfigOpen} onOpenChange={setIsConfigOpen}>
        <DialogContent
          className="bg-[#070708] border-white/15 text-foreground w-[94vw] sm:max-w-[580px] p-0 gap-0 overflow-hidden shadow-2xl"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader className="border-b border-white/10 bg-[#0a0a0c] px-6 py-5">
            <DialogTitle className="text-lg sm:text-xl font-semibold tracking-tight text-white">
              Configure Interview Session
            </DialogTitle>
            <DialogDescription className="text-white/50 text-xs">
              Select your track and level, and optionally attach a PDF resume or
              job description.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[75dvh] overflow-y-auto overflow-x-hidden px-6 py-5 space-y-4">
            <div>
              <Label className="text-[11px] font-mono text-white/45 mb-2 block tracking-wider">
                TRACK
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {(["behavioral", "technical", "system_design"] as const).map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      className={cn(
                        "capitalize text-xs h-9 font-mono rounded-md transition-colors border px-3 font-medium outline-none select-none whitespace-nowrap",
                        selectedType === t
                          ? "bg-white text-black border-white font-semibold cursor-default"
                          : "bg-zinc-950 border-white/12 text-white/60 hover:text-white hover:border-white/30 cursor-pointer"
                      )}
                      onClick={() => setSelectedType(t)}
                    >
                      {t.replace("_", " ")}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-[11px] font-mono text-white/45 mb-2 block tracking-wider">
                  EXPERIENCE LEVEL
                </Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["intern", "junior", "mid"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      className={cn(
                        "capitalize text-xs h-9 font-mono rounded-md transition-colors border px-2 font-medium outline-none select-none",
                        level === l
                          ? "bg-white text-black border-white font-semibold cursor-default"
                          : "bg-zinc-950 border-white/12 text-white/60 hover:text-white hover:border-white/30 cursor-pointer"
                      )}
                      onClick={() => setLevel(l)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label className="text-[11px] font-mono text-white/45 mb-2 block tracking-wider">
                  QUESTION COUNT
                </Label>
                <div className="grid grid-cols-2 gap-1.5">
                  {([3, 5] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={cn(
                        "text-xs h-9 font-mono rounded-md transition-colors border px-2 font-medium outline-none select-none whitespace-nowrap",
                        questionCount === cnt
                          ? "bg-white text-black border-white font-semibold cursor-default"
                          : "bg-zinc-950 border-white/12 text-white/60 hover:text-white hover:border-white/30 cursor-pointer"
                      )}
                      onClick={() => setQuestionCount(cnt)}
                    >
                      {cnt} Questions
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selectedType === "system_design" && level === "intern" && (
              <p className="text-[11px] text-white/55 bg-white/[.04] border border-white/10 rounded-md px-3 py-2">
                Intern System Design currently includes 1 question card (URL
                Shortener). Choose Junior or Mid for 5 to 6 questions.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] font-mono text-white/45 mb-1.5 block tracking-wider">
                  TARGET ROLE (OPTIONAL)
                </Label>
                <Input
                  placeholder="e.g. Backend Engineer"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="h-9 bg-zinc-950 border-white/12 text-white text-xs font-mono placeholder:text-white/30 focus-visible:ring-white/30 rounded-md"
                />
              </div>

              <div>
                <Label className="text-[11px] font-mono text-white/45 mb-1.5 block tracking-wider">
                  FOCUS AREA (OPTIONAL)
                </Label>
                <Input
                  placeholder="e.g. Distributed Systems"
                  value={focusTopic}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  className="h-9 bg-zinc-950 border-white/12 text-white text-xs font-mono placeholder:text-white/30 focus-visible:ring-white/30 rounded-md"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <Label className="text-[11px] font-mono text-white/45 tracking-wider">
                  RESUME OR JOB DESCRIPTION (OPTIONAL)
                </Label>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-zinc-900 px-2.5 py-1 font-mono text-[10px] text-white/85 hover:border-white/40 hover:text-white transition-colors cursor-pointer whitespace-nowrap">
                    <FilePdf size={13} />
                    {parsingPdf ? "Reading..." : "Upload PDF"}
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={handleUploadPdf}
                      disabled={parsingPdf}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCandidateContext(SAMPLE_CONTEXT);
                      setUploadedFileName("");
                    }}
                    className="rounded-md border border-white/15 bg-transparent px-2.5 py-1 font-mono text-[10px] text-white/65 hover:border-white/40 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Sample
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                maxLength={2500}
                value={candidateContext}
                onChange={(e) => setCandidateContext(e.target.value)}
                placeholder="Upload your PDF resume or paste a job description to tailor questions and follow-ups."
                className="w-full rounded-md border border-white/12 bg-zinc-950 p-3 text-xs font-mono leading-5 text-white placeholder:text-white/30 focus:border-white/35 focus:outline-none resize-none"
              />
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-white/35">
                <span className="truncate">
                  {uploadedFileName
                    ? `Loaded: ${uploadedFileName}`
                    : "Used only during this session"}
                </span>
                <span className="shrink-0">
                  {candidateContext.length} / 2500
                </span>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-300 font-mono bg-red-500/10 border border-red-500/25 p-2.5 rounded-md">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#0a0a0c] px-6 py-4">
            <Button
              variant="ghost"
              onClick={() => setIsConfigOpen(false)}
              className="text-white/60 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={handleStartSession}
              disabled={loading || parsingPdf}
              className="bg-white hover:bg-zinc-200 text-black font-semibold rounded-md px-5 transition-colors cursor-pointer"
            >
              {loading ? "Initializing..." : "Launch Voice Session"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
