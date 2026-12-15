'use strict';

// UI-only preferences: never touch the binary editor, history or file payloads.
function initializeAppearance({safeRun, refresh, panels, windows}) {
  const picker = document.getElementById('appearance');
  const panelHost = document.getElementById('panels');
  const storageKey = 'ocs.appearance';

  function applyTheme(value, repaint = true) {
    const theme = ['dark','winols','winols-classic'].includes(value) ? value : 'classic';
    document.body.dataset.theme = theme;
    picker.value = theme;
    const label=document.getElementById('workbench-label');if(label)label.textContent=theme==='winols-classic'?'WINOLS CLASSIC WORKBENCH':theme==='winols'?'WINOLS-INSPIRED WORKBENCH':theme==='dark'?'MODERN WORKBENCH':'CLASSIC WINDOWS WORKBENCH';
    try { localStorage.setItem(storageKey, theme); } catch (_) { /* Preferences are optional. */ }
    if (repaint) safeRun(refresh);
  }

  let saved;
  try { saved = localStorage.getItem(storageKey); } catch (_) { /* Use default. */ }
  applyTheme(saved, false);
  picker.addEventListener('change', () => applyTheme(picker.value));

  for (const button of document.querySelectorAll('button[data-theme]')) {
    button.addEventListener('click', () => applyTheme(button.dataset.theme));
  }
  for (const button of document.querySelectorAll('[data-command]')) {
    button.addEventListener('click', () => document.getElementById(button.dataset.command).click());
  }
  for (const button of document.querySelectorAll('[data-layout]')) {
    button.addEventListener('click', () => {
      if(windows){windows.arrange(button.dataset.layout);return;}
      panelHost.dataset.layout = button.dataset.layout;
      for (const panel of panels.values()) panel.node.classList.remove('maximized');
      safeRun(refresh);
    });
  }
  document.getElementById('close-panels').addEventListener('click', () => safeRun(async () => {
    if(windows){windows.closeAll();return;}
    for (const panel of panels.values()) panel.node.remove();
    panels.clear();
  }));
  document.getElementById('workflow-help').addEventListener('click', () => {
    alert('Choose your XDF and BIN; the workspace opens automatically. Expand a category to open parameter windows. Edit a number and leave the cell to commit. Ctrl/Cmd-click selects cells for bulk edits. Drag curve points. Drag a surface to rotate. Choose Box select and drag around points, or use Alt/Option-drag. Shift-drag a selected point to move the group. The ↕ handle also moves selected cells. Escape cancels a drag. Undo/Redo operates on whole transactions. Save creates a separate BIN. Appearance changes preserve all edits.');
  });

  // Native details elements keep menus operable with keyboard and touch.
  const menus = [...document.querySelectorAll('.menubar > details')];
  for (const menu of menus) {
    menu.addEventListener('toggle', () => {
      if (menu.open) for (const other of menus) if (other !== menu) other.open = false;
    });
    menu.addEventListener('click', event => {
      if (event.target.closest('button')) menu.open = false;
    });
  }
  document.addEventListener('click', event => {
    if (!event.target.closest('.menubar')) for (const menu of menus) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') for (const menu of menus) menu.open = false;
  });
}
