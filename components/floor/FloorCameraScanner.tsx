"use client";

// Generic floor-surface camera scanner toggle.
// Traceability: specs/18-barcode-integration design.md §1 (Mobile Camera Scanner)
// ui-ux-design-plan.md §3 (floor surface rules — mobile-first, no glassmorphism)
// Used by any floor scan page that needs camera input (receiving, pick).

import { useState } from "react";
import { MobileQRScanner } from "@/components/barcode/MobileQRScanner";
import { FloorActionButton } from "./FloorActionButton";
import { FloorStatusLabel } from "./FloorStatusLabel";

interface FloorCameraScannerProps {
  onScanSubmitted: (barcode: string) => void;
}

export function FloorCameraScanner({ onScanSubmitted }: FloorCameraScannerProps) {
  const [isOpen, setIsOpen] = useState(false);

  const handleScan = (decodedText: string) => {
    // 800Hz beep for 100ms per specs/18 §1.2
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = 800;
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
      }
    } catch {
      // Audio restricted or unsupported — ignore
    }
    onScanSubmitted(decodedText);
  };

  return (
    <div className="mb-4">
      {!isOpen ? (
        <FloorActionButton
          variant="secondary"
          label="Open Camera Barcode / QR Scanner"
          onPress={() => setIsOpen(true)}
          testId="floor-camera-open"
        />
      ) : (
        <div className="rounded-2xl border-2 border-border bg-surface p-4">
          <div className="mb-3 flex flex-col gap-3 border-b-2 border-border pb-3">
            <FloorStatusLabel tone="success" label="Live camera scanner active" testId="floor-camera-status" />
            <FloorActionButton
              variant="secondary"
              label="Close Camera"
              onPress={() => setIsOpen(false)}
              testId="floor-camera-close"
            />
          </div>
          <MobileQRScanner onScan={handleScan} />
        </div>
      )}
    </div>
  );
}
