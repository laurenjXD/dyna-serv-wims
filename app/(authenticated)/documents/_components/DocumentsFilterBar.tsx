"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, X } from "@/components/ui/icons";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { FilterDateInput, FilterSearchInput, FilterSelect } from "@/components/ui";
import { Modal, ModalBody } from "@/components/ui/Modal";

export interface FilterPartyOption {
  id: string;
  name: string;
  code: string;
}

export function useDocumentsArchiveSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const searchValue = searchParams.get("q") ?? "";
  const onSearchValueChange = useCallback((value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value.trim()) params.set("q", value);
    else params.delete("q");
    params.delete("page");
    startTransition(() => router.replace(`${pathname}?${params.toString()}`));
  }, [pathname, router, searchParams]);

  return { searchValue, onSearchValueChange };
}

interface DocumentsFilterBarProps {
  organizations: FilterPartyOption[];
  activeTab: string;
  showOrganizationFilter: boolean;
  showSearch?: boolean;
}

export function DocumentsFilterBar({
  organizations,
  activeTab,
  showOrganizationFilter,
  showSearch = false,
}: DocumentsFilterBarProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false);
  const desktopTriggerRef = useRef<HTMLButtonElement>(null);
  const desktopPopoverRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const { searchValue: currentSearch, onSearchValueChange: updateSearch } = useDocumentsArchiveSearch();

  const currentParty = searchParams.get("partyId") ?? "";
  const currentFrom = searchParams.get("from") ?? "";
  const currentTo = searchParams.get("to") ?? "";

  const updateParam = useCallback(
    (name: string, value: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value.trim().length > 0) {
        params.set(name, value);
      } else {
        params.delete(name);
      }
      params.delete("page"); // reset pagination on filter change
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`);
      });
    },
    [pathname, router, searchParams],
  );

  const clearAllFilters = useCallback(() => {
    const params = new URLSearchParams();
    params.set("tab", activeTab);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }, [activeTab, pathname, router]);

  // When records are present, DataTable owns the quick-search reset action.
  // Keep a reset here for the empty-result toolbar where DataTable is not rendered.
  const hasActiveFilters = Boolean(currentParty || currentFrom || currentTo || (showSearch && currentSearch));
  useEffect(() => {
    if (!desktopFiltersOpen) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!desktopPopoverRef.current?.contains(target) && !desktopTriggerRef.current?.contains(target)) {
        setDesktopFiltersOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDesktopFiltersOpen(false);
        desktopTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [desktopFiltersOpen]);
  const filterFields = () => (
    <>
      {showSearch && (
        <div className="min-w-0 sm:col-span-2 xl:col-span-1">
          <FilterSearchInput
            aria-label="Search documents, references, lots, or organizations"
            placeholder="Search documents, references, lots, or organizations"
            value={currentSearch}
            onChange={(event) => updateSearch(event.target.value)}
            onClear={() => updateSearch("")}
            suggestions={organizations.slice(0, 20).map((organization) => ({
              id: organization.id,
              label: organization.name,
              description: organization.code,
            }))}
          />
        </div>
      )}
      {showOrganizationFilter && (
        <div className="min-w-0">
          <FilterSelect
            label="Organization"
            value={currentParty}
            onChange={(value) => updateParam("partyId", value)}
            options={[
              { value: "", label: "All Organizations" },
              ...organizations.map((org) => ({ value: org.id, label: `${org.name} (${org.code})` })),
            ]}
            className="w-full sm:min-w-0"
          />
        </div>
      )}
      <FilterDateInput label="From" value={currentFrom} onChange={(e) => updateParam("from", e.target.value)} aria-label="Filter from date" className="w-full sm:w-full sm:min-w-0" />
      <FilterDateInput label="To" value={currentTo} onChange={(e) => updateParam("to", e.target.value)} aria-label="Filter to date" className="w-full sm:w-full sm:min-w-0" />
    </>
  );

  const resetButton = (
    <button
      type="button"
      onClick={clearAllFilters}
      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 font-body text-sm font-semibold text-text-secondary hover:border-primary hover:text-text-primary transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      title="Reset all filters"
    >
      <X size={14} aria-hidden="true" /><span>Reset</span>
    </button>
  );

  return (
    <div className="relative w-full min-w-0">
      <div className="hidden items-center justify-end md:flex">
        <button ref={desktopTriggerRef} type="button" aria-label={hasActiveFilters ? "Open document filters, filters active" : "Open document filters"} aria-haspopup="dialog" aria-expanded={desktopFiltersOpen} onClick={() => setDesktopFiltersOpen((open) => !open)} className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-text-primary shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Filter size={18} aria-hidden="true" />
          {hasActiveFilters && <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-primary ring-2 ring-surface" />}
        </button>
        {desktopFiltersOpen && (
          <div ref={desktopPopoverRef} role="dialog" aria-label="Filter documents" className="absolute right-0 top-full z-(--z-menu) mt-2 grid w-[min(28rem,calc(100vw-2rem))] grid-cols-1 items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-elevation-2">
            <div className="col-span-full grid grid-cols-1 gap-3 [&>*]:!col-span-1">{filterFields()}</div>
            {hasActiveFilters && <div className="col-span-full flex justify-end">{resetButton}</div>}
          </div>
        )}
      </div>
      <div className="md:hidden">
        <button type="button" aria-label={hasActiveFilters ? "Open document filters, filters active" : "Open document filters"} aria-haspopup="dialog" aria-expanded={mobileFiltersOpen} onClick={() => setMobileFiltersOpen(true)} className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-text-primary shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Filter size={18} aria-hidden="true" />
          {hasActiveFilters && <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-primary ring-2 ring-surface" />}
        </button>
        <Modal isOpen={mobileFiltersOpen} onClose={() => setMobileFiltersOpen(false)} title="Filter documents" description="Narrow the document list by date, organization, or search." surface="office" size="full" className="!top-auto !bottom-0 !h-[min(88dvh,48rem)] !max-h-[88dvh] !w-full !translate-y-0 !rounded-b-none">
          <ModalBody className="space-y-4 !p-4">
            <div className="grid grid-cols-1 gap-3 [&>*]:!col-span-1">{filterFields()}</div>
          </ModalBody>
          <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-slate-50 p-4">
            {hasActiveFilters ? <div>{resetButton}</div> : <span className="text-sm text-text-secondary">No active filters</span>}
            <button type="button" onClick={() => setMobileFiltersOpen(false)} className="min-h-11 rounded-lg bg-brand-navy px-5 font-label text-label font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Done</button>
          </div>
        </Modal>
      </div>
    </div>
  );
}
