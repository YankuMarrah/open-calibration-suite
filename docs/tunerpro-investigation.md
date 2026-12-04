# Reported TunerPro import failure

The reported failure has not been reproduced in native TunerPro in this task. The latest validated source release discovered at initial inspection was v37. No original definitions or release artifacts were changed.

Static results: v37 is 2,408,182 bytes of well-formed UTF-8 XML, XDFFORMAT 1.60. It has 870 data objects (634 tables, 182 constants, 54 flags), two patches and one plugin checksum entry. Top-level IDs are unique. There are 127 categories: 90 use hexadecimal index strings and 37 decimal. The longest UTF-8 description is 3,964 bytes; 728 descriptions exceed 1,024 bytes. XML escaping, category memberships, storage flags, constants, masks and formula syntax were inspected through the parser/audit and storage roundtrip tests.

These findings do not establish why TunerPro failed. No official XDF schema or native parser source was available, so strict native parser assumptions, description length/encoding, mixed numeric category notation, presentation flags and plugin handling remain hypotheses. The source includes placeholder axes with no address and negative strides; these must not be interpreted as actual byte zero storage. This app resolves compatible explicit links or exposes an unavailable axis.

Reproduction plan for a Windows TunerPro installation: record exact application version and error, import the authoritative v37 unmodified, then compare separately named variants changing one feature at a time: ASCII/short descriptions; uniformly hexadecimal category indexes; removal of plugin checksum metadata; removal of patches; binary subdivision by object count. Keep ID/category/formula/storage invariants and record each outcome. File size is a hypothesis until a controlled native comparison proves it.

`tools/audit_xdf.py` provides a repeatable static report. It can generate a separately named metadata-only compatibility candidate with normalized category notation and shorter ASCII descriptions. This is a diagnostic candidate, not a verified fix. It refuses overwriting the input and does not alter storage, formulas or the authoritative definition. Private candidates must stay outside Git.
