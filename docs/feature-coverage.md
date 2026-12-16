# Desktop feature coverage: 0.10.6

The aim is a familiar Windows calibration workflow implemented with original code and assets. This is a measured first feature batch, not a claim of complete TunerPro parity or identical behavior. TunerPro's current site and older WebHelp describe different generations; the old help is useful for conventions, but not authoritative for every current menu or default.

References reviewed: [official feature overview](https://tunerpro.net/), [interface guide](https://tunerpro.net/WebHelp/source/tunerprointerface.htm), [table editing](https://tunerpro.net/WebHelp/source/tables.htm), [preferences](https://tunerpro.net/WebHelp/source/preferences.htm), [comparison guide](https://tunerpro.net/WebHelp/source/comparingbins.htm), and [shortcuts](https://tunerpro.net/WebHelp/source/shortcuts.htm). Some old help pages were available through indexed text rather than direct retrieval. No proprietary executable, help assets, icon resources or source code were copied.

| Area | Implemented here | Remaining |
|---|---|---|
| Editor windows | Shape-based opening size; separate geometry per parameter; title dragging; eight resize handles; active/inactive title; minimize/maximize/restore; double-click title; close | Native docking, detach-to-monitor, native OS window snapping |
| Layout | Tile, cascade, activate next, restore/close all, named open-window list; local geometry memory; portable JSON export/import of windows, linked mode, geometry and graph views | Recent-file history and multiple project registrations |
| Menus | Registered local project refresh, File, Edit, XDF, View, Compare, Tools, Window, Help; keyboard focus; context-dependent command states | User-customizable shortcuts and toolbars; custom context-menu configuration |
| Grids | Click/extended/rectangular/row/column selection; keyboard navigation; right-click actions; direct clipboard; previewed arithmetic, interpolation and smoothing; original revert; original values; cell colors; reversed display | Physical-axis-spaced interpolation; decimal/hex editing display options |
| Graphs | Shared editor data; table/graph switch; curve drag; surface rotation, 3D box selection with a live count and additive boxes, single-point and group Shift-drag with a separate drag handle, live change display and Escape cancellation; linked table, working points and read-only hex selection with drag ranges, Shift-click and Ctrl/Command toggles, independent original/comparison overlays, simultaneous colored/labeled slots with individual visibility; surface zoom/reset | Physical-axis projection, alternate cameras and coloring controls |
| Comparison | Four same-size BIN slots; activate/load/replace/remove; per-cell compare and delta; active/all-slot graph overlays and paged address-filtered byte differences, CSV page export and hex inspection | Binary stacking and parameter-aware diff navigation |
| Definition tools | Read-only experimental OLS candidate inspection; generic supported XDF parsing; preserved descriptions/qualifications; information dialog; item-summary CSV | XDF authoring, categories/axes/math editing and lossless writeback with unknown-construct preservation |
| Binary tools | Separate export; hash/byte receipts; read-only hex view | Writable guarded hex editor; pattern/item/table discovery; patch authoring |
| WinOLS Classic | Blue desktop, nine menus, category and address lists, Text / 2D row / filled 3D / linked views, heat and mesh switches, changed and inverse selections | Hardware is informational only. No editable OLS import. Row and mesh preferences are session-only. |
| Preferences | Classic Windows / Modern Dark / WinOLS-inspired / WinOLS Classic themes, original values, cell colors, reverse display order, geometry persistence | Dedicated full preferences dialog and portable preferences export |
| Acquisition and hardware | No implementation in this batch | ADX logging, dashboards, histograms, emulation and programming are separate projects; flashing remains outside scope |

Next priorities: parameter-aware diff navigation and persistent display preferences; then XDF authoring around a lossless document model. Native Windows packaging/testing and docking need their own acceptance work. Hardware operations must not be implied by a familiar menu layout.

Classic WinOLS adds address/name/dimensions navigation and a managed read-only hex window with byte bars, map/axis storage highlighting and byte-to-defined-cell navigation. This does not provide automatic map recognition or full OLS import.
