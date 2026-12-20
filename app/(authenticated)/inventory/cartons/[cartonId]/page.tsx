import { notFound, redirect } from "next/navigation";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db/client";
import { getDigitalCartonDetail } from "@/lib/db/queries/pallet-monitoring";

export default async function DigitalCartonDetailPage({ params }: { params: Promise<{ cartonId: string }> }) {
  const { cartonId } = await params;
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "inventory.read");
  if (permission.kind !== "authorized") notFound();
  const carton = await getDigitalCartonDetail(db, cartonId);
  if (!carton) notFound();
  redirect(carton.originalPallet ? `/inventory/pallets/${encodeURIComponent(carton.originalPallet)}` : "/inventory?tab=stock-view");
}
