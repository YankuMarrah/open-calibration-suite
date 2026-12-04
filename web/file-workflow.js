'use strict';

// Stage either file independently; load as soon as a complete pair is selected.
// Successful File references are tracked so queued change events cannot load twice.
function initializeFileWorkflow({document, enqueue, load, onError, confirmReplace}) {
  const xdf = document.getElementById('xdf');
  const bin = document.getElementById('bin');
  const details = document.getElementById('workspace-files');
  const error = document.getElementById('load-error');
  let loadedXdf = null, loadedBin = null;

  function describe() {
    details.textContent = `XDF: ${xdf.files[0]?.name || 'not selected'}  |  BIN: ${bin.files[0]?.name || 'not selected'}`;
  }
  function showError(message) {
    error.textContent = message;
    error.hidden = false;
    onError(message);
  }
  async function attempt(force = false) {
    describe();
    const definitionFile = xdf.files[0], binaryFile = bin.files[0];
    if (!definitionFile || !binaryFile) {
      if (force) showError('Choose an XDF definition and a BIN file. They load automatically when both are selected.');
      return;
    }
    if (!force && definitionFile === loadedXdf && binaryFile === loadedBin) return;
    if (!confirmReplace()) return;
    error.hidden = true;
    try {
      await load(definitionFile, binaryFile);
      loadedXdf = definitionFile;
      loadedBin = binaryFile;
    } catch (failure) {
      showError('Could not open these files: ' + failure.message + '. Your original files were not changed.');
    }
  }
  for (const input of [xdf, bin]) input.addEventListener('change', () => {
    describe();
    enqueue(() => attempt());
  });
  document.getElementById('open').onclick = () => enqueue(() => attempt(true));
  describe();
  if (document.location.protocol === 'file:') {
    showError('Start the app with Start-macOS.command or Start-Windows.cmd, then use the browser window it opens. Opening web/index.html directly cannot connect to the local editor.');
    for (const input of [xdf, bin]) input.disabled = true;
    document.getElementById('open').disabled = true;
  }
}
