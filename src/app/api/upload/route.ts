import { issueSignedToken } from "@vercel/blob";
import { handleUpload, handleUploadPresigned, type HandleUploadBody, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { DRAFT_RE, KINDS, MAX_BYTES, isAcceptedName, uploadMode } from "@/lib/files";

function checkPath(pathname: string) {
  const [kind, draftId, name, ...rest] = pathname.split("/");
  if (rest.length || !KINDS.includes(kind as (typeof KINDS)[number]) || !DRAFT_RE.test(draftId ?? "") || !name)
    throw new Error("Invalid upload path");
  if (!isAcceptedName(name)) throw new Error("That file type isn't accepted");
}

/**
 * Lets the browser upload CAD files straight to private Blob storage.
 * Stores with a read-write token get a short-lived client token; stores connected through
 * Vercel OIDC (BLOB_STORE_ID, no token) get a presigned upload URL instead.
 */
export async function POST(request: Request) {
  const body = await request.json();
  const validUntil = Date.now() + 30 * 60 * 1000;
  try {
    if (uploadMode() === "presigned") {
      const json = await handleUploadPresigned({
        body: body as HandleUploadPresignedBody,
        request,
        getSignedToken: async (pathname) => {
          checkPath(pathname);
          // The browser already puts a random prefix on the file name, so the path is unique without a server suffix.
          const token = await issueSignedToken({ pathname, operations: ["put"], validUntil, maximumSizeInBytes: MAX_BYTES });
          return { token, urlOptions: { maximumSizeInBytes: MAX_BYTES, validUntil } };
        },
      });
      return NextResponse.json(json);
    }
    const json = await handleUpload({
      body: body as HandleUploadBody,
      request,
      onBeforeGenerateToken: async (pathname) => {
        checkPath(pathname);
        return { maximumSizeInBytes: MAX_BYTES, addRandomSuffix: true, validUntil };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    console.error("[upload]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
