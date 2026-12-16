# Validation record

Tested on macOS with Python 3.9 and Node 24, using the real loopback web application in Chrome. Windows has a launch script and a CI matrix, but has not been run locally; remote CI has not yet run.

- 11 Python tests pass: affine inversion/refusals, all supported signedness/endian/width storage paths, floats, masks preserving neighbors, atomic rollback, quantization, strides, base offsets, linked axes/overlapping updates, unsupported addressing refusals and HTTP open/edit/save/reopen/undo/redo/token rejection/malformed XML.
- JavaScript checks pass: MD5 known-answer vector, synthetic word sum/inverse verification, original preservation, size refusal and protected-byte refusal. Frontend scripts pass Node syntax checks.
- Private v37 validation: all 870 data objects parsed; all 1,605 editable storage fields and 29,158 cells roundtripped without byte changes. Each field was edited, reopened, undone, redone and restored. Original source BIN hash was unchanged. Parsing took about 33 ms and the complete local storage validation about 2.35 seconds. Timing is hardware-dependent. See `private-validation.json`.
- Private compatible checksum profile: six calibration-boundary repairs passed all 72 measured checks, were idempotent and wrote only declared checksum destinations; 106 protected-byte changes were refused. Original was preserved. The unmodified reference BIN itself had checksum failures; repaired copies passed. No fresh native oracle invocation was performed; the prior independently validated algorithm was retained byte-identically. See `checksum-validation.json`.
- Chrome UI: synthetic XDF/BIN opened; categories expanded; surface and curve panels coexisted; numeric keyboard edit, undo/redo, curve dragging, Shift-drag surface point editing, and surface rotation were observed. Modified state and original comparison updated. The browser save dialog was completed to a local test folder. The downloaded 128-byte BIN was inspected: exactly the expected byte at offset 16 changed from 20 to 30 after the surface edit. HTTP save/reopen is also verified by automated tests. No private values appear in screenshots.

Unsupported fields are reported separately from successful parsing. These tests establish storage behavior and local workflow, not verified legacy firmware semantics, native TunerPro compatibility, tuning safety or flashing readiness.

## Version 0.2 appearance update

The existing 11 Python tests and checksum tests still pass. New JavaScript behavior tests cover the classic default, switching/persisting themes, unavailable browser storage, preserving panel selections, menu command dispatch, stack layout and closing panels. All three frontend scripts pass syntax checks.

Chrome on macOS was exercised through native controls: Classic Windows loaded by default; synthetic XDF/BIN opened; both surface and curve windows displayed; Modern Dark and Classic Windows were switched with the surface panel retained; maximize/restore state changed correctly; the Window menu opened and Tile was invoked. A screenshot of the actual classic interface is provided with the local delivery. No new native Windows execution was performed. Core parsing/editing/checksum behavior is unchanged.

## Version 0.3 file opening fix

Classic Windows is the primary development baseline. Both file selections are visible. Selecting the second file automatically opens the workspace in either selection order; an explicit reload button remains. Direct HTML-file opening explains how to start the local app. Errors appear in an alert banner. The launcher tries another port if an older process is listening.

13 Python tests pass, including version/assets and occupied-port launch behavior. File-workflow JavaScript tests cover both selection orders, duplicate queued events, explicit reload, unsaved cancellation, invalid-file error/retry and file-protocol instructions. Appearance and checksum tests still pass.

A fresh v37/1 MiB private BIN HTTP test opened 870 definitions in about 67 ms, edited a scalar, exported a separate buffer and reopened the edited value. Original hash was preserved. The all-fields private test passed 1,605 fields / 29,158 cells again. Chrome UI confirmed selected filenames, automatic loading after selecting the BIN, and an expanded parameter tree without pressing reload. The native UI test used synthetic fixtures; private validation used the identical backend with real local inputs. These files remain external to every delivery.

The exact cause of the user's earlier failure was not observed on their laptop. Requiring an extra load action, direct-file execution without a server, and an occupied port were identified workflow failure paths and addressed; this does not claim to have reproduced their particular machine state.

## Version 0.4 desktop feature batch

14 Python tests pass, including same-size comparison loading, per-field comparison values, byte differences, read-only hex lookup, comparison removal and close-workspace refusal. Invalid comparison length is rejected without changing the working BIN.

Six JavaScript suites pass: inherited checksum known answers/refusals; appearance behavior; automatic file loading; window geometry/drag/resize/minimize/maximize/restore/remember/tile/close; rectangular table selection/copy/paste and refusals; shipped HTML/script-order startup and menu command state. The main frontend and modules pass Node syntax checks. The private v37 storage test again passed 870 objects, 1,605 editable fields and 29,158 cells; originals were unchanged.

Chrome on macOS: opened synthetic files in an isolated test workspace; scalar and surface editors opened at different sizes; invoked title dragging; observed minimize/restore/maximize states, cascade and tile, active-window menu, graph switching, the read-only hex dialog and copy-selection dialog. Pasted scalar value 2 from original 1, observed one changed byte, and Undo returned exactly to 1 with zero changed bytes. The screenshot is synthetic UI test data. Private definitions/BINs are not packaged or embedded into screenshots. Windows native execution remains untested. Geometry edge/corner resizing and persistence are automated-module tested; no claim of exact native TunerPro behavior is made.

## Version 0.5 table workflow

15 Python tests pass, including preview byte preservation, rounded stored values, single-transaction apply/undo, single-use tokens, stale-preview refusal, overflow rejection and workspace replacement. Seven JavaScript suites cover prior behavior plus interpolation in both directions, bilinear corner preservation, frozen-snapshot smoothing and boundary preservation, arithmetic refusals, comparison copying, reversed navigation and empty clipboard-cell rejection.

Chrome on macOS opened the synthetic XDF/BIN through native file pickers. Selected an entire curve using its heading, opened Edit → Interpolate across columns, observed a six-byte preview with representation rounding, applied it, and observed six changed bytes. One Undo restored original values and zero changed bytes. The delivered preview screenshot uses invented data. Native Windows execution remains untested.

## Version 0.6 graph controls and comparison overlays

15 Python tests and eight JavaScript suites pass. Graph tests cover original/comparison visibility, converted/raw sources, constant ranges, singleton and column-vector projection, zoom-correct pointer deltas, actual canvas/control binding and source immutability. Working arrays are copied for drag previews. The original overlay now converts back to raw storage units when raw mode is selected; column-vector curves are drawn as connected lines.

Chrome on macOS opened the synthetic files, opened a surface graph, changed zoom from 100% to 120%, hid the original, and reset the camera to 100%. Loading the same synthetic BIN as comparison enabled the independent comparison overlay and orange legend; toggling it removed that legend without applying edits. Coincident data was used for this UI check; automated tests cover distinct original, working and comparison vectors. No private screenshots or inputs were distributed. Native Windows execution remains untested. Multiple comparison slots, physical-axis projection and portable layouts remain future work. Core storage/checksum algorithms did not change in this release; prior private all-fields and checksum evidence remains applicable and was not re-run for these graph-only changes.

## Version 0.7 portable workspace layouts

15 Python tests and nine JavaScript suites pass. Layout tests cover roundtrip/copy isolation, per-field graph settings, raw-mode exclusion, wrong-XDF refusal, unsupported versions, duplicate/unknown parameter IDs, invalid geometry and graph state, oversized input and removal of unknown payload properties. The shipped app startup test now runs the actual restore menu handler: an invalid definition is refused before replacing windows, valid presentation state is restored, the original buffer and modified-byte count remain unchanged, and only the read-only receipt endpoint is called. Existing geometry tests cover bounds clamping.

Chrome on macOS: loaded synthetic XDF/BIN, opened the scalar editor, downloaded a layout to the isolated test folder, selected that JSON through the restore dialog, confirmed arrangement replacement and observed the scalar editor restored at its original value. Attempts to type a test scalar through native numeric accessibility controls did not commit a valid edit, so UI preservation of an unsaved edit is not claimed; the automated handler test covers the read-only API boundary with a modified workspace. The final restore also refreshes the receipt status. No private input or calibration values are included in layout test data. Native Windows execution and cross-device UI tests remain unperformed. Core storage/checksum algorithms are unchanged; private all-field/checksum validation was not repeated for this presentation-only release.

## Version 0.8 comparison slots

16 Python tests and nine JavaScript suites pass. The new HTTP integration test loads four distinct synthetic comparison buffers, switches every slot and verifies converted values and diff baselines. It refuses invalid slot numbers/types and wrong-size replacement without changing loaded comparisons. It verifies inactive removal, active removal fallback, absent-slot refusal, original/working preservation, unchanged edit receipts and retained undo/redo. Opening a workspace clears slots. The existing comparison endpoints remain compatible: omitted load slot targets slot 1 and omitted removal targets the active slot.

Chrome on macOS: loaded synthetic XDF/BIN; opened Compare → Comparison slots; loaded the fixture into slot 2, then slot 1; activated slot 2 and removed it. The dialog visibly selected slot 1 and marked slot 2 empty. Both UI comparisons used the same synthetic file; distinct values, edit-history preservation and diff selection were verified in the HTTP tests. Native Windows execution remains untested. Only the active comparison supplies the graph overlay and copy-from-comparison values; simultaneous overlays are not implemented. Core storage/checksum algorithms are unchanged and the previous private all-fields/checksum validation was not repeated for this comparison-state change.

## Version 0.8.1 Windows binding fix

First public CI exposed Windows allowing a second listener on the same port under SO_REUSEADDR. The loopback server now uses exclusive socket binding where Windows provides SO_EXCLUSIVEADDRUSE. The existing occupied-port regression test covers launcher fallback; storage/checksum behavior is unchanged.

## Version 0.8.2 reproducible Windows checkouts

Git attributes pin text files to LF and binary fixtures to binary mode. This fixes the Windows checkout transformation that changed the synthetic XDF hash in public CI; the pinned allowlist hashes remain unchanged. Windows storage, server and all JavaScript tests passed before the source-inventory check found the line-ending issue. Manual Windows UI validation remains unperformed.

## Version 0.9 difference navigation

17 Python tests and nine JavaScript suites pass locally. New HTTP coverage pages all 4,096 synthetic differences without loss/duplication, verifies range endpoints and last/empty pages, rejects malformed ranges/page arguments and preserves working bytes/receipts. The shipped-menu DOM harness exercises Next-page state, filter resetting the offset, current-page CSV contents and direct address-based hex inspection with no edit endpoint calls. Existing comparison-slot tests verify the active baseline. Source-only/private-file checks pass.

An in-app browser test opened the synthetic XDF/BIN, applied a previewed curve edit from 1 to 2, observed one changed byte, opened the difference viewer at file offset 0x30 and used Inspect to open the read-only hex viewer at that address (working byte 08). Larger-page navigation and CSV content are covered by the automated shipped-handler tests. No manual native Windows UI test was performed. Each UI page is 100 differing bytes; API pages are bounded to 2,000. Filters use file offsets with an exclusive end. Every page rescans the requested range and counts all matches; no snapshot across concurrent workspace changes is promised. CSV exports only the displayed page. Hex inspection displays the working BIN and returns through reopening the difference list. Core storage/checksum algorithms are unchanged; private calibration evidence was not rerun or distributed.

## Version 0.10 simultaneous graph overlays

17 Python tests and nine JavaScript suites pass. Extended HTTP slot tests request all four distinct comparison fields, verify converted/raw vectors and slot ordering, preserve active-slot state, omit overlay payload on ordinary reads and clear all overlays on workspace replacement. Graph tests cover four distinct colors, labels, active-only fallback, all-slot/hidden-slot selection, raw/masked vector choice and visible-only range. Layout tests cover legacy-default normalization, new setting roundtrip and malformed/duplicate slot refusal. Working/edit/checksum paths are unchanged.

The in-app browser loaded synthetic files plus two distinct comparison BINs (first curve values 10 and 20 versus working 1). The curve graph initially showed active slot 2 only; All loaded comparisons enabled slot 1 and slot 2 labels/colors, and hiding slot 1 removed its legend while slot 2 remained. Comparison sources are never drag targets; only working points are editable. Native Windows UI testing remains unperformed. New all-slot presentation state is portable, but comparison files must be explicitly loaded again; no private corpus is bundled.

## Version 0.10.1 WinOLS-inspired appearance and experimental inspection

18 Python tests and nine JavaScript suites pass locally. Theme tests verify the new mode, persistence/fallback and editor selection preservation. HTTP tests verify candidate-symbol recognition from invented bytes, unknown/empty input handling, explicit not-imported/not-verified state and preservation of an edited workspace plus Undo. Existing editor/storage/checksum behavior is unchanged. Source checks now also refuse OLS/KP project files.

In-app browser: selected WinOLS-inspired mode and visually inspected the original gray/blue theme; opened the experimental inspector, selected an invented non-project OLS test file and observed one candidate plus the explicit warning that no map/ROM/address/scaling interpretation occurred. This establishes UI plumbing, not native OLS compatibility. No private project fixtures are distributed. Native Windows UI remains untested.

## Version 0.10.2 classic workspace

18 Python tests and 10 JavaScript suites pass locally. New storage tests cover row/column-major addressing, explicit stride gaps, byte footprints, shared axes, overlap lookup and address sorting. Browser validation uses only distributable synthetic XDF/BIN files: classic appearance, address list, map/hex windows, byte lookup at 0x12 and navigation to surface Z cell 1 with focus confirmed; BIN remained unmodified. Fixed appearance dispatch to bind theme buttons only, preventing body clicks from rebuilding editor windows. Synthetic preview retained outside the source repository. Native Windows UI remains untested; CI covers Windows/macOS/Linux code tests.

## Version 0.10.3 linked map views

18 Python tests and 10 JavaScript suites passed locally. The canvas tests cover point selection without edits, rotation, cancellation and a single Shift-drag commit. Storage tests cover second-byte lookup, stride gaps, overlapping words and page boundaries. Layout tests check linked-mode round trips, missing settings in older layouts, invalid fields and cursor exclusion.

In the browser, a synthetic 16-bit cell changed from 10 to 15 and its bytes from 28 00 to 32 00 in hex. The surface marker moved with it. Undo and Redo restored the corresponding cell and byte values. Clicking a surface point selected the cell, clicking the second byte selected the full word, and an axis byte selected the axis cell. A local read-only check in Chrome confirmed selection across hex pages on a 16×16 map. No private screenshot or calibration input is included. Native Windows UI remains untested.

Range tests cover reverse and column-major selection, partial words, gap exclusion, mixed-field refusal and multiple graph markers. In the browser, a 2×3 drag selected six cells and twelve bytes. Reverse hex drag selected four words. Shift-click and Command-click changed the group. Adding 3 to two sample cells, undoing and redoing preserved all four highlighted bytes and the two selected cells. The separate hex dump also selected unmapped bytes without an edit.

## Version 0.10.4 grouped 3D edits

The canvas tests exercise Shift-drag on a non-contiguous group, projection stability, exclusion of axis entries, the single-point path, raw integer and floating-point increments, cancellation, capture loss and disabled storage. A synthetic HTTP test checks refusal of a group with one invalid value, byte preservation, one-step Undo and Redo.

In the browser, the WinOLS Classic handle raised six sample values by 5. The table and hex dump retained the six cells and twelve selected bytes. One Undo restored the original data, Redo reapplied it and dragging back down restored the values. Plain rotation left them unchanged. A second drag lowered three cells selected via hex by 5. UI tests used synthetic files. Shift-drag itself was tested with simulated canvas pointer events. Native Windows UI testing remains outstanding.

## Version 0.10.5 local project workflow

Synthetic project tests cover registration, hash and filename checks, refresh, session token and origin rejection, dirty workspace preservation, and undo after a failed refresh. JavaScript tests exercise cancellation, manual file changes, prior pair reload, per-field review labels and protected checksum bits. A local macOS Chrome test exercised the menu and toolbar, opened a mapped curve, applied a temporary edit, cancelled replacement, undid, reloaded and checked the unchanged export hash. Private files remain external. No native Windows, TunerPro or ECU execution was performed.

## Version 0.10.5 surface box selection

Canvas tests cover reversed corners, scaling, zoom, rotation, overlapping points, off-canvas clipping, original and comparison exclusion, additive selections, Escape, pointer cancellation and a grouped Shift-drag. The box changes selection only.

In the browser, a reverse box selected five working points, five table cells and ten linked bytes. Dragging the group handle raised all five sample values by 5. One Undo restored them with the selection intact. An empty box preserved the group. After rotation at 120% zoom a new box selected six points and twelve bytes. The registered project was checked for selection only. Manual testing of native Windows UI remains outstanding.

## 0.10.6 · WinOLS Classic workspace

The graph test exercises the Classic renderer, high-density sizing, heat and mesh controls, scale and rotation, axis fallback, screen box picking, one group edit and the storage offset for a 2D row. The server test checks the new static assets.

The macOS in-app browser loaded a local synthetic 16 × 16 surface. A box picked 30 cells and the linked view highlighted 60 bytes. A single drag changed 36 bytes and Undo returned to zero changed bytes. A 2D drag on row 3, column 0 changed 280 to 290 while row 0, column 0 stayed 316. Undo returned to zero. Checked menu switching, address listing, linked selection, standalone hex and the return to the Windows appearance. These are UI checks on synthetic data. Manual native Windows UI testing remains outstanding.

## 0.10.7 · Context menus

Automated checks exercise workspace context event cancellation, Escape, text input exemption, bounds, irregular and rectangular groups, CSS pixel hit testing and 2D row offsets. The server test checks delivery of the context menu script.

In the macOS in-app browser, opened a synthetic 16 × 16 map through its menu, started a box selection, confirmed the toolbox received 30 points and selected one point outside the group. Tested Shift+F10, Escape, selecting a 16-cell row, standalone byte lookup and return to the matching table input. In a narrow viewport a 26-point irregular selection disabled rectangular operations, survived heat toggles and linked to 52 bytes. Checked the linked byte menu, column selection, title commands and native search field exemption. No manual native Windows UI test was performed.

## 0.10.8 Checksum Manager

The Python suite exercises exact manual matches, mismatches, authenticated origin and session checks, override refusals and preservation of a dirty workspace. The JavaScript suites exercise the inherited algorithm, guarded bit masks, unexpected baseline failures, invalid receipts, changed destinations, reverified copies, stale previews, inert drafts and reset. Synthetic UI handlers also exercised replacement-key acknowledgement, closing during download, an intercepted successful separate download and switching to an unmatched pair.

In the macOS in-app browser, synthetic files showed no active profile and allowed a draft review. A local registered pair showed 71 of 72 original checks passing, an existing RSA/MD5 failure, two whitelist matches and no new failures. The reviewed preview showed 72 of 72 with the download disabled until acknowledgement. Returning to the working file preserved its original result. No private BIN was downloaded.

A separate in-memory test introduced two new failures with one permitted edit. Preview verification passed all 72 checks, preserved that edit and left both input arrays unchanged. Checks rejected a stale hash, protected bit and edit to a checksum destination. This used the existing engine. No fresh independent native verification, manual Windows UI test or hardware test was performed.

## 0.10.9 Map-list review and offline startup

The Python suite covers UTF-8 BOMs, quoting, three delimiters, JSON types and duplicates, row and byte limits, base offsets, strides, axes, ambiguity, missing shape, disabled fields and out-of-range storage. Loopback tests check the loaded-workspace requirement, malformed requests and preservation of an existing edit and pending preview through review, apply and undo. A startup test makes reverse DNS fail if called. This follows an observed wait in Python's getfqdn before the local server began listening.

Headless Google Chrome 159 on macOS opened the synthetic demo pair in the running application. Classic Windows and WinOLS Classic menus opened the review. Checks covered both examples, searching, status filters, opening a surface, returning to the same list, 92 entries across three pages, inert HTML-like titles, rejection of hexadecimal input without stale results and clearing the list. No native WinOLS export, physical ECU or manual Windows UI was tested. Checksum and calibration storage engines are unchanged.
