# Architecture and provenance

Python owns XDF parsing, binary storage, transactional edits, original bytes, history, diff and export. The standard-library HTTP server binds only 127.0.0.1, checks Host/Origin and a random per-process token, disallows XML entities, caps file/request sizes and serializes edits. It has one in-memory workspace; use one browser tab per server. No filesystem-path upload API or external dependencies are present.

`ocs/core.py` contains the parser and editor; `ocs/server.py` handles local transport. `web/app.js` handles the parameter tree and panel lifecycle. `web/appearance.js` owns the two themes, preference persistence and menu/window commands. It never writes editor bytes. `web/graph.js` handles projection, selection and dragging. `web/checksum.js` is a separate compatible-profile plugin. The UI uses DOM text nodes for untrusted descriptions and never evaluates XDF formula code.

Python was chosen for inspectable, portable binary operations and zero required dependencies. Plain JavaScript avoids a build-tool dependency for this initial offline release; TypeScript migration, virtualized grids, installer packaging and automatic recovery are follow-up work. Loading only opened fields keeps the 870-definition fixture responsive. JSON/base64 makes very large BINs less efficient than a future streaming transport.

The parser/editor/UI/graphs are original MIT-licensed code written for this project after reviewing the predecessor ME7.5 workbench design and storage rules. No proprietary application code, executable or assets were copied. No private XDF, BIN, FR document, tuning release, profile corpus or output package is included.

The sole reused code is `web/checksum.js`, byte-for-byte from the predecessor v11 viewer used by v37. Algorithm provenance: nyetlabs/ME7Sum commit `7095f930cd56838954d14335dd8e81c8f35d86e3`. The locally available upstream `me7sum.c` permission notice was reviewed: MIT-style permissive grant. Its attribution and license are retained in `THIRD-PARTY.txt`. The prior independent native checker was a test oracle; no upstream native code or GMP dependency is linked or distributed. The public replacement RSA key belongs to the external exact-profile file, not a factory private key; the external profile is not bundled.

The checksum wrapper pins SHA-256 `35e8457c60bc0fa19f170f80bad326f80d96a787a8ec0382dd9939aa9934189b` for the local v37 profile. Profile expansion needs separate validation and an explicit code change. Guard behavior and checksum algorithm are unchanged. The current tests retest the inherited engine and boundary refusals; they do not claim a fresh independent native oracle run.

Python and the browser remain user-provided runtimes under their own licenses. The optional pywebview shell is not vendored; any future installer must inventory and include its runtime notices before distribution.
