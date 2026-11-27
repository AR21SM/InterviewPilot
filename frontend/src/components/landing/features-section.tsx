"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Plus } from "@phosphor-icons/react";
import { GlowingEffect } from "@/components/ui/glowing-effect";
import { CanvasRevealEffect } from "@/components/ui/canvas-reveal-effect";
import { FlipWords } from "@/components/ui/flip-words";
import { cn } from "@/lib/utils";

const ease = [0.16, 1, 0.3, 1] as const;
const pixelFont = {
  fontFamily:
    "var(--font-geist-pixel-line), var(--font-pixel), var(--font-jetbrains), monospace",
};

const tracks = [
  {
    type: "behavioral" as const,
    title: "Behavioral",
    kicker: "6 cards · Intern / Junior / Mid",
    description:
      "Practice ownership under ambiguity, technical conflict, failure post-mortems, prioritization, adaptability, and cross-team collaboration.",
    meta: "STAR · OWNERSHIP · IMPACT",
    colors: [[0, 229, 163]],
  },
  {
    type: "technical" as const,
    title: "Technical reasoning",
    kicker: "6 cards · Verbal DSA & Concurrency",
    description:
      "Explain LRU cache, rotated binary search, top-k frequent, graph cycles, deadlocks, and binary tree LCA with complexity and edge cases.",
    meta: "DSA · COMPLEXITY · EDGE CASES",
    colors: [
      [0, 229, 163],
      [20, 184, 166],
    ],
  },
  {
    type: "system_design" as const,
    title: "System design",
    kicker: "6 cards · Architecture & Trade-offs",
    description:
      "Architect a distributed rate limiter, URL shortener, push notification system, chat app, web crawler, or distributed key-value store.",
    meta: "SCALE · RELIABILITY · TRADE-OFFS",
    colors: [
      [34, 197, 94],
      [0, 229, 163],
    ],
  },
];

function TrackCard({
  track,
  onSelect,
}: {
  track: (typeof tracks)[number];
  onSelect?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onSelect}
      className="group relative h-full min-h-[330px] cursor-pointer rounded-lg border border-white/15 p-2 transition-all duration-300 hover:border-white/35"
    >
      <Plus
        size={18}
        weight="regular"
        className="pointer-events-none absolute -left-[9px] -top-[9px] z-30 text-white"
        aria-hidden="true"
      />
      <Plus
        size={18}
        weight="regular"
        className="pointer-events-none absolute -right-[9px] -top-[9px] z-30 text-white"
        aria-hidden="true"
      />
      <Plus
        size={18}
        weight="regular"
        className="pointer-events-none absolute -bottom-[9px] -left-[9px] z-30 text-white"
        aria-hidden="true"
      />
      <Plus
        size={18}
        weight="regular"
        className="pointer-events-none absolute -bottom-[9px] -right-[9px] z-30 text-white"
        aria-hidden="true"
      />
      <GlowingEffect
        spread={46}
        glow
        disabled={false}
        proximity={72}
        inactiveZone={0.01}
        variant="white"
      />
      <div className="relative h-full min-h-[312px] overflow-hidden rounded-sm bg-[#070807]">
        <div
          className={cn(
            "absolute inset-0 pointer-events-none transition-opacity duration-300 ease-out",
            hovered ? "opacity-[0.92]" : "opacity-0"
          )}
          style={{ willChange: "opacity" }}
        >
          <CanvasRevealEffect
            animationSpeed={5.1}
            colors={track.colors}
            opacities={[0.35, 0.45, 0.5, 0.6, 0.65, 0.72, 0.8, 0.86, 0.92, 1]}
            dotSize={2}
            containerClassName="bg-[#002f22]"
            showGradient={false}
            isActive={true}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
        </div>
        <div className="relative z-10 flex h-full min-h-[312px] flex-col justify-end p-7 sm:p-8">
          <div>
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[.16em] text-primary">
              {track.kicker}
            </p>
            <h3
              className="text-2xl font-semibold sm:text-[1.7rem]"
              style={pixelFont}
            >
              {track.title}
            </h3>
            <p className="mt-4 text-sm leading-6 text-white/50 transition-colors duration-200 group-hover:text-white/70">
              {track.description}
            </p>
          </div>
          <div className="mt-7 border-t border-white/[.07] pt-4">
            <span className="font-mono text-[9px] tracking-[.1em] text-white/35">
              {track.meta}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function FeaturesSection({
  onSelectTrack,
}: {
  onSelectTrack?: (track: "behavioral" | "technical" | "system_design") => void;
}) {
  return (
    <section
      id="modes"
      className="section-rails relative overflow-hidden bg-[#030303] py-24 sm:py-32"
    >
      <div className="absolute inset-0 grid-pattern opacity-15" />
      <div className="relative z-10 mx-auto max-w-7xl px-5 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease }}
          className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end"
        >
          <div className="max-w-2xl">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[.2em] text-primary">
              01 / Choose your track
            </p>
            <h2
              className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl"
              style={pixelFont}
            >
              Pick the interview round you want to practice.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-white/45">
            Each mode uses 6 structured question cards with five weighted
            criteria, expected signals, red flags, and targeted follow-ups.
          </p>
        </motion.div>

        <div className="grid gap-4 lg:grid-cols-3">
          {tracks.map((track, index) => (
            <motion.div
              key={track.type}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: index * 0.08, ease }}
            >
              <TrackCard
                track={track}
                onSelect={() => onSelectTrack?.(track.type)}
              />
            </motion.div>
          ))}
        </div>

        <div id="features" className="pt-28 sm:pt-36">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, ease }}
            className="mx-auto mb-12 max-w-4xl text-center"
          >
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[.2em] text-primary">
              02 / How the system works
            </p>
            <h2
              className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl"
              style={pixelFont}
            >
              Every score is{" "}
              <FlipWords
                words={["grounded.", "weighted.", "repeatable.", "transparent."]}
                duration={2400}
                className="px-1 text-primary"
              />
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.6, ease }}
              className="md:col-span-4 md:row-span-2 flex flex-col"
            >
              <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-2.5 transition-all duration-300 hover:border-white/25">
                <GlowingEffect
                  spread={42}
                  glow
                  disabled={false}
                  proximity={68}
                  inactiveZone={0.01}
                  borderWidth={1}
                  movementDuration={0.35}
                />
                <div className="relative flex h-full min-h-[22rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between border-b border-white/[.07] pb-3.5">
                      <span className="font-mono text-[9px] text-white/20">
                        01
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                        Two-Layer RAG
                      </span>
                    </div>
                    <h3
                      className="mt-5 text-xl font-semibold sm:text-2xl"
                      style={pixelFont}
                    >
                      Hybrid cards + your resume
                    </h3>
                    <p className="mt-3 text-xs leading-5 text-white/50">
                      Questions come from hybrid BGE + BM25 RRF retrieval over
                      validated rubric cards, while optional resume/JD text is
                      chunked in memory to personalize probes.
                    </p>
                  </div>

                  <div className="mt-8 pt-4 border-t border-white/[.06]">
                    <p className="mb-2 font-mono text-[8px] uppercase tracking-[.16em] text-white/30">
                      Retrieval Guarantees
                    </p>
                    <div className="grid gap-1.5">
                      {[
                        "BGE dense + Okapi BM25 RRF",
                        "Session-scoped Resume / JD chunks",
                        "Strict track, level & unused filter",
                      ].map((s) => (
                        <div
                          key={s}
                          className="flex items-center justify-between rounded-xs bg-[#090a09] border border-white/[.04] px-3 py-2"
                        >
                          <span className="text-[11px] text-white/60">{s}</span>
                          <span className="size-1 rounded-full bg-primary shadow-[0_0_8px_rgba(0,229,163,.7)]" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.6, delay: 0.08, ease }}
              className="md:col-span-8 flex flex-col"
            >
              <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-2.5 transition-all duration-300 hover:border-white/25">
                <GlowingEffect
                  spread={42}
                  glow
                  disabled={false}
                  proximity={68}
                  inactiveZone={0.01}
                  borderWidth={1}
                  movementDuration={0.35}
                />
                <div className="relative flex h-full min-h-[14rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between border-b border-white/[.07] pb-3.5">
                      <span className="font-mono text-[9px] text-white/20">
                        02
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                        Deterministic Math
                      </span>
                    </div>
                    <div className="mt-4 flex flex-col md:flex-row md:items-baseline md:justify-between gap-2">
                      <h3
                        className="text-xl font-semibold sm:text-2xl"
                        style={pixelFont}
                      >
                        Weighted scores computed in Python
                      </h3>
                      <span className="font-mono text-[9px] text-primary">
                        Full Denominator Enforced
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-white/50 max-w-xl">
                      Groq outputs 1–5 per-criterion ratings into a Pydantic
                      schema (with automatic JSON fallback retry). Python
                      applies the card’s fixed weights to compute the 1–10
                      score.
                    </p>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-white/[.06] flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-xs bg-[#090a09] border border-white/[.04] px-3 py-1.5 font-mono text-[10px] text-white/60">
                      <span>1–5 Criterion Ratings</span>
                    </div>
                    <span className="text-white/20 text-xs">→</span>
                    <div className="flex items-center gap-1.5 rounded-xs bg-[#090a09] border border-white/[.04] px-3 py-1.5 font-mono text-[10px] text-white/60">
                      <span>Fixed Rubric Weights</span>
                    </div>
                    <span className="text-white/20 text-xs">→</span>
                    <div className="flex items-center gap-1.5 rounded-xs bg-[#090a09] border border-white/[.04] px-3 py-1.5 font-mono text-[10px] text-white/60">
                      <span>1.0 – 10.0 Score</span>
                    </div>
                  </div>
                </div>
              </article>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.6, delay: 0.12, ease }}
              className="md:col-span-4 flex flex-col"
            >
              <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-2.5 transition-all duration-300 hover:border-white/25">
                <GlowingEffect
                  spread={42}
                  glow
                  disabled={false}
                  proximity={68}
                  inactiveZone={0.01}
                  borderWidth={1}
                  movementDuration={0.35}
                />
                <div className="relative flex h-full min-h-[14rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between border-b border-white/[.07] pb-3.5">
                      <span className="font-mono text-[9px] text-white/20">
                        03
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                        Cumulative Follow-Up
                      </span>
                    </div>
                    <h3
                      className="mt-4 text-xl font-semibold sm:text-2xl"
                      style={pixelFont}
                    >
                      One targeted probe
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/50">
                      Any criterion ≤ 3 triggers one focused follow-up and
                      re-evaluates your initial + follow-up answers together so
                      you can raise your score.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-white/[.06] flex items-center justify-between font-mono text-[9px] text-white/35">
                    <span>Follow-up rule</span>
                    <span className="text-primary font-semibold">
                      Combined re-score
                    </span>
                  </div>
                </div>
              </article>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.6, delay: 0.16, ease }}
              className="md:col-span-4 flex flex-col"
            >
              <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-2.5 transition-all duration-300 hover:border-white/25">
                <GlowingEffect
                  spread={42}
                  glow
                  disabled={false}
                  proximity={68}
                  inactiveZone={0.01}
                  borderWidth={1}
                  movementDuration={0.35}
                />
                <div className="relative flex h-full min-h-[14rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between border-b border-white/[.07] pb-3.5">
                      <span className="font-mono text-[9px] text-white/20">
                        04
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                        Transcript Evidence
                      </span>
                    </div>
                    <h3
                      className="mt-4 text-xl font-semibold sm:text-2xl"
                      style={pixelFont}
                    >
                      Quotes for every rating
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/50">
                      Every criterion displays a direct evidence snippet from
                      your answer plus an actionable improvement tip when scored
                      below 5.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-white/[.06] flex items-center justify-between font-mono text-[9px] text-white/35">
                    <span>Rubric output</span>
                    <span className="text-primary font-semibold">
                      Quote + Tip
                    </span>
                  </div>
                </div>
              </article>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.6, delay: 0.2, ease }}
              className="md:col-span-7 flex flex-col"
            >
              <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-2.5 transition-all duration-300 hover:border-white/25">
                <GlowingEffect
                  spread={42}
                  glow
                  disabled={false}
                  proximity={68}
                  inactiveZone={0.01}
                  borderWidth={1}
                  movementDuration={0.35}
                />
                <div className="relative flex h-full min-h-[14rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between border-b border-white/[.07] pb-3.5">
                      <span className="font-mono text-[9px] text-white/20">
                        05
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                        Voice + Text Studio
                      </span>
                    </div>
                    <h3
                      className="mt-4 text-xl font-semibold sm:text-2xl"
                      style={pixelFont}
                    >
                      Single-brain voice with text fallback
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/50 max-w-lg">
                      LiveKit WebRTC, Silero VAD, and Groq Whisper/Orpheus run
                      through one turn controller, plus a typed answer bar and
                      notes scratchpad for quiet or noisy rooms.
                    </p>
                  </div>
                  <div className="mt-5 pt-3.5 border-t border-white/[.06] flex items-center justify-between font-mono text-[9px] text-white/40">
                    <span>Real-time transport</span>
                    <span className="text-primary">LiveKit + Groq</span>
                  </div>
                </div>
              </article>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.6, delay: 0.24, ease }}
              className="md:col-span-5 flex flex-col"
            >
              <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-2.5 transition-all duration-300 hover:border-white/25">
                <GlowingEffect
                  spread={42}
                  glow
                  disabled={false}
                  proximity={68}
                  inactiveZone={0.01}
                  borderWidth={1}
                  movementDuration={0.35}
                />
                <div className="relative flex h-full min-h-[14rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between border-b border-white/[.07] pb-3.5">
                      <span className="font-mono text-[9px] text-white/20">
                        06
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                        Honest Scope
                      </span>
                    </div>
                    <h3
                      className="mt-4 text-xl font-semibold sm:text-2xl"
                      style={pixelFont}
                    >
                      Built for practice
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-white/50">
                      Structured practice feedback, never a hiring prediction.
                      Nothing is stored after your session; download a clean PDF
                      report when you finish.
                    </p>
                  </div>
                  <div className="mt-5 pt-3.5 border-t border-white/[.06] flex items-center justify-between font-mono text-[9px] text-white/40">
                    <span>Session privacy</span>
                    <span className="text-primary font-semibold">
                      In memory · PDF export
                    </span>
                  </div>
                </div>
              </article>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
