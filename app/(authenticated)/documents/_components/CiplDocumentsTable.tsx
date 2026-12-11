"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { FileText, Eye, Download, Share2, Paperclip } from "@/components/ui/icons";
import type { CiplArchiveRow } from "@/lib/db/queries/documents";
import { DocumentPreviewModal, type PreviewDocData } from "./DocumentPreviewModal";
import { TablePagination } from "@/components/ui/TablePagination";
import { copyTextToClipboard } from "@/lib/copy-to-clipboard";

interface CiplDocumentsTableProps {
  rows: CiplArchiveRow[];
}

export function CiplDocumentsTable({ rows }: CiplDocumentsTableProps) {
  const [previewDoc, setPreviewDoc] = useState<PreviewDocData | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const totalCount = rows.length;
  const pageCount = Math.ceil(totalCount / pageSize) || 1;
  const pagedRows = useMemo(() => {
    return rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
  }, [rows, pageIndex, pageSize]);

  // `ciplFileUrl` holds a private Storage object path
  // (`cipl/{wrr_id}/{upload_uuid}/{file}`, specs/04 §10.2), not a URL. It is
  // only readable through a signed URL, which the WRR detail page mints behind
  // its own `receiving.view` gate (getCiplSignedUrl). So every action here
  // routes to that page rather than putting the raw path in an href — which
  // would be a broken same-origin link and would publish the object path.
  const handleShare = async (row: CiplArchiveRow) => {
    const url = typeof window !== "undefined" ? `${window.location.origin}/receiving/${row.id}` : "";
    if (url && typeof navigator !== "undefined") {
      const documentNumber = row.commercialInvoiceNo || row.wrrNumber;
      const copied = await copyTextToClipboard(url);
      alert(copied
        ? `CIPL ${documentNumber} link copied. Paste it where you need it.`
        : `Could not copy the CIPL ${documentNumber} link. Open the document and copy its address instead.`);
    }
  };

  const handleDownload = (row: CiplArchiveRow) => {
    if (typeof window !== "undefined") {
      window.open(`/receiving/${row.id}`, "_blank", "noopener,noreferrer");
    }
  };

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface-white p-10 text-center">
        <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-navy/20 bg-brand-navy/10 text-brand-navy">
          <Paperclip size={24} aria-hidden="true" />
        </div>
        <h3 className="font-heading text-title-sm font-bold text-on-surface">No Supplier CI/PL Documents</h3>
        <p className="mt-1 max-w-md font-body text-body-sm text-text-grey">
          No imported commercial invoices or packing lists match your search. Uploaded supplier files will appear here automatically once attached during receiving.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-white shadow-elevation-1">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-outline-variant/30 bg-surface-light-grey">
                <th className="px-4 py-3 text-left font-label text-label uppercase tracking-wider text-text-grey">
                  Invoice / CI/PL #
                </th>
                <th className="px-4 py-3 text-left font-label text-label uppercase tracking-wider text-text-grey">
                  WRR Ref
                </th>
                <th className="px-4 py-3 text-left font-label text-label uppercase tracking-wider text-text-grey">
                  Date
                </th>
                <th className="px-4 py-3 text-left font-label text-label uppercase tracking-wider text-text-grey">
                  Supplier / Vendor
                </th>
                <th className="px-4 py-3 text-left font-label text-label uppercase tracking-wider text-text-grey">
                  Model
                </th>
                <th className="px-4 py-3 text-left font-label text-label uppercase tracking-wider text-text-grey">
                  Items / Qty
                </th>
                <th className="px-4 py-3 text-right font-label text-label uppercase tracking-wider text-text-grey">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {pagedRows.map((row) => {
                const displayInvoice = row.commercialInvoiceNo || "CIPL / Invoice";
                const formattedDate = new Date(row.createdAt).toISOString().slice(0, 10);

                return (
                  <tr key={row.id} className="hover:bg-surface-light-grey/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-mono text-mono-md font-bold text-on-surface">
                        <FileText size={15} className="text-brand-navy shrink-0" />
                        <span>{displayInvoice}</span>
                      </div>
                      {row.ciplFileUrl && (
                        <span className="inline-flex items-center gap-1 font-body text-[11px] text-brand-navy font-semibold">
                          <Paperclip size={11} /> Uploaded Document
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-text-grey">
                      <Link
                        href={`/receiving/${row.id}`}
                        className="font-bold text-brand-navy hover:underline"
                      >
                        {row.wrrNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-md text-text-grey">
                      {formattedDate}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-body text-body-md font-medium text-on-surface">
                        {row.vendorPartyName}
                      </div>
                      <div className="font-mono text-mono-sm text-text-grey">
                        {row.vendorPartyCode}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-md bg-brand-navy/10 px-2 py-0.5 font-label text-label uppercase text-brand-navy">
                        {row.flowType}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-md text-on-surface">
                      {row.itemCount} items / {row.totalQuantity.toLocaleString()} pcs
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewDoc({
                              id: row.id,
                              documentNumber: displayInvoice,
                              title: `Imported CI/PL Supplier Document — ${displayInvoice}`,
                              documentType: "cipl",
                              status: row.status,
                              organizationName: row.vendorPartyName,
                              // Not the object path — see handleShare above.
                              previewUrl: null,
                              downloadUrl: null,
                              snapshotHash: null,
                              generatedAt: row.confirmedAt ?? row.createdAt,
                              actorName: null,
                            });
                          }}
                          title="Preview Imported CIPL"
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 font-label text-label font-bold text-brand-navy hover:bg-background transition-colors focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
                        >
                          <Eye size={14} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShare(row)}
                          title="Copy Link"
                          className="inline-flex h-9 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-white px-2.5 text-text-grey hover:bg-surface-light-grey hover:text-on-surface focus:outline-hidden transition-colors"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(row)}
                          title="Download Document"
                          className="inline-flex h-9 items-center justify-center rounded-xl bg-brand-navy px-2.5 text-surface-white hover:bg-brand-navy/90 focus:outline-hidden transition-colors"
                        >
                          <Download size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <TablePagination
          pageIndex={pageIndex}
          pageSize={pageSize}
          totalCount={totalCount}
          pageCount={pageCount}
          canPreviousPage={pageIndex > 0}
          canNextPage={pageIndex < pageCount - 1}
          onPageChange={(newPageIndex) => setPageIndex(newPageIndex)}
          onPageSizeChange={(newPageSize) => {
            setPageSize(newPageSize);
            setPageIndex(0);
          }}
          pageSizeOptions={[5, 10, 20, 50]}
        />
      </div>

      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </>
  );
}
