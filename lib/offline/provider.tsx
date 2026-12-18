"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type SetStateAction,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  EMPTY_OFFLINE_STATUS,
  nextOfflineStatus,
  type OfflineOperationType,
  type OfflineStatus,
} from "./index";
import { queueInspectionPhotoEvidence, queueOfflineObservation } from "./capture";
import { clearExpiredOfflineData } from "./storage";
import { getOfflineQueueCounts, releaseSyncLock, replayStoredOfflineEntriesOnce, syncLockAvailable } from "./sync";
import { submitOfflineEntry } from "./client";
import type { StoredReplayResult } from "./sync";

type OfflineContextValue = OfflineStatus & {
  currentUserId: string | null;
  queueObservation: (actionType: OfflineOperationType, payload: Record<string, unknown>) => Promise<string>;
  queueInspectionPhoto: (inspectionCaseId: string, file: File) => Promise<string>;
  retrySync: () => Promise<StoredReplayResult[]>;
};

const OfflineContext = createContext<OfflineContextValue>({
  ...EMPTY_OFFLINE_STATUS,
  currentUserId: null,
  queueObservation: async () => { throw new Error("offline_user_unavailable"); },
  queueInspectionPhoto: async () => { throw new Error("offline_user_unavailable"); },
  retrySync: async () => [],
});

export function useOfflineStatus(): OfflineContextValue {
  return useContext(OfflineContext);
}

async function pingServer(): Promise<boolean> {
  try {
    const response = await fetch("/api/ping", { cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

export function OfflineRuntime({
  currentUserId,
  children,
}: {
  currentUserId: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const actorRef = useRef(currentUserId);
  actorRef.current = currentUserId;
  const [runtime, setRuntime] = useState({ actorId: currentUserId, status: EMPTY_OFFLINE_STATUS });
  const status = runtime.actorId === currentUserId ? runtime.status : EMPTY_OFFLINE_STATUS;
  const setStatus = useCallback((update: SetStateAction<OfflineStatus>) => {
    if (actorRef.current !== currentUserId) return;
    setRuntime((previous) => {
      if (actorRef.current !== currentUserId) return previous;
      const prior = previous.actorId === currentUserId ? previous.status : EMPTY_OFFLINE_STATUS;
      return { actorId: currentUserId, status: typeof update === "function" ? update(prior) : update };
    });
  }, [currentUserId]);

  const refreshCounts = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const counts = await getOfflineQueueCounts(currentUserId);
      setStatus((current) => ({ ...current, ...counts }));
    } catch {
      setStatus((current) => ({ ...current, sync: "attention" }));
    }
  }, [currentUserId, setStatus]);

  const probe = useCallback(async () => {
    const browserOnline = typeof navigator === "undefined" || navigator.onLine;
    if (!browserOnline) {
      setStatus((current) => nextOfflineStatus(current, "probe_offline"));
      await refreshCounts();
      return false;
    }
    setStatus((current) => nextOfflineStatus(current, "probe_start"));
    const reachable = await pingServer();
    setStatus((current) => nextOfflineStatus(current, reachable ? "probe_online" : "probe_offline"));
    return reachable;
  }, [refreshCounts, setStatus]);

  const retrySync = useCallback(async () => {
    if (!currentUserId) return [];
    const reachable = await probe();
    if (!reachable || actorRef.current !== currentUserId || !syncLockAvailable()) return [];
    setStatus((current) => nextOfflineStatus(current, "sync_start"));
    try {
      const results = await replayStoredOfflineEntriesOnce(currentUserId, submitOfflineEntry, () => actorRef.current === currentUserId);
      if (actorRef.current !== currentUserId) return [];
      const attention = results.some((result) => result.outcome === "rejected" || result.outcome === "conflict");
      setStatus((current) => ({
        ...nextOfflineStatus(current, attention ? "sync_attention" : "sync_success"),
        lastSyncedAt: Date.now(),
      }));
      await refreshCounts();
      if (results.some((result) => result.outcome === "applied" || result.outcome === "duplicate")) router.refresh();
      return results;
    } finally {
      releaseSyncLock();
    }
  }, [currentUserId, probe, refreshCounts, router, setStatus]);

  useEffect(() => {
    let active = true;
    void clearExpiredOfflineData().catch(() => {});
    void refreshCounts();
    void retrySync();

    const handleOnline = () => { if (active) void retrySync(); };
    const handleVisibility = () => {
      if (active && document.visibilityState === "visible") void retrySync();
    };
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void retrySync();
    }, 15_000);
    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, [refreshCounts, retrySync]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  const value = useMemo<OfflineContextValue>(() => ({
    ...status,
    currentUserId,
    queueObservation: async (actionType, payload) => {
      if (!currentUserId || actorRef.current !== currentUserId) throw new Error("offline_user_unavailable");
      const entry = await queueOfflineObservation({ capturedByUserId: currentUserId, actionType, payload });
      await refreshCounts();
      return entry.id;
    },
    queueInspectionPhoto: async (inspectionCaseId, file) => {
      if (!currentUserId || actorRef.current !== currentUserId) throw new Error("offline_user_unavailable");
      const entry = await queueInspectionPhotoEvidence({ capturedByUserId: currentUserId, inspectionCaseId, file });
      await refreshCounts();
      return entry.id;
    },
    retrySync,
  }), [currentUserId, refreshCounts, retrySync, status]);

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}
