// Run after build:desktop: electron scripts/test-desktop.cjs
const { app } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const startedAt = Date.now();
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-desktop-test-')));
const timeout = setTimeout(() => { console.error('FAIL desktop test timed out'); app.exit(1); }, 30000);
const waitFor = async predicate => { for (let n = 0; n < 200; n++) { const result = predicate(); if (result) return result; await new Promise(resolve => setTimeout(resolve, 50)); } throw new Error('Window did not load'); };
let main;
app.on('browser-window-created', (_event, window) => {
  window.hide();
  if (!main) main = window;
});
require('../desktop-build/main.cjs');
app.whenReady().then(async () => {
  try {
    await waitFor(() => main && !main.webContents.isLoading() && main.webContents.getURL().startsWith('http'));
    assert.equal(await main.webContents.executeJavaScript('typeof window.hermesFileSystem?.chooseDirectory'), 'function');
    assert.equal(await main.webContents.executeJavaScript('typeof window.hermesFileSystem?.writeFile'), 'function');
    await new Promise(resolve => setTimeout(resolve, 500));
    const metrics = app.getAppMetrics();
    const workingSetMiB = metrics.reduce((sum, metric) => sum + (metric.memory?.workingSetSize || 0), 0) / 1024;
    const privateMiB = metrics.reduce((sum, metric) => sum + (metric.memory?.privateBytes || 0), 0) / 1024;
    const cpuPercent = metrics.reduce((sum, metric) => sum + (metric.cpu?.percentCPUUsage || 0), 0);
    console.log('PASS desktop shell and native file export bridge');
    console.log(JSON.stringify({ startupMs: Date.now() - startedAt, processes: metrics.length,
      workingSetMiB: Number(workingSetMiB.toFixed(2)), privateMiB: Number(privateMiB.toFixed(2)),
      cpuPercent: Number(cpuPercent.toFixed(2)),
      processTypes: metrics.map(metric => metric.type) }));
    clearTimeout(timeout); app.exit(0);
  } catch (error) { console.error(error); clearTimeout(timeout); app.exit(1); }
});
