# Contributing

Run the Python and JavaScript test commands in README before submitting changes. Add synthetic fixtures for new storage constructs and assert byte preservation, inversion and refusal behavior. Keep graph edits and typed edits on the same editor path. Document unsupported constructs explicitly.

Never commit ECU BINs, private definitions, FR documents, private checksum profiles, account credentials or local absolute paths. `examples/demo.bin` and `examples/demo.xdf` are the sole permitted synthetic calibration files. Run `python3 tools/source_check.py` before packaging or publishing. New checksum profiles require independent oracle validation and refusal tests; keep algorithms separate from profiles.

Use focused commits with a concrete behavior description, test evidence and remaining limitations. Contributions are under the MIT license. This project has no flashing feature or affiliation with TunerPro.
