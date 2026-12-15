'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Control {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.listeners = {};
    this.value = '';
    this.open = false;
    this.clicked = 0;
    this.classList = new Set(['maximized']);
    this.classList.remove = value => this.classList.delete(value);
  }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  click() { this.clicked++; this.listeners.click?.({target:{closest:()=>true}}); }
  remove() { this.removed = true; }
}

function harness(saved, denyStorage = false) {
  const ids = Object.fromEntries(['appearance','panels','save','close-panels','workflow-help'].map(id=>[id,new Control()]));
  const classic = new Control({theme:'classic'}), dark = new Control({theme:'dark'}), winols=new Control({theme:'winols'}), winolsClassic=new Control({theme:'winols-classic'});
  const command = new Control({command:'save'}), stack = new Control({layout:'stack'});
  const menus = [new Control(),new Control()];
  const body = new Control({theme:'classic'});
  const document = {body,getElementById:id=>ids[id],addEventListener:()=>{},querySelectorAll:selector=>({'button[data-theme]':[classic,dark,winols,winolsClassic],'[data-theme]':[body,classic,dark,winols,winolsClassic],'[data-command]':[command],'[data-layout]':[stack],'.menubar > details':menus}[selector])};
  const store = new Map(saved === undefined ? [] : [['ocs.appearance',saved]]);
  const localStorage = {getItem:key=>{if(denyStorage)throw Error('blocked');return store.get(key);},setItem:(key,value)=>{if(denyStorage)throw Error('blocked');store.set(key,value);}};
  const context = vm.createContext({document,localStorage,alert:()=>{}});
  vm.runInContext(fs.readFileSync('web/appearance.js','utf8'),context);
  const panel = {node:new Control(),selected:new Map([['cell',42]])};
  const panels = new Map([['sample',panel]]);
  let refreshed = 0;
  context.initializeAppearance({safeRun:fn=>fn(),refresh:()=>{refreshed++;},panels});
  return {document,ids,store,classic,dark,winols,winolsClassic,command,stack,menus,panel,panels,get refreshed(){return refreshed;}};
}

const app = harness();
assert.equal(app.document.body.dataset.theme,'classic');
assert.equal(app.ids.appearance.value,'classic');
app.dark.click();
assert.equal(app.document.body.dataset.theme,'dark');
assert.equal(app.store.get('ocs.appearance'),'dark');
assert.equal(app.refreshed,1);
assert.equal(app.panel.selected.get('cell'),42);
assert.equal(app.panels.size,1);
assert.equal(harness(app.store.get('ocs.appearance')).document.body.dataset.theme,'dark');
app.classic.click();
assert.equal(app.document.body.dataset.theme,'classic');
app.command.click();
assert.equal(app.ids.save.clicked,1);
app.stack.click();
assert.equal(app.ids.panels.dataset.layout,'stack');
assert.equal(app.panel.node.classList.has('maximized'),false);
app.ids['close-panels'].click();
assert.equal(app.panels.size,0);
assert.equal(app.panel.node.removed,true);
assert.equal(harness('unexpected').document.body.dataset.theme,'classic');
assert.equal(harness(undefined,true).document.body.dataset.theme,'classic');
console.log('PASS: classic default, theme switching/persistence, blocked-storage fallback, panel selection preservation, menu dispatch, layout and close controls');

const ols=harness('winols');assert.equal(ols.document.body.dataset.theme,'winols');ols.dark.click();ols.winols.click();assert.equal(ols.store.get('ocs.appearance'),'winols');assert.equal(ols.panel.selected.get('cell'),42);assert.equal(ols.panels.size,1);assert.equal(harness('invalid').document.body.dataset.theme,'classic');console.log('PASS: WinOLS-inspired selection/persistence and editor selection preservation');

const wc=harness('winols-classic');assert.equal(wc.document.body.dataset.theme,'winols-classic');wc.dark.click();wc.winolsClassic.click();assert.equal(wc.store.get('ocs.appearance'),'winols-classic');assert.equal(wc.panel.selected.get('cell'),42);

assert.equal(app.document.body.listeners.click,undefined,'Theme dispatch must not bind the body or rebuild editors on ordinary clicks');
