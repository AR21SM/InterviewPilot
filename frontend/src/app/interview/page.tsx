"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MutableRefObject,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTranscriptions,
} from "@livekit/components-react";
import { motion } from "motion/react";
import { ConnectionState, RoomEvent } from "livekit-client";
import {
  Check,
  Copy,
  FilePdf,
  Microphone,
  MicrophoneSlash,
  NotePencil,
  PaperPlaneTilt,
  SkipForward,
} from "@phosphor-icons/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  buildTextSummary,
  downloadReportPdf,
  formatCriterionLabel,
  type CriterionEval,
  type FinalReportData,
} from "@/lib/session-storage";

const pixelFont = {
  fontFamily:
    "var(--font-geist-pixel-line), var(--font-pixel), var(--font-jetbrains), monospace",
};

interface EvaluationEventData {
  type: "answer_evaluated";
  session_id: string;
  question_id: string;
  question_number: number;
  overall_score: number;
  criteria: CriterionEval[];
  strengths: string[];
  improvements: string[];
  follow_up_focus?: string | null;
  spoken_feedback?: string;
  retrieved_context?: string[];
  is_follow_up_turn?: boolean;
  evaluation_status: string;
  retrieval_ms: number;
  evaluation_ms: number;
}

interface QuestionEventData {
  type: "question_started";
  session_id: string;
  question_id: string;
  question_number: number;
  question_count: number;
  question_title: string;
  question_text: string;
  rubric_criteria?: string[];
  is_follow_up?: boolean;
  retrieval_ms?: number;
  retrieved_context?: string[];
}

interface TranscriptEventData {
  type: "transcript_entry";
  speaker: "candidate" | "agent";
  text: string;
}

interface SessionBootstrap {
  token: string;
  url: string;
  roomName?: string;
  config?: {
    interview_type?: string;
    level?: string;
    question_count?: number;
    target_role?: string;
    focus_topic?: string;
    has_candidate_context?: boolean;
  };
}

interface TranscriptEntry {
  text: string;
  participantInfo?: { identity?: string };
  participantIdentity?: string;
  participant?: { isLocal?: boolean; identity?: string };
  streamInfo?: { id?: string; timestamp?: number };
}

interface DisplayTranscriptItem {
  id: string;
  isLocal: boolean;
  text: string;
  timestamp: number;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

function ScoreBar({ score, max = 10 }: { score: number; max?: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[.08]">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, Math.max(0, (score / max) * 100))}%` }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="h-full bg-primary shadow-[0_0_8px_rgba(0,229,163,.7)]"
      />
    </div>
  );
}

function RadialDottedWaveform({
  isSpeakingRef,
  voiceLevelRef,
}: {
  isSpeakingRef: MutableRefObject<boolean>;
  voiceLevelRef: MutableRefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let time = 0;
    let smoothAmp = 0.15;
    const numRays = 56;
    const dotsPerRay = 13;
    const innerRadius = 56;
    const maxRayLength = 58;

    const render = () => {
      const speaking = isSpeakingRef.current;
      const level = voiceLevelRef.current;

      time += speaking ? 0.015 : 0.004;
      const width = canvas.width;
      const height = canvas.height;
      const centerX = width / 2;
      const centerY = height / 2;

      ctx.clearRect(0, 0, width, height);

      const targetAmp = speaking
        ? Math.max(0.4, Math.min(0.95, level * 3.2))
        : 0.16;
      smoothAmp += (targetAmp - smoothAmp) * 0.08;

      for (let r = 0; r < numRays; r++) {
        const angle = (r / numRays) * Math.PI * 2;
        const wave =
          Math.sin(angle * 4 + time * 1.6) * 0.35 +
          Math.cos(angle * 6 - time * 1.1) * 0.22 +
          Math.sin(angle * 2 + time * 2.0) * 0.32;

        const rayAmp = Math.max(0.12, smoothAmp * (1 + wave * 0.6));
        const activeDots = Math.min(
          dotsPerRay,
          Math.floor(4 + rayAmp * (dotsPerRay - 3))
        );

        for (let d = 0; d < activeDots; d++) {
          const progress = d / dotsPerRay;
          const dist =
            innerRadius + progress * maxRayLength * (0.6 + rayAmp * 0.75);
          const x = centerX + Math.cos(angle) * dist;
          const y = centerY + Math.sin(angle) * dist;

          const dotRadius = 0.85 + progress * 1.35;
          const alpha = speaking
            ? Math.max(0.2, (1 - progress * 0.45) * (0.55 + rayAmp * 0.45))
            : Math.max(0.12, 0.38 - progress * 0.28);

          ctx.beginPath();
          ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, alpha)})`;
          ctx.shadowColor = "rgba(255, 255, 255, 0.45)";
          ctx.shadowBlur = speaking ? 3 : 1;
          ctx.fill();
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [isSpeakingRef, voiceLevelRef]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={320}
      className="pointer-events-none absolute inset-0 size-full"
    />
  );
}

function InterviewSession({ bootstrap }: { bootstrap: SessionBootstrap }) {
  const router = useRouter();
  const room = useRoomContext();
  const roomState = useConnectionState();
  const participants = useParticipants();
  const transcriptSegments = useTranscriptions();
  const { isMicrophoneEnabled, localParticipant } = useLocalParticipant();

  const [elapsedTime, setElapsedTime] = useState(0);
  const [evaluations, setEvaluations] = useState<EvaluationEventData[]>([]);
  const [currentQuestion, setCurrentQuestion] =
    useState<QuestionEventData | null>(null);
  const [typedTranscripts, setTypedTranscripts] = useState<
    DisplayTranscriptItem[]
  >([]);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [scratchpadNotes, setScratchpadNotes] = useState("");
  const [isSubmittingText, setIsSubmittingText] = useState(false);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [finalReport, setFinalReport] = useState<FinalReportData | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showColdStartHint, setShowColdStartHint] = useState(false);
  const [isNoticeDismissed, setIsNoticeDismissed] = useState(false);

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const voiceLevelRef = useRef(0);
  const isSpeakingRef = useRef(false);
  const finalReportRef = useRef<FinalReportData | null>(null);
  const questionHistoryRef = useRef<Map<number, QuestionEventData>>(new Map());

  const isConnected = roomState === ConnectionState.Connected;
  const agentParticipant = participants.find(
    (participant) => !participant.isLocal
  );
  const isAgentAvailable = Boolean(agentParticipant);
  const isAgentSpeaking = agentParticipant?.isSpeaking ?? false;
  const isUserSpeaking = localParticipant?.isSpeaking ?? false;
  const latestEval = evaluations.at(-1) ?? null;
  const latestEvalForCurrent =
    latestEval &&
    currentQuestion &&
    latestEval.question_number === currentQuestion.question_number
      ? latestEval
      : null;
  const config = bootstrap.config ?? {};

  useEffect(() => {
    isSpeakingRef.current = isAgentSpeaking || isUserSpeaking;
  }, [isAgentSpeaking, isUserSpeaking]);

  useEffect(() => {
    if (isAgentAvailable) return;
    const timer = window.setTimeout(() => setShowColdStartHint(true), 6000);
    return () => window.clearTimeout(timer);
  }, [isAgentAvailable]);

  useEffect(() => {
    if (!isConnected || finalReport) return;
    const interval = window.setInterval(
      () => setElapsedTime((value) => value + 1),
      1000
    );
    return () => window.clearInterval(interval);
  }, [isConnected, finalReport]);

  const publishClientCommand = useCallback(
    async (payload: Record<string, unknown>) => {
      if (!room.localParticipant) return;
      const encoded = new TextEncoder().encode(JSON.stringify(payload));
      await room.localParticipant.publishData(encoded, { reliable: true });
    },
    [room]
  );

  useEffect(() => {
    const handleDataReceived = (payload: Uint8Array) => {
      try {
        const data = JSON.parse(new TextDecoder().decode(payload)) as {
          type?: string;
        };
        if (data.type === "question_started") {
          const q = data as QuestionEventData;
          if (!q.is_follow_up) {
            questionHistoryRef.current.set(q.question_number, q);
          }
          setCurrentQuestion(q);
          setIsSubmittingText(false);
        }
        if (data.type === "answer_evaluated") {
          setEvaluations((items) => [...items, data as EvaluationEventData]);
          setIsSubmittingText(false);
        }
        if (data.type === "transcript_entry") {
          const entry = data as TranscriptEventData;
          const now = Date.now();
          setTypedTranscripts((items) => [
            ...items,
            {
              id: `typed-${now}-${items.length}`,
              isLocal: entry.speaker === "candidate",
              text: entry.text,
              timestamp: now,
            },
          ]);
        }
        if (data.type === "session_completed") {
          const report = data as FinalReportData;
          finalReportRef.current = report;
          setFinalReport(report);
          setIsEndingSession(false);
          setIsReportOpen(true);
        }
      } catch (error) {
        console.error("Failed to parse interview event", error);
      }
    };
    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room]);

  useEffect(() => {
    let animationFrame = 0;
    const sampleVoiceLevel = () => {
      const activeParticipant = isAgentSpeaking
        ? agentParticipant
        : isUserSpeaking
        ? localParticipant
        : undefined;
      voiceLevelRef.current = activeParticipant?.audioLevel ?? 0;
      animationFrame = window.requestAnimationFrame(sampleVoiceLevel);
    };
    sampleVoiceLevel();
    return () => window.cancelAnimationFrame(animationFrame);
  }, [agentParticipant, isAgentSpeaking, isUserSpeaking, localParticipant]);

  const localIdentity = localParticipant?.identity;
  const combinedTranscripts: DisplayTranscriptItem[] = [
    ...transcriptSegments.map((segment, index) => {
      const seg = segment as unknown as TranscriptEntry;
      const segIdentity =
        seg.participantInfo?.identity ??
        seg.participantIdentity ??
        seg.participant?.identity;
      const isLocal = segIdentity
        ? segIdentity === localIdentity
        : Boolean(seg.participant?.isLocal);
      const streamTs = seg.streamInfo?.timestamp;
      return {
        id: seg.streamInfo?.id ?? `voice-${index}-${segment.text.slice(0, 16)}`,
        isLocal,
        text: segment.text,
        timestamp: typeof streamTs === "number" ? streamTs : index,
      };
    }),
    ...typedTranscripts,
  ].sort((a, b) => a.timestamp - b.timestamp);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [combinedTranscripts.length]);

  const questionNumber =
    currentQuestion?.question_number ?? latestEval?.question_number ?? 1;
  const questionCount =
    currentQuestion?.question_count ?? config.question_count ?? 3;

  const activity = isSubmittingText
    ? "Evaluating your answer..."
    : isAgentSpeaking
    ? "Sarah is speaking"
    : isUserSpeaking
    ? "Listening to your answer"
    : !isConnected
    ? "Connecting to room"
    : !isAgentAvailable
    ? "Waiting for Sarah to join..."
    : "Ready · speak or type your answer";

  const toggleMic = async () => {
    await localParticipant?.setMicrophoneEnabled(!isMicrophoneEnabled);
  };

  const submitTextToAgent = async (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || !isConnected || !isAgentAvailable || isSubmittingText) return;
    setIsSubmittingText(true);
    try {
      await publishClientCommand({ type: "client_text_answer", text: cleaned });
    } catch {
      setIsSubmittingText(false);
    }
  };

  const handleSubmitTypedAnswer = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = typedAnswer.trim();
    if (!cleaned) return;
    setTypedAnswer("");
    await submitTextToAgent(cleaned);
  };

  const handleSubmitScratchpad = async () => {
    const cleaned = scratchpadNotes.trim();
    if (!cleaned) return;
    setShowScratchpad(false);
    await submitTextToAgent(cleaned);
  };

  const handleSkipQuestion = async () => {
    if (!isConnected || !isAgentAvailable || isEndingSession) return;
    await publishClientCommand({ type: "skip_question" });
  };

  const buildFallbackReport = (): FinalReportData | null => {
    if (evaluations.length === 0) return null;
    const latestByQuestion = new Map<number, EvaluationEventData>();
    for (const ev of evaluations) {
      if (ev.evaluation_status === "success") {
        latestByQuestion.set(ev.question_number, ev);
      }
    }
    const entries = Array.from(latestByQuestion.entries())
      .sort(([a], [b]) => a - b)
      .map(([qNum, ev]) => {
        const qMeta = questionHistoryRef.current.get(qNum);
        return {
          question_number: qNum,
          question_id: ev.question_id,
          question_title: qMeta?.question_title ?? `Question ${qNum}`,
          question_text: qMeta?.question_text ?? "",
          candidate_transcript: "",
          overall_score: ev.overall_score,
          criteria: ev.criteria,
          strengths: ev.strengths,
          improvements: ev.improvements,
        };
      });
    if (entries.length === 0) return null;
    const avg =
      entries.reduce((sum, item) => sum + item.overall_score, 0) /
      entries.length;
    return {
      type: "session_completed",
      session_id: bootstrap.roomName ?? "local-session",
      interview_type: config.interview_type ?? "behavioral",
      level: config.level ?? "mid",
      target_role: config.target_role ?? null,
      focus_topic: config.focus_topic ?? null,
      duration_seconds: elapsedTime,
      questions_answered: entries.length,
      session_average: Number(avg.toFixed(1)),
      strengths: Array.from(new Set(entries.flatMap((e) => e.strengths))).slice(
        0,
        3
      ),
      top_improvements: Array.from(
        new Set(entries.flatMap((e) => e.improvements))
      ).slice(0, 3),
      question_breakdown: entries,
      average_retrieval_ms: 0,
      average_evaluation_ms: 0,
    };
  };

  const endSession = async () => {
    if (finalReportRef.current) {
      room.disconnect();
      sessionStorage.removeItem("interview_session");
      setIsReportOpen(true);
      return;
    }

    if (isConnected && isAgentAvailable && evaluations.length > 0) {
      setIsEndingSession(true);
      try {
        await publishClientCommand({ type: "end_session" });
      } catch {
        setIsEndingSession(false);
      }
      window.setTimeout(() => {
        if (!finalReportRef.current) {
          const fallback = buildFallbackReport();
          room.disconnect();
          sessionStorage.removeItem("interview_session");
          setIsEndingSession(false);
          if (fallback) {
            finalReportRef.current = fallback;
            setFinalReport(fallback);
            setIsReportOpen(true);
          } else {
            router.push("/");
          }
        }
      }, 2200);
      return;
    }

    room.disconnect();
    sessionStorage.removeItem("interview_session");
    router.push("/");
  };

  const copyReport = async () => {
    if (!finalReport) return;
    await navigator.clipboard.writeText(buildTextSummary(finalReport));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const activeCriteria: CriterionEval[] = latestEvalForCurrent?.criteria.length
    ? latestEvalForCurrent.criteria
    : (currentQuestion?.rubric_criteria ?? []).map((name) => ({
        criterion: name,
        score: 0,
        evidence: "Scored automatically after your response.",
      }));

  const activeRagSnippets =
    latestEvalForCurrent?.retrieved_context?.length
      ? latestEvalForCurrent.retrieved_context
      : currentQuestion?.retrieved_context ?? [];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#030303] text-white">
      <RoomAudioRenderer />

      <header className="relative z-30 shrink-0 border-b border-white/10 bg-[#070807] px-4 py-3 sm:px-6">
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Link
              href="/"
              className="text-sm font-semibold tracking-tight text-white hover:text-primary transition-colors shrink-0"
              style={pixelFont}
            >
              InterviewPilot
            </Link>
            <span className="hidden sm:inline-block h-3.5 w-px bg-white/15" />
            <span className="hidden truncate font-mono text-[10px] uppercase tracking-[.16em] text-white/55 sm:inline-block">
              {(config.interview_type ?? "behavioral").replace("_", " ")} ·{" "}
              {config.level ?? "mid"}
              {config.target_role ? ` · ${config.target_role}` : ""}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="flex items-center gap-2 rounded-xs border border-white/10 bg-[#090a09] px-2.5 py-1">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  isConnected && isAgentAvailable
                    ? "bg-primary shadow-[0_0_8px_#00e5a3]"
                    : "bg-white/30"
                )}
              />
              <span className="font-mono text-[9px] uppercase tracking-[.14em] text-white/65">
                {isConnected && isAgentAvailable
                  ? "Live"
                  : isConnected
                  ? "Waiting"
                  : "Connecting"}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 rounded-xs border border-white/10 bg-[#090a09] px-3 py-1 font-mono text-xs tabular-nums text-white/80">
              <span className="text-[10px] text-white/35">TIME</span>
              <span>{formatTime(elapsedTime)}</span>
            </div>

            <button
              onClick={handleSkipQuestion}
              disabled={!isConnected || !isAgentAvailable || isEndingSession}
              className="hidden md:inline-flex items-center gap-1.5 cursor-pointer rounded-xs border border-white/15 bg-white/[.03] px-3 py-1 font-mono text-[10px] uppercase tracking-[.12em] text-white/70 transition hover:border-white/35 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <SkipForward size={12} />
              Skip
            </button>

            <button
              onClick={endSession}
              disabled={isEndingSession}
              className="cursor-pointer rounded-xs border border-white/20 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-[.14em] text-white/85 transition hover:border-white/40 hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              {isEndingSession
                ? "Wrapping Up..."
                : evaluations.length > 0
                ? "Finish & Report"
                : "End Session"}
            </button>
          </div>
        </div>
      </header>

      <main className="grid h-[calc(100dvh-3.5rem)] w-full flex-1 grid-cols-1 gap-3 p-3 sm:gap-3.5 sm:p-4 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        <section className="flex min-h-[260px] lg:h-full flex-col overflow-hidden rounded-lg border border-white/12 bg-[#070807] lg:col-span-3">
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#050605] px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[.16em] text-white/80">
              Transcript
            </span>
            <span className="font-mono text-[9px] text-white/35">
              {combinedTranscripts.length} turns
            </span>
          </div>

          <ScrollArea className="flex-1 p-4">
            <div className="space-y-3 pr-2">
              {combinedTranscripts.length ? (
                combinedTranscripts.map((entry, index) => (
                  <div
                    key={entry.id}
                    className={cn(
                      "rounded-sm border p-3",
                      entry.isLocal
                        ? "border-white/12 bg-white/[.03]"
                        : "border-primary/20 bg-primary/[.04]"
                    )}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className={cn(
                          "font-mono text-[8px] uppercase tracking-[.16em] font-semibold",
                          entry.isLocal ? "text-white/80" : "text-primary"
                        )}
                      >
                        {entry.isLocal ? "You" : "Sarah"}
                      </span>
                      <span className="font-mono text-[8px] text-white/25">
                        #{index + 1}
                      </span>
                    </div>
                    <p className="text-xs leading-5 text-white/85 select-text">
                      {entry.text}
                    </p>
                  </div>
                ))
              ) : (
                <div className="flex h-44 flex-col items-center justify-center text-center">
                  <span className="font-mono text-[10px] uppercase tracking-[.14em] text-white/35">
                    Listening...
                  </span>
                  <p className="mt-2 text-xs text-white/45 max-w-[200px]">
                    Spoken and typed responses appear here live.
                  </p>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>
          </ScrollArea>
        </section>

        <section className="flex min-h-[440px] lg:h-full flex-col justify-between overflow-hidden rounded-lg border border-white/15 bg-[#070807] lg:col-span-6">
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#050605] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[10px] uppercase tracking-[.18em] text-primary">
                Question {String(questionNumber).padStart(2, "0")} of{" "}
                {String(questionCount).padStart(2, "0")}
              </span>
              {currentQuestion?.is_follow_up && (
                <span className="rounded-xs border border-primary/40 bg-primary/15 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[.14em] text-primary">
                  Follow-up
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: questionCount }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    "h-1 rounded-full transition-all",
                    index < questionNumber
                      ? "w-6 bg-primary"
                      : "w-3 bg-white/15"
                  )}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center px-5 py-4 text-center overflow-y-auto">
            <div className="max-w-xl">
              <span className="font-mono text-[9px] uppercase tracking-[.2em] text-white/45">
                {currentQuestion?.question_title ?? "Preparing question"}
              </span>
              <h1
                className="mt-2.5 text-balance text-lg font-semibold leading-snug tracking-tight sm:text-2xl text-white select-text"
                style={pixelFont}
              >
                {currentQuestion?.question_text ??
                  "Connecting to Sarah and loading your first question..."}
              </h1>
            </div>

            <div className="relative my-5 grid size-52 place-items-center sm:size-60">
              <RadialDottedWaveform
                isSpeakingRef={isSpeakingRef}
                voiceLevelRef={voiceLevelRef}
              />

              <button
                onClick={toggleMic}
                aria-label={
                  isMicrophoneEnabled
                    ? "Mute microphone"
                    : "Unmute microphone"
                }
                className={cn(
                  "relative z-10 grid size-24 place-items-center rounded-full border transition-all cursor-pointer",
                  isMicrophoneEnabled
                    ? isAgentSpeaking || isUserSpeaking
                      ? "border-white bg-[#141614] text-white shadow-[0_0_32px_rgba(255,255,255,0.28)]"
                      : "border-white/50 bg-[#0d0e0d] text-white hover:border-white"
                    : "border-white/20 bg-[#090a09] text-white/40 hover:border-white/40 hover:text-white"
                )}
              >
                {isMicrophoneEnabled ? (
                  <Microphone size={26} weight="fill" />
                ) : (
                  <MicrophoneSlash size={26} />
                )}
                <span className="absolute inset-x-0 bottom-3.5 font-mono text-[7px] uppercase tracking-[.16em] text-white/75">
                  {isMicrophoneEnabled
                    ? isAgentSpeaking
                      ? "SARAH"
                      : isUserSpeaking
                      ? "YOU"
                      : "MIC ON"
                    : "MUTED"}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  isAgentSpeaking || isSubmittingText
                    ? "bg-primary animate-pulse"
                    : isUserSpeaking
                    ? "bg-primary animate-ping"
                    : "bg-white/30"
                )}
              />
              <p className="text-xs font-medium text-white/85">{activity}</p>
            </div>
            <p className="mt-1 font-mono text-[9px] text-white/35">
              {isMicrophoneEnabled
                ? "Click orb to mute · Type below anytime"
                : "Mic muted · Click orb to unmute or type below"}
            </p>
          </div>

          <div className="shrink-0 border-t border-white/10 bg-[#050605] p-3">
            {showScratchpad && (
              <div className="mb-2.5 rounded-sm border border-white/15 bg-[#090a09] p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-[.14em] text-primary">
                    Scratchpad Notes
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setScratchpadNotes("")}
                      className="font-mono text-[9px] text-white/40 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitScratchpad}
                      disabled={
                        !scratchpadNotes.trim() ||
                        !isConnected ||
                        !isAgentAvailable ||
                        isSubmittingText
                      }
                      className="rounded-xs bg-primary/20 border border-primary/40 px-2 py-0.5 font-mono text-[9px] text-primary hover:bg-primary hover:text-black transition cursor-pointer disabled:opacity-40"
                    >
                      Submit Notes
                    </button>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={scratchpadNotes}
                  onChange={(e) => setScratchpadNotes(e.target.value)}
                  placeholder="Jot down requirements, complexity, or STAR bullet points while thinking..."
                  className="w-full rounded-xs border border-white/10 bg-black/60 p-2 font-mono text-xs text-white/90 placeholder:text-white/30 focus:border-primary/50 focus:outline-none resize-y"
                />
              </div>
            )}

            <form
              onSubmit={handleSubmitTypedAnswer}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setShowScratchpad((v) => !v)}
                aria-label="Toggle notes scratchpad"
                title="Notes scratchpad"
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-sm border px-2.5 font-mono text-[10px] transition cursor-pointer shrink-0",
                  showScratchpad
                    ? "border-primary/60 bg-primary/15 text-primary"
                    : "border-white/15 bg-[#0a0b0a] text-white/65 hover:border-white/35 hover:text-white"
                )}
              >
                <NotePencil size={14} />
                <span className="hidden sm:inline">Notes</span>
              </button>
              <input
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                disabled={!isConnected || !isAgentAvailable || isSubmittingText}
                placeholder="Type your answer and press Enter..."
                className="h-9 flex-1 rounded-sm border border-white/15 bg-[#0a0b0a] px-3 text-xs text-white placeholder:text-white/35 focus:border-primary/60 focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={
                  !typedAnswer.trim() ||
                  !isConnected ||
                  !isAgentAvailable ||
                  isSubmittingText
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-white px-3.5 text-xs font-semibold text-black transition hover:bg-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <PaperPlaneTilt size={13} weight="fill" />
                Send
              </button>
            </form>
          </div>
        </section>

        <section className="flex min-h-[280px] lg:h-full flex-col overflow-hidden rounded-lg border border-white/12 bg-[#070807] lg:col-span-3">
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#050605] px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[.16em] text-white/80">
              Rubric Score
            </span>
            <span className="font-mono text-[10px] text-primary font-semibold">
              {latestEvalForCurrent
                ? `${latestEvalForCurrent.overall_score} / 10`
                : "Pending"}
            </span>
          </div>

          <ScrollArea className="flex-1 p-4">
            <div className="space-y-3.5 pr-2">
              <div className="rounded-sm border border-white/10 bg-white/[.02] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[8px] uppercase tracking-[.14em] text-white/45">
                    Question Score
                  </span>
                  <span className="font-mono text-sm font-semibold text-primary">
                    {latestEvalForCurrent
                      ? `${latestEvalForCurrent.overall_score} / 10`
                      : "--"}
                  </span>
                </div>
                <div className="mt-2.5">
                  <ScoreBar score={latestEvalForCurrent?.overall_score ?? 0} />
                </div>
                {latestEvalForCurrent?.spoken_feedback && (
                  <p className="mt-2.5 text-[11px] leading-4 text-white/65">
                    {latestEvalForCurrent.spoken_feedback}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[8px] uppercase tracking-[.16em] text-white/40">
                  Criteria ({activeCriteria.length})
                </p>
                {activeCriteria.length ? (
                  activeCriteria.map((c, i) => (
                    <div
                      key={c.criterion + i}
                      className="rounded-sm border border-white/[.08] bg-[#090a09] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white/90">
                          {formatCriterionLabel(c.criterion)}
                        </span>
                        <span className="font-mono text-[10px] text-primary font-semibold shrink-0">
                          {c.score > 0 ? `${c.score} / 5` : "--"}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-4 text-white/55 select-text">
                        {c.evidence}
                      </p>
                      {c.improvement && (
                        <p className="mt-1.5 border-t border-white/[.06] pt-1.5 text-[10px] leading-4 text-white/70">
                          Tip: {c.improvement}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-white/40">
                    Criteria will appear once the question loads.
                  </p>
                )}
              </div>

              {activeRagSnippets.length > 0 && (
                <div className="rounded-sm border border-primary/20 bg-primary/[.04] p-3">
                  <span className="font-mono text-[8px] uppercase tracking-[.14em] text-primary block mb-1.5">
                    Resume / JD Context Used
                  </span>
                  <div className="space-y-2">
                    {activeRagSnippets.map((snippet, idx) => (
                      <p
                        key={idx}
                        className="text-[11px] leading-4 text-white/70 line-clamp-3"
                      >
                        {snippet}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        </section>
      </main>

      <Dialog open={isReportOpen} onOpenChange={setIsReportOpen}>
        <DialogContent className="flex max-h-[90dvh] w-[95vw] sm:max-w-4xl flex-col gap-0 overflow-hidden border-white/15 bg-[#070708] p-0 text-white shadow-2xl">
          <DialogHeader className="shrink-0 border-b border-white/10 bg-[#0b0b0d] px-6 py-5 sm:px-8 sm:py-6 text-left">
            <div className="flex flex-wrap items-center justify-between gap-4 pr-8">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[.2em] text-white/45">
                  Session Report
                </p>
                <DialogTitle
                  className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl text-white"
                  style={pixelFont}
                >
                  Interview Performance Summary
                </DialogTitle>
                <DialogDescription className="mt-1.5 font-mono text-[11px] text-white/45">
                  {finalReport
                    ? `${finalReport.interview_type
                        .replaceAll("_", " ")
                        .toUpperCase()} · ${finalReport.level.toUpperCase()}${
                        finalReport.target_role
                          ? ` · ${finalReport.target_role}`
                          : ""
                      } · ${finalReport.questions_answered} ${
                        finalReport.questions_answered === 1
                          ? "question"
                          : "questions"
                      } · ${formatTime(finalReport.duration_seconds)}`
                    : "Synthesizing your interview rubric scores..."}
                </DialogDescription>
              </div>

              {finalReport && (
                <div className="rounded-md border border-white/15 bg-white/[.04] px-5 py-3 text-center shrink-0">
                  <div className="flex items-baseline justify-center gap-1">
                    <span
                      className="text-3xl sm:text-4xl font-bold text-white leading-none"
                      style={pixelFont}
                    >
                      {finalReport.session_average}
                    </span>
                    <span className="font-mono text-xs text-white/45">/ 10</span>
                  </div>
                  <span className="mt-1.5 block font-mono text-[8px] uppercase tracking-[.18em] text-white/45">
                    Overall Score
                  </span>
                </div>
              )}
            </div>
          </DialogHeader>

          {finalReport ? (
            <>
              <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-md border border-white/12 bg-[#0c0c0e] p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[.18em] text-white/55">
                      Key Strengths
                    </p>
                    <div className="mt-3.5 space-y-2.5">
                      {finalReport.strengths.length ? (
                        finalReport.strengths.map((item) => (
                          <p
                            key={item}
                            className="border-l-2 border-white/60 pl-3 text-xs sm:text-sm leading-5 text-white/85"
                          >
                            {item}
                          </p>
                        ))
                      ) : (
                        <p className="text-xs text-white/40">
                          No strengths recorded for this session.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-md border border-white/12 bg-[#0c0c0e] p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[.18em] text-white/55">
                      Areas to Improve
                    </p>
                    <div className="mt-3.5 space-y-2.5">
                      {finalReport.top_improvements.length ? (
                        finalReport.top_improvements.map((item) => (
                          <p
                            key={item}
                            className="border-l-2 border-white/25 pl-3 text-xs sm:text-sm leading-5 text-white/75"
                          >
                            {item}
                          </p>
                        ))
                      ) : (
                        <p className="text-xs text-white/40">
                          No improvement areas recorded.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[.18em] text-white/45 mb-3.5">
                    Question-by-Question Breakdown
                  </p>
                  {finalReport.question_breakdown.length ? (
                    <div className="space-y-4">
                      {finalReport.question_breakdown.map((q) => (
                        <div
                          key={`${q.question_id}-${q.question_number}`}
                          className="rounded-md border border-white/12 bg-[#0c0c0e] p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <h3 className="text-sm sm:text-base font-semibold text-white">
                              Q{q.question_number}. {q.question_title}
                            </h3>
                            <span className="rounded-xs border border-white/20 bg-white/[.06] px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                              {q.overall_score} / 10
                            </span>
                          </div>

                          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full bg-white"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(0, (q.overall_score / 10) * 100)
                                )}%`,
                              }}
                            />
                          </div>

                          {q.question_text && (
                            <p className="mt-3 text-xs leading-5 text-white/50 italic">
                              {q.question_text}
                            </p>
                          )}

                          {q.candidate_transcript && (
                            <div className="mt-3 rounded-xs border border-white/10 bg-black/50 p-3">
                              <span className="block font-mono text-[9px] uppercase tracking-[.16em] text-white/40 mb-1">
                                Your Response
                              </span>
                              <p className="text-xs leading-5 text-white/80 select-text">
                                {q.candidate_transcript}
                              </p>
                            </div>
                          )}

                          {q.criteria && q.criteria.length > 0 && (
                            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                              {q.criteria.map((c, idx) => (
                                <div
                                  key={c.criterion + idx}
                                  className="rounded-xs border border-white/10 bg-[#070708] p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-medium text-white/90">
                                      {formatCriterionLabel(c.criterion)}
                                    </span>
                                    <span className="font-mono text-[11px] font-semibold text-white/85 shrink-0">
                                      {c.score} / 5
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-[11px] leading-4 text-white/55">
                                    {c.evidence}
                                  </p>
                                  {c.improvement && (
                                    <p className="mt-1.5 border-t border-white/[.07] pt-1.5 text-[10px] leading-4 text-white/65">
                                      Tip: {c.improvement}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-md border border-white/10 bg-[#0c0c0e] p-6 text-center text-xs text-white/45">
                      No questions were answered before ending this session.
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0b0b0d] px-6 py-4 sm:px-8">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => downloadReportPdf(finalReport)}
                    className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200 transition cursor-pointer"
                  >
                    <FilePdf size={16} weight="bold" />
                    Download PDF Report
                  </button>
                  <button
                    onClick={copyReport}
                    className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-transparent px-3.5 py-2 font-mono text-xs text-white/75 hover:border-white/40 hover:text-white transition cursor-pointer"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? "Copied" : "Copy Summary"}
                  </button>
                </div>
                <button
                  onClick={() => router.push("/")}
                  className="rounded-md border border-white/20 bg-white/[.05] px-5 py-2 text-xs font-semibold text-white hover:bg-white hover:text-black cursor-pointer transition-colors"
                >
                  Back to Home
                </button>
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-sm text-white/50">
              Finalizing your interview report...
            </div>
          )}
        </DialogContent>
      </Dialog>

      {showColdStartHint && !isAgentAvailable && !isNoticeDismissed && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm border border-white/20 bg-[#080a08] p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-[.14em] text-primary font-semibold">
                Waiting for Voice Worker
              </span>
              <p className="text-xs text-white/70 leading-relaxed">
                Sarah has not joined the room yet. Make sure the backend worker
                is running:
              </p>
              <code className="block bg-black/60 px-2.5 py-1.5 text-[11px] font-mono text-primary select-all">
                uv run python -m agent.main start
              </code>
            </div>
            <button
              onClick={() => setIsNoticeDismissed(true)}
              aria-label="Dismiss notice"
              className="shrink-0 p-1 text-white/40 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function InterviewSessionWrapper() {
  const [bootstrap, setBootstrap] = useState<SessionBootstrap | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const stored = sessionStorage.getItem("interview_session");
    if (!stored) {
      setError(
        "No active interview session found. Configure and start a session from the home page."
      );
      return;
    }
    try {
      const data = JSON.parse(stored) as SessionBootstrap & {
        livekit_url?: string;
      };
      const normalized = { ...data, url: data.url || data.livekit_url || "" };
      if (!normalized.token || !normalized.url) {
        throw new Error("The LiveKit session token is incomplete.");
      }
      setBootstrap(normalized);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The saved interview session is invalid."
      );
    }
  }, []);

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center bg-black px-6 text-center text-white">
        <div className="max-w-md border border-white/15 bg-[#050605] p-8 rounded-lg">
          <p className="font-mono text-[10px] uppercase tracking-[.18em] text-primary">
            Session Unavailable
          </p>
          <h1 className="mt-3 text-2xl font-semibold" style={pixelFont}>
            Could not open interview room
          </h1>
          <p className="mt-3 text-sm leading-6 text-white/55">{error}</p>
          <Link
            href="/"
            className="mt-6 inline-block bg-white px-5 py-2.5 text-xs font-semibold text-black hover:bg-primary rounded-xs"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="grid min-h-dvh place-items-center bg-black font-mono text-[10px] uppercase tracking-[.18em] text-white/45">
        Loading interview studio...
      </div>
    );
  }

  return (
    <LiveKitRoom
      video={false}
      audio
      token={bootstrap.token}
      serverUrl={bootstrap.url}
      connect
      data-lk-theme="default"
    >
      <InterviewSession bootstrap={bootstrap} />
    </LiveKitRoom>
  );
}

export default function InterviewPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center bg-black font-mono text-[10px] uppercase tracking-[.18em] text-white/45">
          Loading interview...
        </div>
      }
    >
      <InterviewSessionWrapper />
    </Suspense>
  );
}
