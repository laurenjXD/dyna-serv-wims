import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db/client";
import { pickLists } from "@/lib/db/schema/pick_lists";
import { getStorageClient } from "@/lib/supabase/storage";

type RouteParams = { params: Promise<{ pickListId: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const { pickListId } = await params;
  const [pickList] = await db.select({
    path: pickLists.draSourcePath,
    fileName: pickLists.draSourceFileName,
    mimeType: pickLists.draSourceMimeType,
  }).from(pickLists).where(eq(pickLists.id, pickListId)).limit(1);

  if (!pickList) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "documents.read");
  if (permission.kind !== "authorized") return NextResponse.json({ error: "Document not found." }, { status: 404 });
  if (!pickList.path || !pickList.fileName || !pickList.mimeType) {
    return NextResponse.json({ error: "This pick list has no archived DRA source." }, { status: 404 });
  }

  const result = await (await getStorageClient()).from("dra-documents").download(pickList.path);
  if (result.error) return NextResponse.json({ error: "The archived DRA could not be downloaded." }, { status: 502 });
  const filename = pickList.fileName.replace(/[\r\n"\\]/g, "-");
  return new NextResponse(await result.data.arrayBuffer(), {
    headers: {
      "Content-Type": pickList.mimeType,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
