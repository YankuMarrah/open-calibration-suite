# Local project registration

A registered release adds one-click project loading to the regular Suite. Nothing opens automatically. The Suite checks the publisher pointer each time you choose **Open latest project**. An update never replaces an editing session in the background.

The Suite looks for `ocs-project.json` next to the application folder first, then `~/.open-calibration-suite/project.json` under the current user's home directory. These files are external to the distribution. Only register a trusted publisher. The registration is a local trust decision. Hashes protect consistency within a release and do not authenticate the publisher.

For the SW0003 publisher, the UTF-8 JSON registration contains the following fields.

| Key | Value |
|---|---|
| format | Integer 1 |
| root | Project root, absolute or relative to the registration file |
| target_sha256 | Original BIN hash |
| engine_sha256 | Validated Suite checksum engine hash |
| guard_sha256 | Approved publisher guard hash |
| profile_core_sha256 | Reviewed fixed profile digest from `ocs.project.profile_digest` |

The root contains `outputs/OCS-SW0003/current.json`. The pointer names a numeric revision, XDF and BIN display names, field and definition counts and SHA-256 hashes. The Suite reads the XDF and edit policy under that revision's output directory, the original from the project's fixed target location, and the checksum profile and guard under the revision work directory. It parses the definition and reads every field before returning a candidate. No project script is executed. Only the registered project is available to the loopback session. The browser cannot request filesystem paths. The regular authenticated open operation installs the pair after validation.

Each new release may change the reviewed mutable ranges and bit masks. The fixed profile digest covers all other fields except the revision. The checksum engine remains unchanged. The Suite checks masks before verification and before and after copy repair. Any mismatch requires reviewing the release and registration. Never accept unfamiliar hashes just to clear a refusal.

When using a synchronized folder, make the project and Suite available offline and wait for both to finish syncing. If unavailable, the file pickers still work. Keep the registration, private project material and generated data out of Git and distribution packages.

## Checksum profiles

When the user opens a pair manually, the local editor compares both SHA-256 hashes with the registered release. The authenticated same-origin profile endpoint accepts no filenames, paths or settings. A match runs the same release validation as **Open latest project**. A mismatch leaves the profile inactive. A registration error blocks correction. Reopening files clears prior bindings and drafts.

For a new variant, start with **Checksum Manager → Profile draft**. Record the family, exact software identifier and evidence for coverage and storage. Export the draft before changing workspaces. Reopening a draft requires both original fingerprints. The draft is inert metadata. The loader ignores additional properties and rejects a different format, state or file pair.

Adding executable support requires a reviewed engine and a separate trusted registration. Establish independent known answers, original failure expectations, covered ranges, dependency order, protected bytes and masks, output destinations and signature policy. Compare results with an independent checker on unchanged and altered samples. Test wrong inputs, boundary edits, rejected protected writes, repeat verification and preservation of every unrelated byte. Keep private validation inputs outside the repository. Renaming a draft or changing a hash cannot establish compatibility.
