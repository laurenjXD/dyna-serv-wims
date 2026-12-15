import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ScanFlowShell, type ScanFlowLastResult } from "@/components/floor/ScanFlowShell";
import { ScanDiscrepancyModal } from "@/components/floor/ScanDiscrepancyModal";
import { Modal } from "@/components/ui/Modal";
import { FloorActionButton } from "@/components/floor/FloorActionButton";
import { MobileDataCard } from "@/components/ui/MobileDataCard";
import { LocationCombobox } from "@/app/(authenticated)/receiving/[wrrId]/receive/_components/LocationCombobox";
import "@/app/globals.css";

const flows = ["Receiving", "Picking", "Dispatch", "Inspection", "Inventory"] as const;
type Flow = typeof flows[number];

// This fixture exercises production UI components with synthetic data only.
// Its simulated acknowledgements never call application actions or a database.
function MobileAuditFixture() {
  const [flow, setFlow] = useState<Flow>("Receiving");
  const [active, setActive] = useState(false);
  const [result, setResult] = useState<ScanFlowLastResult>();
  const [count, setCount] = useState(0);
  const [mismatch, setMismatch] = useState(false);
  const [review, setReview] = useState(false);
  const [location, setLocation] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [dark, setDark] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);

  function start(next: Flow) {
    setFlow(next); setResult(undefined); setCount(0); setLocation(""); setActive(true);
  }
  function scan(code: string) {
    setResult({ kind: "pending", message: "Checking scan" });
    window.setTimeout(() => {
      if (!navigator.onLine) {
        setResult({ kind: "queued", message: "Scan saved locally. Reconnect to sync." });
      } else if (code !== "PALLET-001") {
        setResult({ kind: "error", what: "Wrong pallet scanned", why: "This pallet does not match the current item.", next: "Scan PALLET-001." });
        setMismatch(true);
      } else {
        setCount(1);
        setResult({ kind: "confirmed", message: "Pallet PALLET-001 confirmed.", serverConfirmed: true });
      }
    }, 120);
  }
  return <main data-surface="floor" className="min-h-dvh bg-background text-text-primary">
    {!online && <p role="status" className="bg-surface p-3 text-body-md">Offline. Scans can be queued. Confirmation requires a connection.</p>}
    {!active ? <div className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-section-title font-bold">Warehouse work</h1>
      <p className="text-body-md">Synthetic mobile verification data</p>
      <nav aria-label="Workflows" className="grid gap-2">{flows.map(item =>
        <FloorActionButton key={item} label={item} variant="secondary" onPress={() => start(item)} />)}</nav>
      <FloorActionButton label={dark ? "Light theme" : "Dark theme"} variant="secondary" onPress={() => setDark(!dark)} />
      <FloorActionButton label={busy ? "Loading sample" : "Load sample"} busy={busy} onPress={() => setBusy(true)} />
    </div> : flow === "Inventory" ? <div className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-section-title font-bold">Inventory</h1>
      <MobileDataCard title="ITEM-001" subtitle="Sample warehouse item" badge={<span>Available</span>}
        fields={[{ label: "Lot", value: "LOT-001" }, { label: "Location", value: "A-01" }]}
        actions={<FloorActionButton label="Review item" onPress={() => setReview(true)} />} />
      <FloorActionButton label="Back to work" variant="secondary" onPress={() => setActive(false)} />
    </div> : <ScanFlowShell title={flow} step="Step 1 of 2" flowHeader={{ label: "Exit", onExit: () => setActive(false) }}
      scanInput={{ label: "Scan or type a code", placeholder: "Scan or type a code", onScan: scan, lastResult: result }}
      currentItem={{ title: "ITEM-001", subtitle: "Sample warehouse item", details: [{ label: "Lot", value: "LOT-001" }] }}
      counter={{ expected: 1, scanned: count, unit: "pallet" }}
      primaryAction={{ label: "Review confirmation", disabled: count !== 1 || !online, onPress: () => setReview(true) }}>
      <label htmlFor="location" className="text-body-md font-bold">Location</label>
      <LocationCombobox id="location" ariaLabel="Location" value={location} onChange={setLocation}
        options={[{ id: "A-01", label: "A-01", capacity: { occupied: 0, maximum: 10, remaining: 10 } }, { id: "A-02", label: "A-02", disabled: true }]} />
    </ScanFlowShell>}
    <ScanDiscrepancyModal isOpen={mismatch} onClose={() => setMismatch(false)} contextType="receiving" reason="wrong_item" scannedBarcode="WRONG" />
    <Modal isOpen={review} onClose={() => setReview(false)} title="Review confirmation" description="Review the item and location before continuing." surface="floor">
      <div className="p-4"><FloorActionButton label="Close review" onPress={() => setReview(false)} /></div>
    </Modal>
  </main>;
}

createRoot(document.getElementById("root")!).render(<MobileAuditFixture />);
