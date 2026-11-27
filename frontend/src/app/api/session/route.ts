import { AccessToken } from "livekit-server-sdk";
import { type NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

const ALLOWED_TYPES = new Set(["behavioral", "technical", "system_design"]);
const ALLOWED_LEVELS = new Set(["intern", "junior", "mid"]);
const ALLOWED_COUNTS = new Set([3, 5]);
const MAX_CONTEXT_LENGTH = 2500;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const interviewType =
      typeof body.interview_type === "string"
        ? body.interview_type.toLowerCase().trim()
        : "behavioral";
    const level =
      typeof body.level === "string" ? body.level.toLowerCase().trim() : "mid";
    const questionCount =
      typeof body.question_count === "number" ? body.question_count : 3;
    const targetRole =
      typeof body.target_role === "string"
        ? body.target_role.trim().slice(0, 100)
        : "";
    const focusTopic =
      typeof body.focus_topic === "string"
        ? body.focus_topic.trim().slice(0, 100)
        : "";
    const candidateContext =
      typeof body.candidate_context === "string"
        ? body.candidate_context.trim().slice(0, MAX_CONTEXT_LENGTH)
        : "";

    const validatedType = ALLOWED_TYPES.has(interviewType)
      ? interviewType
      : "behavioral";
    const validatedLevel = ALLOWED_LEVELS.has(level) ? level : "mid";
    const validatedCount = ALLOWED_COUNTS.has(questionCount) ? questionCount : 3;

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      return NextResponse.json(
        { error: "LiveKit server credentials are not configured." },
        { status: 500 }
      );
    }

    const roomName = `room-${crypto.randomBytes(6).toString("hex")}`;
    const participantIdentity = `candidate-${crypto.randomBytes(4).toString("hex")}`;

    const participantMetadata = JSON.stringify({
      interview_type: validatedType,
      level: validatedLevel,
      question_count: validatedCount,
      target_role: targetRole,
      focus_topic: focusTopic,
      ...(candidateContext ? { candidate_context: candidateContext } : {}),
    });

    const at = new AccessToken(apiKey, apiSecret, {
      identity: participantIdentity,
      ttl: "1h",
      metadata: participantMetadata,
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();

    const backendUrl = process.env.RENDER_BACKEND_URL;
    if (backendUrl) {
      fetch(backendUrl, { cache: "no-store" }).catch(() => {});
    }

    return NextResponse.json({
      token,
      url: livekitUrl,
      roomName,
      config: {
        interview_type: validatedType,
        level: validatedLevel,
        question_count: validatedCount,
        target_role: targetRole,
        focus_topic: focusTopic,
        has_candidate_context: Boolean(candidateContext),
      },
    });
  } catch (e: unknown) {
    const message =
      e instanceof Error ? e.message : "Failed to initialize interview session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
