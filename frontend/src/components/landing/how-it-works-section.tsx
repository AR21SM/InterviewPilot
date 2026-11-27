"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus, ArrowRight, TerminalWindow } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const ease = [0.16, 1, 0.3, 1] as const;
const pixelFont = {
  fontFamily:
    "var(--font-geist-pixel-line), var(--font-pixel), var(--font-jetbrains), monospace",
};

const steps = [
  {
    number: "01",
    title: "Respond",
    label: "Voice or text",
    category: "LIVEKIT TRANSPORT",
    description:
      "Speak over WebRTC microphone audio or submit a typed answer or scratchpad notes through the reliable data channel.",
    metric: "WebRTC + Text Bar",
    signal:
      "Works hands-free over voice or silently via text in the exact same pipeline.",
    input: {
      tag: "INPUT",
      title: "Audio or Text",
      detail: "Mic track / scratchpad",
    },
    engine: {
      tag: "ENGINE",
      title: "LiveKit Room",
      detail: "WebRTC + DataChannel",
    },
    output: {
      tag: "OUTPUT",
      title: "Candidate Turn",
      detail: "Routed to InterviewAgent",
    },
    code: "mic audio | client_text_answer → LiveKit room → InterviewAgent",
    payload: {
      transport: "WebRTC SFU",
      fallback: "typed + notes",
      endpointing: "1.6s – 4.5s",
      noise_guard: "4+ words",
    },
  },
  {
    number: "02",
    title: "Transcribe",
    label: "Speech to text",
    category: "SPEECH RECOGNITION",
    description:
      "Silero VAD waits through natural thinking pauses, then Groq Whisper Large v3 Turbo converts finalized speech into text.",
    metric: "Whisper Large v3 Turbo",
    signal:
      "Short accidental filler words (< 4 words) are ignored instead of prematurely ending your turn.",
    input: {
      tag: "INPUT",
      title: "Voice Audio Turn",
      detail: "Silero VAD endpointed",
    },
    engine: {
      tag: "ENGINE",
      title: "Groq Whisper",
      detail: "whisper-large-v3-turbo",
    },
    output: {
      tag: "OUTPUT",
      title: "Turn Transcript",
      detail: "on_user_turn_completed",
    },
    code: "silero.VAD → groq.STT(whisper-large-v3-turbo) → on_user_turn_completed",
    payload: {
      engine: "whisper-large-v3-turbo",
      hook: "on_user_turn_completed",
      auto_reply: "StopResponse",
      skip_cmd: "voice / button",
    },
  },
  {
    number: "03",
    title: "Retrieve",
    label: "Hybrid RRF RAG",
    category: "HYBRID VECTOR + BM25",
    description:
      "Local BGE embeddings in ChromaDB are fused with Okapi BM25 via Reciprocal Rank Fusion alongside session-scoped Resume/JD chunks.",
    metric: "92% Hit@1 · 100% Hit@3",
    signal:
      "Outperforms BM25-only (86%) and Dense-only (90%) on our 50-case paraphrased ablation benchmark.",
    input: {
      tag: "INPUT",
      title: "Track + Resume/JD",
      detail: "Topic · Level · Chunks",
    },
    engine: {
      tag: "ENGINE",
      title: "BGE + BM25 RRF",
      detail: "ChromaDB + ContextStore",
    },
    output: {
      tag: "OUTPUT",
      title: "Card + Context",
      detail: "Rubric + Resume Snippets",
    },
    code: "rrf(bge_dense, bm25) → InterviewCard + CandidateContextStore.retrieve(k=2)",
    payload: {
      hit_at_1: "92.00% (50 cases)",
      mrr: "0.9567",
      mean_latency: "20.98 ms",
      context_rag: "Resume / JD",
    },
  },
  {
    number: "04",
    title: "Interview",
    label: "Single-brain agent",
    category: "TURN ORCHESTRATION",
    description:
      "One deterministic InterviewAgent controls every spoken prompt via Groq Orpheus TTS, with automatic text fallback if TTS ever fails.",
    metric: "Zero Double-Speech",
    signal:
      "Overriding LiveKit turn completion prevents a second auto-reply LLM from talking over Sarah.",
    input: {
      tag: "INPUT",
      title: "Active Card + State",
      detail: "Question index & lock",
    },
    engine: {
      tag: "ENGINE",
      title: "InterviewAgent",
      detail: "Groq Orpheus TTS",
    },
    output: {
      tag: "OUTPUT",
      title: "Spoken Prompt",
      detail: "Question or follow-up",
    },
    code: "InterviewAgent(turn_lock) → session.say(text) | fallback transcript_entry",
    payload: {
      tts_model: "orpheus-v1-english",
      voice: "autumn",
      concurrency: "asyncio.Lock",
      tts_fallback: "text event",
    },
  },
  {
    number: "05",
    title: "Evaluate",
    label: "Rubric evidence",
    category: "STRUCTURED EVALUATION",
    description:
      "Groq (openai/gpt-oss-120b) scores every rubric criterion 1–5 with direct transcript quotes into a strict Pydantic schema, retrying via JSON mode if needed.",
    metric: "Pydantic + JSON Retry",
    signal:
      "Candidate speech and resume text are isolated as untrusted inputs; follow-up turns evaluate Initial + Follow-Up together.",
    input: {
      tag: "INPUT",
      title: "Combined Answer",
      detail: "Transcript + rubric + resume",
    },
    engine: {
      tag: "ENGINE",
      title: "ResponseEvaluator",
      detail: "openai/gpt-oss-120b",
    },
    output: {
      tag: "OUTPUT",
      title: "Criterion Evidence",
      detail: "Scores, quotes & feedback",
    },
    code: "beta.completions.parse(AnswerEvaluation) → fallback json_object",
    payload: {
      scale: "1–5 per criterion",
      schema: "AnswerEvaluation",
      fallback: "json_object retry",
      follow_up: "cumulative",
    },
  },
  {
    number: "06",
    title: "Score",
    label: "Python weights",
    category: "DETERMINISTIC SCORING",
    description:
      "Python computes the final 1–10 score directly from card rubric weights and enforces the full rubric denominator by penalizing omitted criteria.",
    metric: "100% Deterministic",
    signal:
      "The LLM supplies 1–5 evidence ratings; Python owns the weighted math so scores cannot drift or inflate.",
    input: {
      tag: "INPUT",
      title: "Criterion Scores",
      detail: "Validated 1–5 ratings",
    },
    engine: {
      tag: "ENGINE",
      title: "Weighted Scorer",
      detail: "calculate_weighted_score",
    },
    output: {
      tag: "OUTPUT",
      title: "Overall Score",
      detail: "Normalized 1–10 scale",
    },
    code: "round(sum((score / 5) * weight) / total_weight * 10, 1)",
    payload: {
      method: "fixed weights",
      missing_penalty: "1 / 5",
      output_scale: "1.0 – 10.0",
      event: "answer_evaluated",
    },
  },
  {
    number: "07",
    title: "Adapt",
    label: "Follow-up & report",
    category: "ADAPTIVE PROBING",
    description:
      "Any criterion at 3 or below triggers one targeted follow-up grounded in your answer and resume. Finishing or ending early opens a downloadable PDF report.",
    metric: "1 Probe + PDF Export",
    signal:
      "Sessions stay ephemeral with zero saved history; export a formatted PDF report before closing.",
    input: {
      tag: "INPUT",
      title: "Weakest Criterion",
      detail: "score <= 3/5 check",
    },
    engine: {
      tag: "ENGINE",
      title: "Session State",
      detail: "InterviewSessionState",
    },
    output: {
      tag: "OUTPUT",
      title: "Probe or Report",
      detail: "Follow-up / session_completed",
    },
    code: "if min(score) <= 3 and not follow_up_used: probe() else: advance_or_report()",
    payload: {
      probe_budget: "1 per question",
      early_finish: "supported",
      storage: "ephemeral",
      export: "PDF Report",
    },
  },
];

export function HowItWorksSection() {
  const [activeStep, setActiveStep] = useState(2);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setActiveStep((current) => (current + 1) % steps.length);
    }, 5600);
    return () => window.clearInterval(interval);
  }, []);

  const active = steps[activeStep];

  return (
    <section
      id="how-it-works"
      className="section-rails relative overflow-hidden bg-black py-24 sm:py-32"
    >
      <div className="absolute inset-0 grid-pattern opacity-10" />
      <div className="relative z-10 mx-auto max-w-7xl px-5 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease }}
          className="mb-14 grid gap-7 lg:grid-cols-[1fr_.62fr] lg:items-end"
        >
          <div>
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[.2em] text-primary">
              03 / Inside one interview turn
            </p>
            <h2
              className="max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-5xl"
              style={pixelFont}
            >
              Follow one answer from microphone to the next question.
            </h2>
          </div>
          <p className="max-w-lg text-sm leading-7 text-white/50 lg:justify-self-end">
            Select any stage to inspect the exact component, input, code path,
            and output used by InterviewPilot.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.8, ease }}
          className="relative rounded-none border border-white/15 bg-[#050605] p-3 sm:p-4 shadow-2xl"
        >
          <Plus
            size={18}
            className="pointer-events-none absolute -left-[9px] -top-[9px] z-30 text-white"
            aria-hidden="true"
          />
          <Plus
            size={18}
            className="pointer-events-none absolute -right-[9px] -top-[9px] z-30 text-white"
            aria-hidden="true"
          />
          <Plus
            size={18}
            className="pointer-events-none absolute -bottom-[9px] -left-[9px] z-30 text-white"
            aria-hidden="true"
          />
          <Plus
            size={18}
            className="pointer-events-none absolute -bottom-[9px] -right-[9px] z-30 text-white"
            aria-hidden="true"
          />

          <div className="rounded-none border border-white/15 bg-[repeating-linear-gradient(-45deg,rgba(255,255,255,0.09)_0px,rgba(255,255,255,0.09)_1.5px,transparent_1.5px,transparent_7px)] p-2.5 sm:p-3 space-y-2.5 sm:space-y-3">
            <div className="overflow-x-auto overflow-y-hidden rounded-xs border border-white/10 bg-[#070807] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="grid min-w-[760px] lg:min-w-0 grid-cols-7">
                {steps.map((step, index) => {
                  const isActive = index === activeStep;
                  const isComplete = index < activeStep;
                  return (
                    <button
                      key={step.number}
                      type="button"
                      onClick={() => setActiveStep(index)}
                      className={cn(
                        "group relative min-h-[98px] border-r border-white/10 p-4 text-left transition-all duration-200 last:border-r-0 cursor-pointer select-none outline-none",
                        isActive ? "bg-primary/[.08]" : "hover:bg-white/[.03]"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "font-mono text-[10px] font-semibold tracking-[0.14em] transition-colors",
                            isActive
                              ? "text-primary"
                              : isComplete
                              ? "text-white/60"
                              : "text-white/25"
                          )}
                        >
                          {step.number}
                        </span>
                      </div>
                      <strong
                        className={cn(
                          "mt-3.5 block text-base font-semibold tracking-tight transition-colors",
                          isActive
                            ? "text-white"
                            : "text-white/60 group-hover:text-white/90"
                        )}
                        style={pixelFont}
                      >
                        {step.title}
                      </strong>
                      <span
                        className={cn(
                          "mt-0.5 block font-mono text-[8px] uppercase tracking-[.12em] transition-colors",
                          isActive
                            ? "text-primary"
                            : "text-white/25 group-hover:text-white/40"
                        )}
                      >
                        {step.label}
                      </span>
                      {isActive && (
                        <motion.div
                          layoutId="active-stage-bulb"
                          className="pointer-events-none absolute -top-px left-1/2 -translate-x-1/2 flex flex-col items-center z-20"
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 35,
                          }}
                        >
                          <div className="relative flex items-center justify-center">
                            <div className="absolute top-0 h-24 w-36 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(0,229,163,0.35)_0%,rgba(0,229,163,0.04)_65%,transparent_100%)] blur-sm pointer-events-none" />
                            <div className="h-1.5 w-10 rounded-b-sm border-x border-b border-primary/45 bg-[#081711] shadow-[0_2px_10px_rgba(0,229,163,0.45)] flex items-center justify-center px-1">
                              <div className="h-0.5 w-6 rounded-full bg-white shadow-[0_0_6px_#00e5a3,0_0_14px_rgba(0,229,163,0.95)]" />
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-[.78fr_1.22fr]">
              <div className="relative flex flex-col justify-between rounded-xs border border-white/10 bg-[#070807] p-7 sm:p-10 lg:p-11 overflow-hidden min-h-[460px]">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_75%_100%_at_50%_0%,rgba(0,229,163,0.08)_0%,transparent_100%)] z-0" />

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={active.number + "-overview"}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="size-2 rounded-full bg-primary animate-pulse" />
                      <span className="font-mono text-[9px] uppercase tracking-[.18em] text-primary">
                        Stage {active.number} / 07 · {active.category}
                      </span>
                    </div>

                    <h3
                      className="mt-5 text-4xl font-semibold sm:text-5xl"
                      style={pixelFont}
                    >
                      {active.title}
                    </h3>

                    <p className="mt-5 text-sm leading-7 text-white/60">
                      {active.description}
                    </p>
                  </motion.div>
                </AnimatePresence>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={active.number + "-metric"}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="relative z-10 mt-8 border-t border-white/[.07] pt-5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[9px] uppercase tracking-[.16em] text-white/30">
                        Why this stage matters
                      </p>
                      <span className="font-mono text-[9px] text-primary">
                        {active.metric}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm leading-6 text-white/70">
                      {active.signal}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="relative flex flex-col justify-between rounded-xs border border-white/10 bg-[#070807] p-6 sm:p-8 lg:p-10 min-h-[460px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={active.number + "-inspector"}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
                      {[
                        { item: active.input },
                        { item: active.engine },
                        { item: active.output },
                      ].map(({ item }, idx) => (
                        <div
                          key={item.tag + idx}
                          className="relative flex flex-col justify-between rounded-xs border border-white/10 bg-black/60 p-4 transition-colors hover:border-white/20"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[8px] uppercase tracking-[.16em] text-white/50">
                              {item.tag}
                            </span>
                            <span className="font-mono text-[8px] text-white/20">
                              0{idx + 1}
                            </span>
                          </div>

                          <div className="mt-4">
                            <strong className="block text-sm font-semibold text-white/90">
                              {item.title}
                            </strong>
                            <span className="mt-1 block font-mono text-[9px] text-white/40">
                              {item.detail}
                            </span>
                          </div>

                          {idx < 2 && (
                            <ArrowRight
                              size={12}
                              className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 z-20 text-white/25 hidden sm:block"
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xs border border-white/10 bg-black/90 p-4 sm:p-5">
                      <div className="flex items-center justify-between border-b border-white/[.06] pb-3">
                        <div className="flex items-center gap-2">
                          <TerminalWindow size={14} className="text-primary" />
                          <span className="font-mono text-[9px] uppercase tracking-[.14em] text-white/50">
                            architecture_stage.spec
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[.14em] text-primary">
                          <span className="size-1 rounded-full bg-primary" />
                          Active Stage
                        </span>
                      </div>

                      <div className="mt-3.5 overflow-x-auto rounded bg-[#090a09] px-3.5 py-2.5 font-mono text-xs text-white/80">
                        <span className="text-primary/70">$ </span>
                        {active.code}
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {Object.entries(active.payload).map(([k, v]) => (
                          <div
                            key={k}
                            className="rounded bg-white/[.02] border border-white/[.04] px-2.5 py-1.5"
                          >
                            <span className="block font-mono text-[7px] uppercase tracking-[.1em] text-white/30">
                              {k.replaceAll("_", " ")}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10px] font-semibold text-white/80">
                              {v}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.06] pt-3.5 font-mono text-[9px] uppercase tracking-[.14em] text-white/30">
                  <span className="flex items-center gap-1.5">
                    <span className="size-1 rounded-full bg-primary" />
                    Single-brain turn orchestration
                  </span>
                  <span>Stage {active.number} / 07</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
