# Open Calibration Suite

An offline, local-first binary calibration editor with an original desktop-style workbench: searchable categories, multiple parameter panels, editable tables and axes, switches, curve dragging, rotatable 3D surfaces, original comparisons, bulk selection, undo/redo, edit receipts and separate BIN downloads.

**Local editor 0.10.9.** This is an independent implementation, unaffiliated with TunerPro. Definition storage support does not establish correct firmware semantics, safe settings, or flash readiness. No ECU flashing is implemented.

Classic Windows is the main interface we are continuing to develop. The application opens user-selected XDF and BIN files; no demo is loaded automatically. `examples/` contains optional invented fixtures for trying the controls.

## Run

Install Python 3.9 or newer, then double-click `Start-macOS.command` or `Start-Windows.cmd`. Alternatively, from this folder:

```sh
python3 -m ocs.server
```

On Windows use `py -3` instead of `python3`. The browser opens a loopback-only local app. If an older copy is running, the launcher chooses another available local port. No network connection, npm, paid API, or third-party Python package is required. Select `examples/demo.xdf` and `examples/demo.bin`; the workspace opens automatically once both are selected to try the synthetic sample. Choose your own XDF and BIN the same way; selected filenames are always visible above the workspace. Either selection order works. **Reload selected files** explicitly reopens the same pair. Files stay in memory on your computer; closing the server discards the session.

An optional native window is available with `pip install pywebview` followed by `python3 -m ocs.server --desktop`. This shell is untested in this release; browser mode is the tested delivery. Windows execution and native installer signing are not yet tested. No precompiled native executables are included.

Do not open `web/index.html` directly or use Dropbox's HTML preview as the editor. Run the launcher from the extracted folder on your laptop. A direct-file opening now shows instructions instead of leaving nonworking file controls. Dropbox mobile can display screenshots and files; the Python-backed editor runs on the laptop.

## Open latest project

Choose **File → Open latest project** or the matching toolbar button. Each click reads the latest validated release from the registered local project. The filenames and revision appear above the editor. The original BIN stays unchanged. **Save edited BIN** creates a separate download. Loading a project asks before discarding unsaved edits. Failed verification leaves the current workspace open.

**Reload selected files** reopens the pair already selected. **Open latest project** checks for a new published revision. Neither action scans Downloads or chooses a BIN by date. Opening a pair clears the prior profile. The manager checks a manually selected pair against the current registration and attaches the profile only on an exact match. The other selected file remains available.

The initial supported publisher is the SW0003 definition project. Its exact original, reviewed fields and checksum settings are local. The Suite displays per-field warnings and the original checksum result. Its separate repair command enforces the registered engine, checksum profile and protected bits. See [local registration](docs/project.md). Generic XDF and BIN selection works without registration.

## Appearance

Choose **Appearance → Classic Windows** in the top right, or **View → Classic Windows** in the menu. This is the default for a new browser profile. It uses light gray beveled controls, blue title bars, a compact parameter tree with type icons, dense numeric grids, and white graphs with blue lines/red points. **Modern Dark** remains available. **WinOLS-inspired** adds an original gray/blue engineering-workbench palette, dense grids and restrained controls. It changes presentation only and is not a copy of proprietary WinOLS resources or a claim of format compatibility. The choice is remembered locally when browser storage is available; switching modes preserves edits and history.

File/Edit/Tools menus use the same operations as the toolbar. Each parameter opens as an independent workspace window, sized for its stored rows and columns. Drag its title bar; resize any edge or corner; use minimize/maximize/restore and close. Window provides tile, cascade, next, restore-all and an open-window list. Positions and sizes are remembered per definition and parameter, when browser storage is available. Use **Window → Save workspace layout** to download a portable JSON arrangement, then **Restore workspace layout** to choose that file or paste its JSON on another laptop. Load the exact XDF and your BIN first. Layouts restore up to 128 editor windows, geometry, active window, minimized/maximized mode, table/graph view, camera and overlay settings (including all-slot display and hidden slots); geometry is clamped for the new screen. They contain definition hashes and parameter IDs, not names, paths or calibration bytes. Restoring preserves working BIN edits and undo history. Raw editing mode, cell selections, comparison BINs and theme/preferences are not exported. This is an original theme inspired by familiar Windows calibration tools, not a pixel-identical TunerPro copy or a native Windows executable.

## Workflow

- Search parameter names, descriptions or FR modules. Expand a category and open parameters side by side.
- Edit a numeric cell and leave the cell to commit. Green cells differ from the original. Original values appear below each cell. Storage rounding is visible in the committed value; this is not a safe tuning range.
- Click a cell to select it, Shift-click to select a rectangle, or Ctrl/Cmd-click to extend the selection. Set, add or scale selected values as one atomic transaction. Each graph/table/axis uses the same underlying byte buffer, so overlapping views update together.
- Graph controls toggle original and external comparison overlays independently. Blue is working and gray dashed is original. The active comparison uses its slot color. Enable **All loaded comparisons** to draw every loaded slot, then use **Overlay slot 1–4** to hide individual curves/surfaces. Orange, purple, green and pink dashed traces identify slots 1–4; the legend includes filenames. This only changes graph visibility: tables, differences and copy-from-comparison still use the active slot. Surfaces also have bounded zoom and Reset 3D view; these controls preserve bytes and undo history. Graphs use grid positions rather than physical axis spacing.
- Drag a curve point vertically. Drag a surface to rotate it. **Shift-drag a selected point** vertically to move the selection together. Table editing remains available for precise values.
- Use Undo/Redo for whole transactions. Save downloads `NAME-edited.bin`; the chosen original is never written. Download the edit receipt separately for byte addresses, requested values, stored values and hashes.
- Descriptions preserve confidence statements and FR module text. The application does not automatically mark a legacy parameter as verified.

## Desktop menus and editor tools

- **File:** open/reload XDF/BIN, separate save, receipt and close workspace.
- **Edit:** undo/redo; whole-field, row and column selection; copy/paste grid; original revert; table toolbox for set/add/multiply/divide/percentage changes, X/Y/bilinear interpolation, interior smoothing and copying comparison values. Toolbox and paste operations preview requested and rounded stored values without changing bytes, then apply as one undoable transaction. Stale previews are refused. Interpolation uses grid positions rather than physical axis spacing; smoothing preserves selection edges.
- **Grid controls:** click row/column headings to select; use arrows, Enter, Home/End to navigate and Shift to extend a rectangle. F2 selects the number for typing. Right-click opens cell actions. Ctrl/Cmd+C and V use the normal clipboard while a grid cell has focus; dialog-based copy/paste remains available.
- **XDF:** choose definition, inspect definition information and unsupported constructs, export an item-summary CSV. Definition authoring/writeback remains future work.
- **View:** themes, parameter search, table/graph switch, original values, cell colors, reverse display rows or columns. Reversing display never changes stored addressing.
- **Compare:** four external BIN slots of the same size, with one active slot used for per-cell comparison and working-minus-comparison differences, and a paged byte-difference list (100 rows per page), address-range filters, per-page CSV export and direct hex inspection. Without an external BIN, the list compares against the opened original. Use **Compare → Comparison slots** to load, replace, activate or remove a slot. The quick-open command replaces slot 1. Loading activates the selected slot; removing it selects the lowest remaining slot. Slot names and the active number appear in editors. Comparisons stay in memory and reset when a workspace opens/closes. They cannot write working bytes; explicit copy-from-comparison still requires the table toolbox preview. Graph overlays can display the active slot or all loaded slots; comparison bytes remain read-only.
- **Tools:** Checksum Manager, profile import and a read-only, addressable hex view.
- **Window:** tile/cascade/next, restore all, close all, activate or restore a named open window.
- **Help:** quick guide and explicit implemented/not-implemented status.

Shortcuts: Ctrl/Cmd+S saves a separate BIN, Ctrl/Cmd+F focuses search, F11 toggles the active table/graph, Ctrl+F6 advances the active editor. Undo/redo shortcuts work outside text-entry controls; text fields retain native text undo. Open menus support Up/Down/Home/End and Escape. Commands requiring a workspace or selection are disabled until available. Browser-reserved shortcuts may be intercepted by the browser before reaching the app.

There is no hardware communication in this release. See the [feature coverage and next priorities](docs/feature-coverage.md).

## Checksum Manager

Choose **Open latest project** or select the registered original BIN and XDF manually. Click **Checksum Manager** on the toolbar or the **Checksums** indicator in the status bar. It is also under **Tools** or **Miscellaneous** in WinOLS Classic.

1. **Profiles** shows the source, fingerprints and active profile. Automatic recognition requires both hashes to match the current registered release. The optional legacy import accepts only the pinned v37 profile and its exact original BIN. Other files remain editable without checksum support.
2. **Results** compares the original and working BIN. Edits, undo and redo refresh the working result. Filter by **Failures** or **New failures** and use **Verify again** to recheck the current bytes. Boot descriptor matches are listed separately because they do not measure boot ROM. **Export report** saves local JSON.
3. **Review repair copy** prepares a separate file in memory, verifies the result and lists each proposed byte change. Review the key warning if shown. Download the receipt and BIN separately. The original, working data and undo history stay unchanged. **Save edited BIN** always exports the raw edits without checksum repair.
4. **Profile draft** lets you save or reload identification and review notes for the open pair. Drafts cannot enable verification or repair. Keep reports, receipts and drafts private.

Support is limited to the validated Bosch ME7.5 software build. The reference original already fails its RSA/MD5 signature check. A repaired copy can use a **non-factory replacement key**. A passing result does not restore factory authenticity or establish ECU acceptance. There is no flashing or execution of XDF plugins. See [registration and profile development](docs/project.md) and [engine provenance](docs/architecture.md).

## Tests

```sh
python3 -m unittest discover -s tests -v
node tests/workspace-layout.cjs
node tests/graph.cjs
node tests/checksum.cjs
node tests/appearance.cjs
node tests/file-workflow.cjs
node tests/windows.cjs
node tests/table-tools.cjs
node tests/table-toolbox.cjs
node tests/startup.cjs
node --check web/app.js
node --check web/graph.js
```

Node is needed only for the JavaScript tests. No packages are installed. Synthetic fixtures are invented; no ECU firmware is distributed. Local optional validation accepts private input paths explicitly:

```sh
PYTHONPATH=. python3 tools/validate_private.py YOUR.xdf YOUR.bin
node tools/validate_checksum.cjs YOUR-profile.json YOUR-original.bin
python3 tools/audit_xdf.py YOUR.xdf
```

On Windows set `PYTHONPATH=.` before the first command. Reports in `docs/` contain aggregate results, not firmware bytes or private paths. See [validation](docs/validation.md), [supported XDF subset](docs/xdf-support.md), and [XDF failure investigation](docs/tunerpro-investigation.md).

## Build and contribute

The runnable source archive is the portable build. Run `python3 tools/package.py` to produce it in `dist/`; `.git` and private inputs are excluded. See [architecture and licensing](docs/architecture.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## WinOLS project inspection

**Project → Inspect OLS file** in WinOLS Classic, or **Tools → Inspect WinOLS project** in other themes, accepts a local `.ols` file (up to 32 MiB), calculates its hash and reports bounded candidate symbol strings from a length-prefixed-string heuristic. It can run without loading a calibration workspace. Container offsets are not BIN/map addresses. This is read-only exploratory inspection, **not editable OLS import**: ROM images, versions, dimensions, axes and scaling are not decoded, and unknown/compressed formats may yield no candidates. The current XDF/BIN, history and original are preserved. No OLS/KP projects are included in source distributions.

## Review a CSV or JSON map list

Open an XDF and BIN. Choose **Tools → Review CSV / JSON map list** or **Project → Review CSV / JSON map list** in WinOLS Classic. Try [CSV](examples/map-list.csv) or [JSON](examples/map-list.json) with the demo pair. Search by either name or a hexadecimal offset, filter unresolved entries and open a linked XDF editor. Reopen the command to return to your place. Clear list, replace the workspace or reload to discard it. The preview never writes calibration data.

[EVC's WinOLS manual](https://www.evc.de/ftp/Winols/WinOLS%20HelpEn.pdf#page=104) describes customizable exports and decimal CSV addresses relative to project start. **Verify that project start equals BIN byte zero.** The Suite cannot detect a different origin. This version accepts a limited interchange schema. Normalize other exports locally before review.

- UTF-8 CSV with comma, semicolon or tab separators, or a JSON array of flat objects with the same keys. JSON values must be strings or integers. Limit 2 MiB, 128 columns, 10,000 entries.
- Use exact column names `Name` and either `Address` or `Fieldvalues.StartAddr`. File offsets use unsigned decimal bytes. Include both `Columns` and `Rows` for navigation. Without dimensions, entries remain inspection-only. Other columns are reported and ignored, including `Size`, scaling, axes and storage type.
- Review links require a unique supported XDF payload at that offset with matching shape and storage inside the BIN. Axis addresses, ambiguous locations and transposed dimensions cannot create links. Matching locations do not prove equivalent map meaning. Only the active XDF governs edits and units.
- Malformed lists are rejected as a whole. No native OLS or KP decoding, project conversion, map creation or XDF writeback is provided. Native WinOLS export variants remain unverified.

## Classic WinOLS workspace

Choose **Appearance → WinOLS Classic** for a solid blue workspace. The map list groups entries by first category, with dimensions shown alongside. Search titles, descriptions, categories or hexadecimal file addresses. Use **List by file address** for the flat index. Search → Find next / previous steps through the filtered maps.

Two-dimensional tables open maximized in **3D**. A filled surface blends from blue at the low end of the visible value scale to red at the high end. Enabled overlays share that scale. The color conveys height only. Grid positions are equally spaced. Labels use matching readable numeric X and Y fields, falling back to indices. Narrow panes simplify the labels. Drag to rotate, use **Heat map** to switch to wireframe, or toggle **Mesh** to hide the grid on the surface. Use **Box select**, then Shift-drag a selected point to edit a group. **Properties, axes and raw storage** expands beneath the plot.

The bottom tabs switch between **Text** (table), **2D** (curve or selected table row), **3D**, **Linked** and **Hexdump**. Row numbers are zero-based storage indices. Row slices and heat/mesh switches are temporary display choices. The Selection menu can invert the current field selection, select changed values or clear it. The menu order follows the classic desktop layout, with supported actions grouped using the [WinOLS manual](https://www.evc.de/ftp/Winols/WinOLS%20HelpEn.pdf#page=197) as a reference. The Hardware menu explains offline limits. The Suite is independent of EVC.

Click **Hexdump**, or use **View → Hexdump** in WinOLS Classic, for an independently movable/resizable read-only window with 16-byte rows and byte-value overview bars. Map payload and axis storage are highlighted; modified bytes use yellow. Click a byte to list overlapping defined fields, then click a match to select its table cell. Address lookup respects row/column-major storage and strides. Unknown bytes are not automatically identified as maps.

The hex window works with every appearance. It is a transient utility and is excluded from exported map layouts. Raw hex editing, automatic map discovery, full OLS project import and WinOLS hardware integration are not implemented. All styling and code are original.

## Right-click menus

Right-click a map name, table value, graph, hex byte, window title or empty workspace. On a Mac trackpad use a two-finger click. **Shift+F10** or the Menu key opens the menu for a focused control. Use the arrow keys, Home, End and Enter to choose a command. Escape restores focus. Ordinary search fields, text inputs and dialogs keep the browser menu.

- Right-clicking a selected table cell or plotted working point keeps the group. A different point selects that cell. Right-clicking away from points offers graph controls and commands for the current graph selection.
- On a graph, switch overlays or views. On surfaces you can start a box selection, zoom or reset the camera. WinOLS Classic adds Heat map and Mesh switches.
- Table commands include copying, pasting, interpolation, smoothing, reverting and selecting the clicked row, column or field. Commands that require a rectangular selection are disabled for irregular groups.
- The read-only hex menu copies a byte or address, and lists up to 40 matching stored cells. Linked hex searches the current map. The separate hex window searches the whole definition. Choose a match to focus its table cell.
- Right-click a map for its properties, file address or available views. A window title offers window management. Right-click empty space for file, search and layout commands.

## Linked table, graph and hex dump

Open a map or curve and choose **Link views**. The editor expands to show a table on the left, the graph above the hex dump on the right, and the selected value and file address across the top. Narrow windows stack the panes. **Unlink views** returns to the individual editor. Save a workspace layout to remember the linked mode.

- Click a cell or use the arrow keys. Yellow highlights follow the current cell, working point and full byte range. The readout uses zero-based storage row and column numbers, including when display order is reversed. A bulk selection can contain multiple cells, with one current position.
- Drag across table cells for a rectangle or across hex bytes for a range in file order. Shift-click extends from the anchor. Command-click (Mac) or Ctrl-click (Windows/Linux) toggles individual cells. Select within one field at a time. Cyan marks the group and yellow marks the current cell. Use **Set selected**, **Add to selected** or **Scale selected** for a single undoable group edit.
- In linked hex, both ends must be in the same field. Partially selected words expand to whole cells, padding is skipped and overlapping ranges are refused. The standalone dump also allows read-only byte selection outside a map.
- In the 3D view, choose **Box select** and drag a rectangle in either direction. You can also hold **Option** on Mac or **Alt** on Windows while dragging. Hold **Command** or **Ctrl** as you start a box to add it to the selection. **Esc** cancels. An empty box leaves the prior selection intact. The next ordinary drag rotates again.
- The preview counts working points whose centers fall inside the box at the current rotation and zoom. Overlapping points count separately. Rotate for a clearer angle or refine the group in the table. Comparison traces and axes are excluded. The linked dump shows selected bytes on its current 256-byte page.
- To move a group in 3D, select two or more map values with the box, table or linked hex dump. **Shift-drag a highlighted point** or drag the cyan **↕ Drag N cells** handle up or down. The preview shows the shared change in displayed units or raw counts. Integer storage snaps the change to whole storage steps. Release for one undoable edit or press **Esc** before releasing to cancel. A rejected value cancels the group.
- Click a working point to select it. Drag to rotate a surface, Shift-drag an unselected point to edit only that point, or drag a curve point directly. A matching X or Y axis selection marks the corresponding column or row on a surface.
- Click either byte of a 16-bit value to select that cell. The linked dump follows the current map in 256-byte windows. If multiple cells within that map share the byte, choose the intended match. Use the standalone hex viewer to explore other addresses.
- Type a value and leave the cell, or release a dragged point. The views refresh from the stored result after rounding. Undo and Redo use the same edit history. The hex dump is read-only.

One linked editor uses one XDF map. Separately opened definitions keep independent selections even if they share storage. Saved layouts omit the cursor, byte data and raw mode.
