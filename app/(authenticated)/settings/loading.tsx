// Settings loading skeleton — mirrors the page header + section card rhythm
// that every tab now shares, in design tokens rather than the raw slate
// palette it used before (specs/00-steering/settings-page-audit-2026-12-11.md
// findings X1 and X9).

export default function SettingsLoading() {
  return (
    <div className="max-w-4xl animate-pulse space-y-8" aria-busy="true" aria-label="Loading settings">
      {/* Page header */}
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-lg bg-border" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-background" />
      </div>

      {/* Two section cards */}
      {[0, 1].map((index) => (
        <div key={index} className="space-y-6 rounded-lg border border-border bg-surface p-6">
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <div className="h-10 w-10 rounded-lg bg-border" />
            <div className="flex-1 space-y-1.5">
              <div className="h-5 w-56 max-w-full rounded bg-border" />
              <div className="h-4 w-80 max-w-full rounded bg-background" />
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="h-10 rounded-lg bg-background" />
            <div className="h-10 rounded-lg bg-background" />
            <div className="h-10 rounded-lg bg-background sm:col-span-2" />
            <div className="h-10 rounded-lg bg-background" />
            <div className="h-10 rounded-lg bg-background" />
          </div>
        </div>
      ))}
    </div>
  );
}
