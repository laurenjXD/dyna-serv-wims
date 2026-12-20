"use server";

import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { commitWithdrawal, requestFifoOverride } from "@/lib/actions/withdrawals";
import { getStorageClient } from "@/lib/supabase/storage";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { approveCycleCount, createCycleCount, postCycleCount, recordCycleCount, rejectCycleCount, requestCycleCountRecount, submitCycleCount } from "@/lib/actions/cycle-count";

async function removeFailedDraArchive(path: string) {
  try {
    const admin = createServiceRoleClient();
    await admin.storage.from("dra-documents").remove([path]);
  } catch {
    // A failed cleanup leaves an unreferenced object; it never creates a
    // pick-list link and can be removed by the existing storage retention job.
  }
}

export async function createPickList(formData: FormData): Promise<void> {
  const raw = formData.get("request");
  if (typeof raw !== "string") redirect("/inventory?pickListError=invalid_request");
  const uploadedFile = formData.get("draSource");
  const draFile = uploadedFile instanceof File && uploadedFile.size > 0 ? uploadedFile : null;
  const mimeByExtension: Record<string, string> = {
    pdf: "application/pdf",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
    csv: "text/csv",
  };
  let draArchive: { path: string; fileName: string; mimeType: string; sha256: string; uploadedByUserId: string; uploadedAt: Date } | undefined;
  let draPath: string | undefined;
  if (draFile) {
    const extension = draFile.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = mimeByExtension[extension];
    if (!mimeType || draFile.size > 10 * 1024 * 1024) redirect("/inventory?pickListError=dra_source_invalid");
    const resolver = await createPageResolver();
    const permission = await requirePermission(resolver, "pick_list.generate");
    if (permission.kind !== "authorized") redirect("/inventory?pickListError=forbidden");
    const safeFileName = draFile.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120) || `source.${extension}`;
    const bytes = Buffer.from(await draFile.arrayBuffer());
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    draPath = `pick-list-sources/${randomUUID()}/${safeFileName}`;
    try {
      const storage = await getStorageClient();
      const upload = await storage.from("dra-documents").upload(draPath, bytes, { contentType: mimeType, upsert: false });
      if (upload.error) redirect("/inventory?pickListError=dra_source_archive_failed");
    } catch {
      await removeFailedDraArchive(draPath);
      redirect("/inventory?pickListError=dra_source_archive_failed");
    }
    draArchive = { path: draPath, fileName: safeFileName, mimeType, sha256, uploadedByUserId: permission.context.userId, uploadedAt: new Date() };
  }
  let result: Awaited<ReturnType<typeof commitWithdrawal>>;
  try {
    const resolver = await createPageResolver();
    result = await commitWithdrawal(resolver, { ...JSON.parse(raw), expiryAcknowledgement: {
      acknowledged: formData.get("expiryAcknowledged") === "yes", reason: String(formData.get("expiryReason") ?? ""), reviewKey: String(formData.get("expiryReviewKey") ?? ""),
    } }, undefined, draArchive);
  } catch {
    if (draPath) await removeFailedDraArchive(draPath);
    redirect("/inventory?pickListError=unable_to_reserve_stock");
  }

  if (!result.ok) {
    if (draPath) await removeFailedDraArchive(draPath);
    redirect(`/inventory?pickListError=${encodeURIComponent(result.errors.join(","))}`);
  }

  // Refresh the queues before returning to the Pick Lists confirmation. The
  // operator explicitly chooses Dispatch beside the generated PDF.
  revalidatePath("/inventory");
  revalidatePath("/outgoing");
  revalidatePath("/pick-lists");
  redirect(`/inventory?tab=pick-lists&pickListCreated=${encodeURIComponent(result.pickListId)}`);
}

export async function requestPickListOverride(formData: FormData): Promise<void> {
  const raw = formData.get("request");
  const reason = formData.get("reason");
  if (typeof raw !== "string" || typeof reason !== "string") {
    redirect("/inventory?pickListError=invalid_override_request");
  }

  const uploadedFile = formData.get("draSource");
  const draFile = uploadedFile instanceof File && uploadedFile.size > 0 ? uploadedFile : null;
  let draPath: string | undefined;
  let draArchive: { path: string; fileName: string; mimeType: string; sha256: string; uploadedByUserId: string; uploadedAt: Date } | undefined;
  if (draFile) {
    const extension = draFile.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = ({ pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel", csv: "text/csv" } as Record<string, string>)[extension];
    if (!mimeType || draFile.size > 10 * 1024 * 1024) redirect("/inventory?pickListError=dra_source_invalid");
    const resolver = await createPageResolver();
    const permission = await requirePermission(resolver, "fifo_override.request");
    if (permission.kind !== "authorized") redirect("/inventory?pickListError=forbidden");
    const fileName = draFile.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120) || `source.${extension}`;
    const bytes = Buffer.from(await draFile.arrayBuffer());
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    draPath = `pick-list-sources/${randomUUID()}/${fileName}`;
    try {
      const upload = await (await getStorageClient()).from("dra-documents").upload(draPath, bytes, { contentType: mimeType, upsert: false });
      if (upload.error) redirect("/inventory?pickListError=dra_source_archive_failed");
      draArchive = { path: draPath, fileName, mimeType, sha256, uploadedByUserId: permission.context.userId, uploadedAt: new Date() };
    } catch {
      await removeFailedDraArchive(draPath);
      redirect("/inventory?pickListError=dra_source_archive_failed");
    }
  }
  let result: Awaited<ReturnType<typeof requestFifoOverride>>;
  try {
    const resolver = await createPageResolver();
    result = await requestFifoOverride(
      resolver,
      JSON.parse(raw),
      reason,
      undefined,
      draArchive,
    );
  } catch {
    if (draPath) await removeFailedDraArchive(draPath);
    redirect("/inventory?pickListError=override_request_failed");
  }
  if (!result.ok) {
    if (draPath) await removeFailedDraArchive(draPath);
    redirect(`/inventory?pickListError=${encodeURIComponent(result.errors.join(","))}`);
  }

  revalidatePath("/inventory");
  revalidatePath("/approvals");
  redirect(`/inventory?overrideRequested=${encodeURIComponent(result.requestNumber)}`);
}

export async function createApprovedPickList(formData: FormData): Promise<void> {
  const raw = formData.get("request");
  if (typeof raw !== "string") redirect("/inventory?pickListError=invalid_approval");

  let result: Awaited<ReturnType<typeof commitWithdrawal>>;
  try {
    result = await commitWithdrawal(await createPageResolver(), JSON.parse(raw));
  } catch {
    redirect("/inventory?pickListError=approval_unavailable");
  }
  if (!result.ok) {
    redirect(`/inventory?pickListError=${encodeURIComponent(result.errors.join(","))}`);
  }

  revalidatePath("/inventory");
  revalidatePath("/outgoing");
  revalidatePath("/approvals");
  redirect(`/inventory?tab=pick-lists&pickListCreated=${encodeURIComponent(result.pickListId)}`);
}

export async function markPickListReadyForDispatch(formData: FormData): Promise<void> {
  const pickListId = formData.get("pickListId");
  if (typeof pickListId !== "string" || !pickListId) {
    redirect("/inventory?tab=pick-lists&pickListError=invalid_pick_list");
  }

  // Kept as a compatibility action for older rendered forms/bookmarks. The
  // old implementation changed allocated -> picked directly, which bypassed
  // the approval gate. Approval now owns that transition.
  redirect(`/pick-lists/${pickListId}/pick`);
}

function cycleCountRedirect(result: { ok: boolean; sessionId?: string; reason?: string }): never {
  const params = new URLSearchParams({ tab: "stock-count" });
  if (result.sessionId) params.set("count", result.sessionId);
  if (!result.ok) params.set("error", result.reason ?? "cycle_count_failed");
  redirect(`/inventory?${params.toString()}`);
}

export async function createCycleCountAction(formData: FormData): Promise<void> {
  cycleCountRedirect(await createCycleCount(await createPageResolver(), String(formData.get("locationId") ?? ""), randomUUID()));
}

export async function recordCycleCountAction(formData: FormData): Promise<void> {
  const sessionId = String(formData.get("sessionId") ?? "");
  cycleCountRedirect({ ...(await recordCycleCount(await createPageResolver(), sessionId, String(formData.get("lineId") ?? ""), Number(formData.get("countedQty")), String(formData.get("note") ?? ""), formData.get("zeroConfirmed") === "yes")), sessionId });
}

export async function submitCycleCountAction(formData: FormData): Promise<void> {
  cycleCountRedirect(await submitCycleCount(await createPageResolver(), String(formData.get("sessionId") ?? ""), formData.get("missingLinesConfirmed") === "yes"));
}

export async function approveCycleCountAction(formData: FormData): Promise<void> {
  cycleCountRedirect(await approveCycleCount(await createPageResolver(), String(formData.get("sessionId") ?? "")));
}

export async function rejectCycleCountAction(formData: FormData): Promise<void> {
  cycleCountRedirect(await rejectCycleCount(await createPageResolver(), String(formData.get("sessionId") ?? ""), String(formData.get("reason") ?? "")));
}

export async function requestCycleCountRecountAction(formData: FormData): Promise<void> {
  cycleCountRedirect(await requestCycleCountRecount(
    await createPageResolver(),
    String(formData.get("sessionId") ?? ""),
    String(formData.get("lineId") ?? ""),
    String(formData.get("reason") ?? ""),
  ));
}

export async function postCycleCountAction(formData: FormData): Promise<void> {
  const sessionId = String(formData.get("sessionId") ?? "");
  cycleCountRedirect({ ...(await postCycleCount(await createPageResolver(), sessionId)), sessionId });
}
