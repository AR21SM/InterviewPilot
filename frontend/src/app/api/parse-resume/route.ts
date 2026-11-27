import { type NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_LENGTH = 2500;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select a PDF file to upload." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "PDF file must be under 5 MB." },
        { status: 400 }
      );
    }

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json(
        { error: "Only PDF files are supported." },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const { text, totalPages } = await extractText(bytes, { mergePages: true });

    const normalized = text
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!normalized) {
      return NextResponse.json(
        {
          error:
            "No selectable text found in this PDF. Try a text-based PDF or paste your resume directly.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      text: normalized.slice(0, MAX_TEXT_LENGTH),
      totalPages,
      truncated: normalized.length > MAX_TEXT_LENGTH,
    });
  } catch (e: unknown) {
    const message =
      e instanceof Error ? e.message : "Failed to read PDF file.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
