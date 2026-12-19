"use client";

import { useOfflineStatus } from "@/lib/offline/provider";
import { useFormStatus } from "react-dom";
import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";

export function OnlineOnlySubmitButton({
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  const { connectivity } = useOfflineStatus();
  const { pending } = useFormStatus();
  const offlineMessageId = useId();
  const offline = connectivity === "offline";
  const disabled = offline || pending || props.disabled;
  const describedBy = offline
    ? [props["aria-describedby"], offlineMessageId].filter(Boolean).join(" ")
    : props["aria-describedby"];

  return (
    <>
      <button
        {...props}
        type={props.type ?? "submit"}
        disabled={disabled}
        aria-busy={pending || undefined}
        aria-describedby={describedBy}
        title={
          offline
            ? "Reconnect to complete this authoritative warehouse action."
            : pending
              ? "Saving the receipt..."
              : props.title
        }
      >
        {pending ? "Saving..." : children}
      </button>
      {offline && (
        <p
          id={offlineMessageId}
          role="status"
          className="mt-2 font-body text-body-md text-status-held"
        >
          Reconnect to complete this authoritative warehouse action.
        </p>
      )}
    </>
  );
}
