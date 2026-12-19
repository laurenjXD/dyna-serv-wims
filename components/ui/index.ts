// Dyna-Serv WIMS Unified UI Design System Primitives
// Sourced from specs/00-steering/design.md & ui-ux-design-plan.md

export * from "./Button";
export * from "./Badge";
export * from "./StatusBadge";
export * from "./Card";
export * from "./Input";
export * from "./SearchInput";
export * from "./Select";
export * from "./Textarea";
export * from "./Checkbox";
export * from "./Radio";
export * from "./Switch";
export * from "./Modal";
export * from "./Alert";
export * from "./EmptyState";
export * from "./WorkflowState";
export * from "./StatCard";
export * from "./Skeleton";
export * from "./LoadingSpinner";
export * from "./Tabs";
export * from "./Tooltip";
export * from "./Typography";
export * from "./TablePagination";
export * from "./UrlTablePagination";
export * from "./Page";
export * from "./FilterSelect";
export * from "./FilterDateInput";
export * from "./FilterSearchInput";
export * from "./MobileDataCard";

// BoardUI leaf components (adoption slice 2, 2026-12-11). Provenance and
// deviations are recorded in each file's header.
export * from "./Counter";
export * from "./Kbd";

// BoardUI slice 4 (table + pagination). There is deliberately no table
// *component*: the shared table appearance is the `bui-table` class in
// app/globals.css, applied to the native markup that
// components/tables/DataTable.tsx already renders. `TablePagination` above is
// what the pagination here stands beside; it stays until every caller has
// moved (slice 8).
export * from "./pagination";
export * from "./TableSkeleton";
