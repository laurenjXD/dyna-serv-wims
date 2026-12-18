"use client";

import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type KeyboardEvent } from "react";
import { Bot, Send, Sparkles } from "@/components/ui/icons";
import { Button } from "@/components/ui/Button";
import { Modal, ModalBody } from "@/components/ui/Modal";
import { useConnectivityStatus } from "@/lib/shell/use-connectivity";
import { useOfflineStatus } from "@/lib/offline/provider";
import { assistantPageContextFromPath } from "@/lib/ai/auth/assistant-page-context";
import { usePathname } from "next/navigation";
import { useFormatSettings } from "@/components/global/FormatSettingsProvider";
import type { PublishedPolicyDocument } from "@/lib/policy-documents";

type AnswerSource = { title: string; href?: string; sourceType: "help" | "report" | "record"; asOf?: string };
type ChatTurn = { role: "user" | "assistant"; content: string; sources?: AnswerSource[] };
type LauncherPosition = { left: number; top: number };
const LAUNCHER_SIZE = 56;
const EDGE_GAP = 8;
const POSITION_STORAGE_KEY = "wims:assistant-launcher-position:v1";

function clampLauncherPosition(position: LauncherPosition, safe: { floor: boolean; scanFlow: boolean; desktopSidebarOpen: boolean }): LauncherPosition {
  const desktop = window.innerWidth >= 1024;
  const minLeft = desktop ? (safe.desktopSidebarOpen ? 280 : 80) : EDGE_GAP;
  const maxLeft = Math.max(minLeft, window.innerWidth - LAUNCHER_SIZE - EDGE_GAP);
  const minTop = safe.scanFlow ? EDGE_GAP : (desktop ? 84 : 64);
  const bottomClearance = safe.floor && !desktop && !safe.scanFlow ? 128 : EDGE_GAP;
  const maxTop = Math.max(minTop, window.innerHeight - LAUNCHER_SIZE - bottomClearance);
  return {
    left: Math.max(minLeft, Math.min(position.left, maxLeft)),
    top: Math.max(minTop, Math.min(position.top, maxTop)),
  };
}

function describePosition(position: LauncherPosition): string {
  const horizontalMax = Math.max(1, window.innerWidth - LAUNCHER_SIZE - EDGE_GAP * 2);
  const verticalMax = Math.max(1, window.innerHeight - LAUNCHER_SIZE - EDGE_GAP * 2);
  const horizontal = Math.round(((position.left - EDGE_GAP) / horizontalMax) * 100);
  const vertical = Math.round(((position.top - EDGE_GAP) / verticalMax) * 100);
  return `Assistant button position: ${horizontal}% from the left, ${vertical}% from the top. Use Enter or Space to open it.`;
}

const ERROR_COPY = "The assistant is temporarily unavailable. Continue with the page’s normal workflow or try again later.";

export function AssistantLauncher({ floor, scanFlow, desktopSidebarOpen }: { floor: boolean; scanFlow: boolean; desktopSidebarOpen: boolean }) {
  const pathname = usePathname() ?? "/";
  const isPartyPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const pageContext = assistantPageContextFromPath(pathname);
  const { formatDateTime } = useFormatSettings();
  const connectivity = useConnectivityStatus();
  const offline = useOfflineStatus();
  const isOnline = offline.connectivity === "checking" ? connectivity !== "offline" : offline.connectivity === "online";
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disclosure, setDisclosure] = useState<PublishedPolicyDocument | null>(null);
  const [disclosureAcknowledged, setDisclosureAcknowledged] = useState(false);
  const [disclosureLoading, setDisclosureLoading] = useState(false);
  const [disclosureError, setDisclosureError] = useState<string | null>(null);
  const [acknowledgingDisclosure, setAcknowledgingDisclosure] = useState(false);
  const [position, setPosition] = useState<LauncherPosition>({ left: 0, top: 0 });
  const [positionReady, setPositionReady] = useState(false);
  const [moveAnnouncement, setMoveAnnouncement] = useState("");
  const dragStart = useRef<{ pointerId: number; x: number; y: number; left: number; top: number } | null>(null);
  const didDrag = useRef(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setDisclosureLoading(true);
    setDisclosureError(null);
    void fetch("/api/ai/disclosure", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { document?: PublishedPolicyDocument; acknowledged?: boolean; error?: string };
        if (!response.ok || !result.document) throw new Error(result.error ?? "The AI disclosure is not available yet.");
        setDisclosure(result.document);
        setDisclosureAcknowledged(Boolean(result.acknowledged));
      })
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        setDisclosure(null);
        setDisclosureAcknowledged(false);
        setDisclosureError(loadError instanceof Error ? loadError.message : "The AI disclosure is not available yet.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDisclosureLoading(false);
      });
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (positionReady) return;
    let saved: LauncherPosition | null = null;
    try {
      const value = JSON.parse(window.localStorage.getItem(POSITION_STORAGE_KEY) ?? "null") as Partial<LauncherPosition> | null;
      if (value && Number.isFinite(value.left) && Number.isFinite(value.top)) saved = { left: value.left!, top: value.top! };
    } catch { /* Use the default position when storage is unavailable or malformed. */ }
    const mobileFloorOffset = floor ? 128 : 24;
    setPosition(clampLauncherPosition(saved ?? { left: window.innerWidth - LAUNCHER_SIZE - 24, top: window.innerHeight - LAUNCHER_SIZE - mobileFloorOffset }, { floor, scanFlow, desktopSidebarOpen }));
    setPositionReady(true);
  }, [floor, scanFlow, desktopSidebarOpen, positionReady]);

  useEffect(() => {
    if (positionReady) setPosition((current) => clampLauncherPosition(current, { floor, scanFlow, desktopSidebarOpen }));
    const onResize = () => setPosition((current) => clampLauncherPosition(current, { floor, scanFlow, desktopSidebarOpen }));
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [floor, scanFlow, desktopSidebarOpen, positionReady]);

  useEffect(() => {
    if (!positionReady) return;
    try { window.localStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify(position)); } catch { /* Dragging still works for this page view. */ }
  }, [position, positionReady]);

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    dragStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: position.left, top: position.top };
    didDrag.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) didDrag.current = true;
    if (didDrag.current) setPosition(clampLauncherPosition({ left: start.left + dx, top: start.top + dy }, { floor, scanFlow, desktopSidebarOpen }));
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (dragStart.current?.pointerId === event.pointerId) dragStart.current = null;
    if (didDrag.current) setMoveAnnouncement(describePosition(position));
    if (didDrag.current) window.setTimeout(() => { didDrag.current = false; }, 0);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = event.shiftKey ? 64 : 20;
    const offsets: Record<string, LauncherPosition> = {
      ArrowLeft: { left: -delta, top: 0 }, ArrowRight: { left: delta, top: 0 },
      ArrowUp: { left: 0, top: -delta }, ArrowDown: { left: 0, top: delta },
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = clampLauncherPosition({ left: position.left + offset.left, top: position.top + offset.top }, { floor, scanFlow, desktopSidebarOpen });
    setPosition(next);
    setMoveAnnouncement(describePosition(next));
  }

  async function acknowledgeDisclosure() {
    if (!disclosure || !isOnline || acknowledgingDisclosure) return;
    setAcknowledgingDisclosure(true);
    setDisclosureError(null);
    try {
      const response = await fetch("/api/ai/disclosure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: disclosure.id, confirmed: true }),
      });
      const result = await response.json() as { acknowledged?: boolean; error?: string };
      if (!response.ok || !result.acknowledged) {
        setDisclosureError(result.error ?? "Your response could not be recorded. Try again later.");
        if (response.status === 409) {
          setDisclosureAcknowledged(false);
          void fetch("/api/ai/disclosure", { cache: "no-store" }).then(async (currentResponse) => {
            const current = await currentResponse.json() as { document?: PublishedPolicyDocument; acknowledged?: boolean; error?: string };
            if (!currentResponse.ok || !current.document) throw new Error(current.error ?? "The AI disclosure is not available yet.");
            setDisclosure(current.document);
            setDisclosureAcknowledged(Boolean(current.acknowledged));
            setDisclosureError("The disclosure changed. Review the current version before continuing.");
          }).catch(() => setDisclosureError("The current AI disclosure is not available yet."));
        }
        return;
      }
      setDisclosureAcknowledged(true);
      setDisclosureError(null);
    } catch {
      setDisclosureError("Your response could not be recorded. Check your connection and try again.");
    } finally {
      setAcknowledgingDisclosure(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || busy || !isOnline) return;
    setError(null);
    setBusy(true);
    setTurns((current) => [...current, { role: "user", content: trimmed }]);
    setQuestion("");
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, pageContext }),
      });
      const result = await response.json() as { answer?: string; sources?: AnswerSource[]; error?: string };
      if (!response.ok || typeof result.answer !== "string") {
        if (response.status === 428) {
          setTurns((current) => current.slice(0, -1));
          setQuestion(trimmed);
          setDisclosureAcknowledged(false);
          setDisclosureError("The current disclosure needs your review before a message can be sent.");
          void fetch("/api/ai/disclosure", { cache: "no-store" }).then(async (currentResponse) => {
            const current = await currentResponse.json() as { document?: PublishedPolicyDocument; acknowledged?: boolean; error?: string };
            if (!currentResponse.ok || !current.document) throw new Error(current.error ?? "The AI disclosure is not available yet.");
            setDisclosure(current.document);
            setDisclosureAcknowledged(Boolean(current.acknowledged));
            setDisclosureError("The disclosure changed. Review the current version before continuing.");
          }).catch(() => setDisclosureError("The current AI disclosure is not available yet."));
        }
        setError(response.status === 429 ? "The assistant has reached its request limit. Try again later." : ERROR_COPY);
        return;
      }
      setTurns((current) => [...current, { role: "assistant", content: result.answer!, sources: result.sources ?? [] }]);
    } catch {
      setError(ERROR_COPY);
    } finally {
      setBusy(false);
    }
  }

  if (isPartyPortal) return null;

  return (
    <>
      <div className="print:hidden fixed z-[45]" style={{ left: position.left, top: position.top, visibility: positionReady ? "visible" : "hidden" }}>
        <button
          type="button"
          aria-label="Open AI assistant. Drag to move, or use arrow keys to reposition."
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-describedby="assistant-launcher-help"
          title="Ask AI · drag to move · use arrow keys to reposition"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={moveWithKeyboard}
          onClick={(event) => {
            if (didDrag.current) { didDrag.current = false; event.preventDefault(); return; }
            setOpen(true);
          }}
          className="flex h-14 w-14 touch-none select-none items-center justify-center rounded-full border border-primary/20 bg-primary text-surface shadow-elevation-3 transition-colors hover:bg-primary/90 active:cursor-grabbing active:bg-primary/80 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 cursor-grab"
        >
          <Sparkles size={23} aria-hidden="true" />
        </button>
        <span id="assistant-launcher-help" className="sr-only">Hold and drag to move. On a keyboard, use arrow keys to move 20 pixels or Shift plus an arrow key to move 64 pixels. The button stays clear of the header, sidebar, and floor navigation.</span>
        <span className="sr-only" role="status" aria-live="polite">{moveAnnouncement}</span>
      </div>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="WIMS assistant"
        description="AI-generated guidance based on information you can access. Review source links before acting."
        ariaLabel="WIMS AI assistant"
        surface="floor"
        size="full"
        className="!inset-0 !left-0 !top-0 !h-dvh !max-h-dvh !w-full !max-w-none !translate-x-0 !translate-y-0 !rounded-none md:!inset-y-6 md:!left-auto md:!right-6 md:!top-6 md:!h-[calc(100dvh-3rem)] md:!max-h-[calc(100dvh-3rem)] md:!w-[min(32rem,calc(100vw-3rem))] md:!translate-x-0 md:!translate-y-0 md:!rounded-2xl"
      >
        <ModalBody className="flex flex-col gap-4 p-4 md:p-6">
          {!disclosureAcknowledged ? (
            <section aria-labelledby="assistant-disclosure-title" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-background p-4">
              <div>
                <h2 id="assistant-disclosure-title" className="font-heading text-headline-sm font-semibold text-heading">Before using the AI assistant</h2>
                <p className="mt-2 font-body text-body-md leading-6 text-text-secondary">Review how the assistant handles information before sending a message. You can continue using WIMS without it.</p>
              </div>
              {disclosureLoading ? <p role="status" className="font-body text-body-md text-text-secondary">Loading the current disclosure…</p> : null}
              {disclosureError ? <p role="alert" className="rounded-lg border border-status-held/40 bg-status-held/5 p-3 font-body text-body-md text-text-primary">{disclosureError}</p> : null}
              {disclosure ? (
                <div className="space-y-3">
                  <p className="font-body text-body-sm text-text-secondary">Version {disclosure.version} · effective {disclosure.effectiveAt.slice(0, 10)}</p>
                  {disclosure.contentSourceUrl ? (
                    <a href={disclosure.contentSourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-body text-body-md font-semibold text-primary underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary">
                      Read the organization’s AI disclosure
                    </a>
                  ) : null}
                  <details className="rounded-lg border border-border bg-surface p-3">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-label text-label font-semibold text-text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary">View this version</summary>
                    <div className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap font-body text-body-md leading-6 text-text-primary">{disclosure.contentMarkdown}</div>
                  </details>
                  <Button type="button" variant="primary" size="floor" surface="floor" disabled={!isOnline || acknowledgingDisclosure} onClick={() => void acknowledgeDisclosure()}>
                    {acknowledgingDisclosure ? "Recording your response…" : disclosure.requiredAction === "consented" ? "I consent and continue" : "I acknowledge and continue"}
                  </Button>
                </div>
              ) : null}
              {!isOnline ? <p role="status" className="font-body text-body-md text-text-secondary">Connect to the internet to review or acknowledge the disclosure. No AI request was sent.</p> : null}
              <Button type="button" variant="secondary" size="floor" surface="floor" onClick={() => setOpen(false)}>Continue without the assistant</Button>
            </section>
          ) : (
          <>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" aria-live="polite" aria-relevant="additions text">
            {turns.length === 0 && (
              <div className="rounded-xl border border-border bg-background p-4 text-body-md text-text-primary">
                <p className="flex items-center gap-2 font-semibold"><Bot size={20} aria-hidden="true" /> Ask about this page or your authorized WIMS data.</p>
                <p className="mt-2 text-text-secondary">The assistant can explain records and guide you to the right screen. It cannot approve or change records.</p>
              </div>
            )}
            {turns.map((turn, index) => (
              <article key={`${turn.role}-${index}`} className={`max-w-[92%] rounded-xl border border-border p-3 text-body-md ${turn.role === "user" ? "ml-auto bg-primary/5" : "mr-auto bg-surface"}`}>
                <p className="mb-1 font-label text-label font-bold text-text-secondary">{turn.role === "user" ? "You" : "WIMS assistant · AI generated"}</p>
                <p className="whitespace-pre-wrap text-text-primary">{turn.content}</p>
                {turn.sources && turn.sources.length > 0 && (
                  <div className="mt-3 border-t border-border pt-2">
                    <p className="font-label text-label font-bold text-text-secondary">Sources</p>
                    <ul className="mt-1 space-y-1">
                      {turn.sources.map((source) => (
                        <li key={`${source.href ?? source.title}-${source.title}`}>
                          {source.href ? (
                            <a className="font-body text-body-md text-primary underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary" href={source.href}>
                              {source.title}{source.asOf ? ` · as of ${formatDateTime(source.asOf)}` : ""}
                            </a>
                          ) : (
                            <span className="font-body text-body-md text-text-secondary">
                              {source.title}{source.asOf ? ` · as of ${formatDateTime(source.asOf)}` : ""}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ))}
            {busy && <p role="status" className="text-body-md text-text-secondary">Checking authorized sources…</p>}
            {error && <p role="alert" className="rounded-lg border border-status-held/40 bg-status-held/5 p-3 text-body-md text-text-primary">{error}</p>}
            {!isOnline && <p role="status" className="rounded-lg border border-border bg-background p-3 text-body-md text-text-secondary">The assistant needs an internet connection. No message was sent.</p>}
          </div>
          <form onSubmit={submit} className="flex flex-col gap-2 border-t border-border pt-3">
            <label htmlFor="assistant-question" className="font-label text-body-md font-semibold text-text-primary">Your question</label>
            <textarea
              id="assistant-question"
              value={question}
              maxLength={1600}
              onChange={(event) => setQuestion(event.target.value)}
              rows={3}
              className="min-h-24 w-full resize-y rounded-xl border border-border bg-surface p-3 font-body text-body-md text-text-primary placeholder:text-text-secondary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
              placeholder="Ask a question about this page…"
              disabled={!isOnline || busy}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="font-body text-body-sm text-text-secondary">{question.length}/1600</span>
              <Button type="submit" variant="primary" size="floor" surface="floor" disabled={!isOnline || busy || !question.trim()} leftIcon={<Send size={18} aria-hidden="true" />}>
                Send question
              </Button>
            </div>
          </form>
          </>
          )}
        </ModalBody>
      </Modal>
    </>
  );
}
