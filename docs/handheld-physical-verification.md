# Handheld verification

## Automated coverage

Run `npm exec -- playwright test --config playwright.handheld.config.ts`.
The tests use Chromium's actual IndexedDB and offline mode with the application
capture, storage and replay modules. The sync endpoint is intercepted with
synthetic responses. They verify persistence across reload, retry with the same
operation identity, deletion after duplicate acknowledgement, actor isolation
and conflict quarantine. They do not establish real server acknowledgement,
device radio behavior or service-worker behavior after the app is closed.

The two Chromium tests passed, as did 55 focused scanner and offline unit tests.

## Physical pre-launch pass

Use a warehouse handheld and approved isolated staging environment with seeded
records and authorized test accounts. Record device model, OS/browser version,
scanner configuration, printer/label stock, network area and test date. Obtain
permission before making physical commitments or printing labels. Use test
records for every write. Record each result as pass, fail or not tested, with
the record reference and evidence location. Keep account credentials out of
the evidence.

| Check | Steps | Expected result |
|---|---|---|
| Input readiness | Open receiving, pick, dispatch and inspection scan screens on the handheld. Scan a known label with the configured scanner and Enter suffix. | The intended field receives the code once, the correct record is shown and the next action is clear. |
| Camera | Grant camera access, scan a clean QR and Data Matrix if supported, then deny permission and retry. Check torch where supported. | A valid decode pauses scanning. Denial provides recovery or manual entry. Torch availability reflects device support. |
| Label quality | Print the 2 × 2 inch pallet label on matching stock at actual size. Scan at normal working distances and in low light. Test damaged and duplicate labels. | Labels remain readable; duplicates or mismatches do not create a second movement. Check the scoped R11 Code 128 exception only with an authorized R11 test record. |
| Screen and input | Use portrait at 375–430px equivalent, enlarged text, landscape if supported and the on-screen keyboard. | Content and primary action remain reachable, labels are legible and focus remains visible. |
| Connectivity | With a test record open, disconnect warehouse Wi-Fi in a controlled area. Queue an eligible observation, reload where available, reconnect and inspect sync. | Queued work is clearly distinguished from confirmed work. Retry retains identity; conflicts remain for review. Protected physical commitments wait for server confirmation. |
| Backgrounding | Background and reopen the app during a queued observation. Repeat after closing the browser and reopening on the same device. | Pending work remains attributable to the originating user and resumes safely when the app can reach the server. Record any OS restrictions. |
| Session change | Switch between authorized test accounts on the same device with a pending observation. | One account cannot view or replay another account's queued work. |
| Physical completion | On isolated records, exercise receive/putaway, pick/dispatch, transfer and inspection through confirmation. Include wrong location, duplicate and rejected action cases. | No physical movement is shown as confirmed until the server acknowledges it. Review resulting records with the authorized supervisor. |

## Results

Physical device, printer, live dead-zone and OS background checks remain pending
until an operator records results. For each row above, record the result,
device, test record reference, evidence and reviewer. Escalate failures before
release. Browser simulation alone cannot sign off the physical pass.
