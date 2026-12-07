import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { DRAFT_RE, KINDS, MAX_BYTES, isAcceptedName } from "@/lib/files";

/** Issues short-lived tokens so the browser can upload CAD files straight to private Blob storage. */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const [kind, draftId, name, ...rest] = pathname.split("/");
        if (rest.length || !KINDS.includes(kind as (typeof KINDS)[number]) || !DRAFT_RE.test(draftId ?? "") || !name)
          throw new Error("Invalid upload path");
        if (!isAcceptedName(name)) throw new Error("That file type isn't accepted");
        return {
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: true,
          validUntil: Date.now() + 30 * 60 * 1000,
        };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
