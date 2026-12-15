'use strict';

// Keep the loaded pair separate from a staged selection. A refused replacement
// must never cause the next click to open the wrong BIN or reuse a profile.
function initializeFileWorkflow({document, enqueue, load, onError, confirmReplace, latest}) {
  const xdf = document.getElementById('xdf');
  const bin = document.getElementById('bin');
  const details = document.getElementById('workspace-files');
  const error = document.getElementById('load-error');
  const openLatest = document.getElementById('open-latest');
  let loaded = {}, staged = {};
  function describe(pair) {
    const release = pair.project ? 'Project v'+pair.project.revision+'  |  ' : '';
    details.textContent = release+'XDF: '+(pair.xdf?.name || 'not selected')+'  |  BIN: '+(pair.bin?.name || 'not selected');
  }
  function showError(message) {
    error.textContent = message;
    error.hidden = false;
    onError(message);
  }
  async function attempt(force=false, useLatest=false) {
    if (!useLatest) {
      if (!staged.xdf || !staged.bin) {
        describe(staged);
        if (force) showError('Choose an XDF and BIN. They load automatically when both are selected.');
        return;
      }
      if (!force && staged.xdf === loaded.xdf && staged.bin === loaded.bin) return;
    }
    if (!confirmReplace()) {
      staged = loaded;
      describe(loaded);
      return;
    }
    error.hidden = true;
    try {
      const pair = useLatest ? await latest() : staged;
      await load(pair.xdf, pair.bin, pair.project);
      loaded = staged = pair;
      if (useLatest) { xdf.value=''; bin.value=''; }
      describe(pair);
    } catch (failure) {
      if (loaded.xdf) staged = loaded;
      describe(staged);
      showError('Could not open these files: ' + failure.message + '. Your original files were not changed.');
    }
  }
  for (const input of [xdf, bin]) input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    const initialPair = {xdf:xdf.files[0], bin:bin.files[0]};
    input.value = "";
    const role = input === xdf ? 'xdf' : 'bin';
    // Selecting either file manually ends the exact-project association.
    enqueue(() => {
      if (!staged.xdf && !staged.bin) staged = initialPair;
      if (staged[role] !== file) staged = {xdf:staged.xdf, bin:staged.bin, [role]:file};
      return attempt();
    });
  });
  document.getElementById('open').onclick = () => enqueue(() => attempt(true));
  if (openLatest) openLatest.onclick = () => enqueue(() => attempt(true,true));
  describe(staged);
  if (document.location.protocol === 'file:') {
    showError('Start the app with Start-macOS.command or Start-Windows.cmd, then use the browser window it opens. Opening web/index.html directly cannot connect to the local editor.');
    for (const input of [xdf, bin, openLatest, document.getElementById('open')]) if (input) input.disabled = true;
  }
}
