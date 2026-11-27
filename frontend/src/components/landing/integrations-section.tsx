"use client";

import { motion } from "motion/react";
import { GlowingEffect } from "@/components/ui/glowing-effect";

const pixelFont = {
  fontFamily:
    "var(--font-geist-pixel-line), var(--font-pixel), var(--font-jetbrains), monospace",
};
const ease = [0.16, 1, 0.3, 1] as const;

const criteria = [
  { name: "Requirements Clarification (15%)", score: "4/5", width: "80%" },
  { name: "High-Level Architecture (25%)", score: "4/5", width: "80%" },
  { name: "Data Storage Decisions (20%)", score: "4/5", width: "80%" },
  { name: "Scalability & Reliability (20%)", score: "3/5", width: "60%" },
  { name: "Observability & Trade-offs (20%)", score: "4/5", width: "80%" },
];

export function IntegrationsSection() {
  return (
    <section
      id="evaluation"
      className="section-rails relative overflow-hidden bg-[#030303] py-24 sm:py-32"
    >
      <div className="relative z-10 mx-auto max-w-7xl px-5 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease }}
          className="mb-14 flex flex-col justify-between gap-6 md:flex-row md:items-end"
        >
          <div className="max-w-2xl">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[.2em] text-primary">
              04 / Sample rubric report
            </p>
            <h2
              className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl"
              style={pixelFont}
            >
              Know what worked, what missed, and what to practice next.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-white/45">
            Example scorecard from the Distributed Rate Limiter card. Scores are
            practice feedback grounded in your transcript, not hiring verdicts.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, ease }}
            className="lg:col-span-8 min-h-[22rem]"
          >
            <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-3 transition-all duration-300 hover:border-white/25">
              <GlowingEffect
                spread={42}
                glow
                disabled={false}
                proximity={68}
                inactiveZone={0.01}
                borderWidth={1}
                movementDuration={0.35}
              />

              <div className="relative flex h-full min-h-[21rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between border-b border-white/[.07] pb-4">
                    <span className="font-mono text-[9px] text-white/25">
                      01
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[.15em] text-primary">
                      Rubric Breakdown
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-[9px] uppercase tracking-[.14em] text-white/30">
                        System Design · Mid
                      </span>
                    </div>
                    <h3
                      className="mt-2 text-2xl font-semibold sm:text-3xl text-white"
                      style={pixelFont}
                    >
                      Distributed Rate Limiter
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-white/50">
                      Clear token-bucket design and Redis Lua atomicity.
                      Reliability under a Redis network partition scored 3/5 and
                      triggered a targeted follow-up.
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-white/[.06]">
                  <p className="mb-3.5 font-mono text-[8px] uppercase tracking-[.16em] text-white/25">
                    Five Weighted Criteria (1–5 Scale)
                  </p>
                  <div className="space-y-3">
                    {criteria.map((item, idx) => (
                      <div
                        key={item.name}
                        className="grid grid-cols-[12.5rem_1fr_2.5rem] items-center gap-3"
                      >
                        <span className="text-xs text-white/70 font-medium truncate">
                          {item.name}
                        </span>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/[.06]">
                          <motion.div
                            initial={{ width: 0 }}
                            whileInView={{ width: item.width }}
                            viewport={{ once: true }}
                            transition={{
                              duration: 0.8,
                              delay: idx * 0.08,
                              ease,
                            }}
                            className="h-full bg-primary"
                          />
                        </div>
                        <span className="font-mono text-xs text-primary text-right font-semibold">
                          {item.score}
                        </span>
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
            className="lg:col-span-4 min-h-[22rem]"
          >
            <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-3 transition-all duration-300 hover:border-white/25">
              <GlowingEffect
                spread={42}
                glow
                disabled={false}
                proximity={68}
                inactiveZone={0.01}
                borderWidth={1}
                movementDuration={0.35}
              />

              <div className="relative flex h-full min-h-[21rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between border-b border-white/[.07] pb-4">
                    <span className="font-mono text-[9px] text-white/25">
                      02
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[.15em] text-primary">
                      Weighted Score
                    </span>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-baseline gap-2">
                      <strong
                        className="text-5xl sm:text-6xl font-bold text-primary tracking-tight"
                        style={pixelFont}
                      >
                        7.6
                      </strong>
                      <span className="font-mono text-sm text-white/30">
                        / 10
                      </span>
                    </div>

                    <h4 className="mt-3 text-lg font-semibold text-white">
                      Solid practice round
                    </h4>
                    <p className="mt-2 text-xs leading-5 text-white/50">
                      Calculated deterministically in Python across all 5 card
                      criteria using exact rubric weights.
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-white/[.06] flex items-center justify-between font-mono text-[9px] text-white/35">
                  <span>Python weighted scorer</span>
                  <span className="text-primary font-semibold">Verified</span>
                </div>
              </div>
            </article>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, delay: 0.14, ease }}
            className="lg:col-span-4 min-h-[20rem]"
          >
            <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-3 transition-all duration-300 hover:border-white/25">
              <GlowingEffect
                spread={42}
                glow
                disabled={false}
                proximity={68}
                inactiveZone={0.01}
                borderWidth={1}
                movementDuration={0.35}
              />

              <div className="relative flex h-full min-h-[19rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-7">
                <div>
                  <div className="flex items-center justify-between border-b border-white/[.07] pb-4">
                    <span className="font-mono text-[9px] text-white/25">
                      03
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[.15em] text-primary">
                      Transcript Evidence
                    </span>
                  </div>

                  <h3
                    className="mt-4 text-xl font-semibold sm:text-2xl text-white"
                    style={pixelFont}
                  >
                    Direct quote per criterion
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-white/50">
                    Every score cites observable text from your spoken or typed
                    response.
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/[.06]">
                  <span className="block font-mono text-[8px] uppercase tracking-[.16em] text-white/30 mb-2">
                    Candidate Response Snippet
                  </span>
                  <p className="text-xs leading-6 text-white/80 font-normal italic">
                    “I would use a token bucket in Redis with a Lua script so
                    checks and decrements stay atomic across gateway nodes.”
                  </p>
                  <div className="mt-4 flex items-center justify-between font-mono text-[9px] text-white/35">
                    <span>Data Storage Decisions</span>
                    <span className="text-primary font-semibold">4 / 5</span>
                  </div>
                </div>
              </div>
            </article>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, delay: 0.2, ease }}
            className="lg:col-span-8 min-h-[20rem]"
          >
            <article className="group relative h-full rounded-lg border border-white/10 p-2 md:p-3 transition-all duration-300 hover:border-white/25">
              <GlowingEffect
                spread={42}
                glow
                disabled={false}
                proximity={68}
                inactiveZone={0.01}
                borderWidth={1}
                movementDuration={0.35}
              />

              <div className="relative flex h-full min-h-[19rem] flex-col justify-between overflow-hidden rounded-sm border border-white/[.04] bg-[#070807] p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between border-b border-white/[.07] pb-4">
                    <span className="font-mono text-[9px] text-white/25">
                      04
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[.15em] text-primary">
                      Triggered Follow-Up (Score ≤ 3)
                    </span>
                  </div>

                  <div className="mt-4">
                    <h3
                      className="text-xl font-semibold sm:text-2xl text-white"
                      style={pixelFont}
                    >
                      Make the failure path as clear as the happy path
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-white/50">
                      When Scalability & Reliability scores 3/5, Sarah asks what
                      happens during a Redis network partition (fail-open vs.
                      fail-closed) and re-evaluates your combined answer so you
                      can improve the score before advancing.
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-white/[.06] flex items-center justify-between font-mono text-[9px]">
                  <span className="text-white/35 uppercase tracking-[.14em]">
                    Cumulative Follow-Up Re-Scoring
                  </span>
                  <span className="text-primary font-semibold">
                    Exportable as PDF Report
                  </span>
                </div>
              </div>
            </article>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
