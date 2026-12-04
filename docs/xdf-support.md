# XDF subset and explicit limitations

Supported: XML XDFFORMAT, categories (numeric decimal or hex IDs), constants, flags, tables, x/y/z axes, units, descriptions, explicit labels, compatible linked axes, BASEOFFSET add/subtract, row/column-major addressing, byte-aligned strides, 8/16/32-bit signed and unsigned integers, 32/64-bit IEEE floats, endian flags, unsigned masks, and structurally proven invertible affine equations. Numeric default flags apply when storage flags are absent.

Equations support numbers, X, parentheses, unary signs and arithmetic that reduces to a finite nonzero `a*X+b`. Nonlinear, multi-variable, per-cell and advanced equations are explicitly raw-only. Raw-only views show stored values and explain the refusal. Integer conversion rounds half away from zero; overflow refuses the whole transaction. Flags accept 0/1 and preserve every adjacent bit.

Unaddressed axes are labels or resolved through an explicitly identified linked table z field. Link/count conflicts are reported. Embedded/linked disagreements are identified in panel warnings, and the embedded storage is shown explicitly without treating its axis meaning as verified. Axis monotonicity is not enforced because this is a generic editor; semantics remain the definition author's responsibility.

Unsupported: paged/banked addressing (disables edits), packed or negative strides, unsupported storage attributes/flags, nonnumeric string editing, arbitrary XDF patch execution, DLL/checksum plugins, data acquisition links, XDF writeback and ECU flashing. Presentation flags are reported and storage order is shown. Missing/invalid fields appear with errors instead of inferred storage. Patches and checksum entries appear in workspace warnings and are never applied. Nonstorage metadata is retained in the selected original XDF; the app never rewrites or exports an XDF.

Limits: 32 MiB XDF, 16 MiB BIN, 65,536 cells per field/transaction. The largest admitted grids are not virtualized yet. Unsupported future constructs must receive an explicit refusal or warning. Do not interpret the generic editor's ability to write bytes as consumer verification.
