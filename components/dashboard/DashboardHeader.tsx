"use client";

import React, { useState } from "react";
import {
  RefreshCw,
  FileDown,
  Settings2,
} from "@/components/ui/icons";

export type DateHorizon = "Today" | "7D" | "30D MTD" | "90D QTD" | "Custom";

interface DashboardHeaderProps {
  title?: string | null;
  description?: string | null;
  dateHorizon: DateHorizon;
  onDateHorizonChange: (horizon: DateHorizon) => void;
  onRefresh?: () => Promise<void> | void;
  onGenerateReport?: () => Promise<void> | void;
  canCustomize?: boolean;
  onEdit?: () => void;
}

export function DashboardHeader({
  title = "Operations Dashboard",
  description = "Real-time warehouse telemetry, location occupancy, and stock positions",
  dateHorizon,
  onDateHorizonChange,
  onRefresh,
  onGenerateReport,
  canCustomize = false,
  onEdit,
}: DashboardHeaderProps) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const presets: DateHorizon[] = ["Today", "7D", "30D MTD", "90D QTD", "Custom"];

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      if (onRefresh) {
        await onRefresh();
      }
    } finally {
      setTimeout(() => setIsSyncing(false), 400);
    }
  };

  const handleReportClick = async () => {
    setIsGeneratingPdf(true);
    try {
      if (onGenerateReport) {
        await onGenerateReport();
      }
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <header className="mb-6 min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5">
      <div className={`flex min-w-0 flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:gap-6 ${title ? "2xl:justify-between" : "2xl:justify-end"}`}>
        {/* Title & Subtitle */}
        {title && (
          <div className="min-w-0 flex-1">
            <h1 className="wrap-break-word font-heading text-title-lg font-extrabold tracking-tight text-brand-navy sm:text-headline-md">
              {title}
            </h1>
            {description && (
              <p className="mt-0.5 wrap-break-word font-body text-body-xs text-text-grey sm:text-body-sm">
                {description}
              </p>
            )}
          </div>
        )}

        {/* Global Toolbar Controls */}
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2.5 sm:gap-3 2xl:w-auto 2xl:justify-end">
          {/* Date Horizon Switcher */}
          <div className="flex h-10 min-w-0 w-full shrink-0 items-center gap-1 overflow-x-auto rounded-xl bg-surface-light-grey p-1 font-label text-[11px] font-bold sm:w-auto sm:text-label-xs">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onDateHorizonChange(preset)}
                className={`flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg px-2 transition-all sm:px-3 ${
                  dateHorizon === preset
                    ? "bg-brand-navy text-white shadow-xs font-extrabold"
                    : "text-text-grey hover:text-on-surface hover:bg-surface/60"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3 font-label text-label-xs font-bold text-text-grey transition-colors hover:bg-surface-light-grey hover:text-on-surface focus:outline-hidden"
            title="Refresh dashboard data"
          >
            <RefreshCw size={13} className={isSyncing ? "animate-spin text-brand-navy" : ""} />
            <span>Refresh</span>
          </button>

          {canCustomize && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-brand-navy bg-surface px-3.5 font-label text-label-xs font-bold text-brand-navy transition-colors hover:bg-surface-light-grey focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-navy"
            >
              <Settings2 size={13} aria-hidden="true" />
              <span>Edit Dashboard</span>
            </button>
          )}

          {/* Primary Action: Export / Generate Report */}
          <button
            type="button"
            onClick={handleReportClick}
            disabled={isGeneratingPdf}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-brand-navy px-3.5 font-label text-label-xs font-bold text-white shadow-xs transition-all hover:bg-brand-navy/90 active:scale-98 focus:outline-hidden cursor-pointer"
          >
            {isGeneratingPdf ? (
              <>
                <RefreshCw size={13} className="animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <FileDown size={13} />
                <span>Export Report (PDF)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
