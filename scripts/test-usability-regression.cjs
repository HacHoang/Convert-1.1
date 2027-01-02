// Run after build:desktop: electron scripts/test-usability-regression.cjs
const { app } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-ux14-')));
const timeout = setTimeout(() => { console.error('FAIL UX-14 usability regression timed out'); app.exit(1); }, 240000);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const waitFor = async (predicate, label) => {
  for (let attempt = 0; attempt < 300; attempt++) {
    const result = await predicate();
    if (result) return result;
    await wait(50);
  }
  throw new Error(`Timeout while waiting for ${label}`);
};

let main;
app.on('browser-window-created', (_event, window) => {
  if (!main) main = window;
});

require('../desktop-build/main.cjs');

const tabLabels = {
  translate: 'Dịch nhanh',
  batch: 'Dịch hàng loạt',
  dictionary: 'Từ điển',
};

async function setViewport(width) {
  main.setBounds({ x: 0, y: 0, width, height: 839 });
  main.showInactive();
  await waitFor(
    () => main.webContents.executeJavaScript(`Math.abs(innerWidth - ${width}) <= 24`),
    `viewport ${width}px`,
  );
}

async function selectTab(tab) {
  const label = tabLabels[tab];
  if (tab === 'dictionary') {
    const settingsOpened = await main.webContents.executeJavaScript(`(() => {
      const desktop = document.querySelector('[data-primary-navigation="desktop"]');
      const mobile = document.querySelector('[data-primary-navigation="mobile"]');
      if (desktop && getComputedStyle(desktop).display !== 'none') {
        const settings = [...desktop.querySelectorAll('button')].find(element => element.getAttribute('aria-label') === 'Cài đặt' || element.textContent?.trim() === 'Cài đặt');
        settings?.click();
        return Boolean(settings);
      }
      const personal = mobile?.querySelector('button[aria-label="Cá nhân"]');
      personal?.click();
      return Boolean(personal);
    })()`);
    assert.equal(settingsOpened, true, 'Không mở được Cài đặt');
    if (await main.webContents.executeJavaScript(`Boolean(document.querySelector('[role="dialog"][aria-label="Cá nhân"]'))`)) {
      await main.webContents.executeJavaScript(`document.querySelector('.personal-sheet-link')?.click()`);
    }
    await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('.app-settings-content button'))`), 'settings');
    const dictionaryOpened = await main.webContents.executeJavaScript(`(() => {
      const button = [...document.querySelectorAll('.app-settings-content button')].find(element => element.textContent?.includes('Tra cứu và chỉnh tên riêng'));
      button?.click();
      return Boolean(button);
    })()`);
    assert.equal(dictionaryOpened, true, 'Không mở được Từ điển từ Cài đặt');
  } else {
  const clicked = await main.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('[data-primary-navigation] button')].find(element => {
      const navigation = element.closest('[data-primary-navigation]');
      return element.getAttribute('data-nav-tab') === ${JSON.stringify(tab)} && navigation && getComputedStyle(navigation).display !== 'none';
    });
    if (button) { button.click(); return true; }
    return false;
  })()`);
  assert.ok(clicked, `Không tìm thấy điều hướng ${label}`);
  }
  await waitFor(
    () => main.webContents.executeJavaScript(`document.querySelector('[data-mobile-section-title]')?.textContent?.trim() === ${JSON.stringify(label)}`),
    `tab ${label}`,
  );
}

async function chooseTheme(theme) {
  const label = { dark: 'Tối', light: 'Sáng', sepia: 'Giấy' }[theme];
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Giao diện"]')?.click()`);
  await waitFor(
    () => main.webContents.executeJavaScript(`Boolean(document.querySelector('#theme-popover'))`),
    'theme popover',
  );
  const selected = await main.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('#theme-popover button[title=${JSON.stringify(label)}]');
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(selected, true, `Không chọn được theme ${theme}`);
  await waitFor(
    () => main.webContents.executeJavaScript(`document.documentElement.dataset.theme === ${JSON.stringify(theme)}`),
    `theme ${theme}`,
  );
}

async function resetBatchDraft() {
  await main.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const request = indexedDB.open('ConvertAppDB', 4);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['app_store', 'batch_draft_store'], 'readwrite');
      transaction.objectStore('app_store').delete('batchDraftMeta');
      transaction.objectStore('batch_draft_store').clear();
      transaction.oncomplete = () => { db.close(); resolve(true); };
      transaction.onerror = transaction.onabort = () => { const error = transaction.error; db.close(); reject(error); };
    };
  })`);
}

async function reloadSession(width, theme) {
  await resetBatchDraft();
  main.webContents.reload();
  await waitFor(
    () => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-translate-workspace]'))`),
    'app reload',
  );
  await setViewport(width);
  await chooseTheme(theme);
}

async function replaceValue(selector, value) {
  const changed = await main.webContents.executeJavaScript(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return false;
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  assert.equal(changed, true, `Không nhập được ${selector}`);
}

async function layoutAudit() {
  return main.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('#app-frame');
    const active = [...document.querySelectorAll('[data-primary-navigation]')].find(element => getComputedStyle(element).display !== 'none');
    const frameRect = frame.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth || frame.scrollWidth > frame.clientWidth,
      frameInside: frameRect.left >= -1 && frameRect.right <= innerWidth + 1,
      activeNav: active?.querySelectorAll('[aria-current="page"]').length || 0,
      theme: document.documentElement.dataset.theme,
      canvas: getComputedStyle(document.documentElement).getPropertyValue('--ui-canvas').trim(),
      text: getComputedStyle(document.documentElement).getPropertyValue('--ui-text').trim(),
    };
  })()`);
}

async function runTranslateFlow(sessionNumber) {
  const startedAt = Date.now();
  await selectTab('translate');
  await main.webContents.executeJavaScript(`(() => { if (document.querySelector('[data-source-pane]')) return; [...document.querySelectorAll('main button')].find(button => ['Nhập bản gốc', 'Bản gốc'].includes(button.textContent.trim()))?.click(); })()`);
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-source-pane] textarea'))`), 'source input');
  const source = `第${sessionNumber}章\n你好世界。修炼之路。`;
  await replaceValue('[data-source-pane] textarea', source);
  await waitFor(
    () => main.webContents.executeJavaScript(`document.querySelectorAll('[data-source-start]').length > 0`),
    'translated chapter output',
  );
  const result = await main.webContents.executeJavaScript(`(() => {
    const input = document.querySelector('[data-source-pane] textarea');
    const output = [...document.querySelectorAll('[data-source-start]')].map(element => element.textContent || '').join('').trim();
    return { input: input.value, output, segments: document.querySelectorAll('[data-source-start]').length };
  })()`);
  assert.equal(result.input, source);
  assert.ok(result.output.length > 0, 'Dịch nhanh không tạo đầu ra');
  assert.ok(result.segments > 0, 'Dịch nhanh không tạo segment đồng bộ');
  const layout = await layoutAudit();
  assert.deepEqual({ overflow: layout.overflow, frameInside: layout.frameInside, activeNav: layout.activeNav }, { overflow: false, frameInside: true, activeNav: 1 });
  return { durationMs: Date.now() - startedAt, actions: 2, outputLength: result.output.length };
}

async function runBatchFlow(sessionNumber) {
  const startedAt = Date.now();
  await selectTab('batch');
  await waitFor(
    () => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-batch-state] input[type="file"]'))`),
    'batch file input',
  );
  const imported = await main.webContents.executeJavaScript(`(() => {
    const input = document.querySelector('[data-batch-state] input[type="file"]');
    const files = new DataTransfer();
    files.items.add(new File(['第${sessionNumber}章\\n你好世界。'], 'ux14-${sessionNumber}-a.txt', { type: 'text/plain' }));
    files.items.add(new File(['第${sessionNumber + 10}章\\n修炼之路。'], 'ux14-${sessionNumber}-b.txt', { type: 'text/plain' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return input.files.length;
  })()`);
  assert.equal(imported, 2);
  await waitFor(
    () => main.webContents.executeJavaScript(`document.querySelectorAll('.batch-chapter-table tbody tr').length === 2`),
    'two imported batch chapters',
  );
  const started = await main.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('[data-batch-state] button')].find(element => element.textContent.includes('Dịch tất cả'));
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(started, true, 'Không bắt đầu được dịch hàng loạt');
  await waitFor(
    () => main.webContents.executeJavaScript(`Boolean(document.querySelector('dialog[open] #batch-name-review-title'))`),
    'batch review dialog',
  );
  const confirmed = await main.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('dialog[open] button')].find(element => element.textContent.trim().startsWith('Xác nhận bản dịch'));
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(confirmed, true, 'Không xác nhận được bản dịch hàng loạt');
  await waitFor(
    () => main.webContents.executeJavaScript(`document.querySelector('[data-batch-state]')?.getAttribute('data-batch-state') === 'completed'`),
    'completed batch state',
  );
  const result = await main.webContents.executeJavaScript(`(() => ({
    rows: document.querySelectorAll('.batch-chapter-table tbody tr').length,
    untranslated: [...document.querySelectorAll('.batch-chapter-table tbody tr')].filter(row => row.textContent.includes('Chưa dịch')).length,
    dialogOpen: Boolean(document.querySelector('dialog[open]')),
  }))()`);
  assert.deepEqual(result, { rows: 2, untranslated: 0, dialogOpen: false });
  const layout = await layoutAudit();
  assert.equal(layout.overflow, false, 'Batch gây tràn ngang');
  return { durationMs: Date.now() - startedAt, actions: 4, chapters: result.rows };
}

async function runDictionaryFlow(sessionNumber, width) {
  const startedAt = Date.now();
  const key = `回归测试${sessionNumber}`;
  const initialMeaning = `nghĩa kiểm thử ${sessionNumber}`;
  const updatedMeaning = `nghĩa đã sửa ${sessionNumber}`;
  await selectTab('dictionary');
  await waitFor(
    () => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-dictionary-toolbar]'))`),
    'dictionary toolbar',
  );
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Thêm mục từ điển"]')?.click()`);
  await waitFor(
    () => main.webContents.executeJavaScript(`Boolean(document.querySelector('[role="dialog"] [aria-label="Từ gốc tiếng Trung hoặc cấu trúc"]'))`),
    'add dictionary dialog',
  );
  await replaceValue('[role="dialog"] [aria-label="Từ gốc tiếng Trung hoặc cấu trúc"]', key);
  await replaceValue('[role="dialog"] [aria-label="Nghĩa tiếng Việt hoặc mẫu dịch"]', initialMeaning);
  const saved = await main.webContents.executeJavaScript(`(() => {
    const button = [...document.querySelectorAll('[role="dialog"] button')].find(element => element.textContent.trim().startsWith('Lưu vào'));
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(saved, true, 'Không lưu được mục từ điển mới');
  await waitFor(
    () => main.webContents.executeJavaScript(`!document.querySelector('[role="dialog"] [aria-label="Từ gốc tiếng Trung hoặc cấu trúc"]')`),
    'add dictionary dialog close',
  );
  await replaceValue('[data-dictionary-toolbar] input[type="search"]', key);
  await waitFor(
    () => main.webContents.executeJavaScript(`document.querySelectorAll('[data-dictionary-row]').length === 1 && document.querySelector('[data-dictionary-row]')?.textContent.includes(${JSON.stringify(key)})`),
    'new dictionary row',
  );
  if (width < 768) {
    await main.webContents.executeJavaScript(`document.querySelector('button[aria-label=${JSON.stringify(`Thao tác cho ${key}`)}]')?.click()`);
    await waitFor(
      () => main.webContents.executeJavaScript(`Boolean([...document.querySelectorAll('[role="menuitem"]')].find(element => element.textContent.trim() === 'Chỉnh sửa'))`),
      'mobile dictionary row menu',
    );
    await main.webContents.executeJavaScript(`[...document.querySelectorAll('[role="menuitem"]')].find(element => element.textContent.trim() === 'Chỉnh sửa')?.click()`);
  } else {
    await main.webContents.executeJavaScript(`document.querySelector('[data-dictionary-row] button[title^="Sửa từ tiếng Trung"]')?.click()`);
  }
  await waitFor(
    () => main.webContents.executeJavaScript(`Boolean(document.querySelector('[aria-label="Sửa nghĩa tiếng Việt"]'))`),
    'dictionary inline edit',
  );
  await replaceValue('[aria-label="Sửa nghĩa tiếng Việt"]', updatedMeaning);
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Lưu thay đổi mục từ điển"]')?.click()`);
  await waitFor(
    () => main.webContents.executeJavaScript(`!document.querySelector('[aria-label="Sửa nghĩa tiếng Việt"]') && document.querySelector('[data-dictionary-row]')?.textContent.includes(${JSON.stringify(updatedMeaning)})`),
    'updated dictionary row',
  );
  const layout = await layoutAudit();
  assert.equal(layout.overflow, false, 'Từ điển gây tràn ngang');

  await selectTab('translate');
  await main.webContents.executeJavaScript(`(() => { if (document.querySelector('[data-source-pane]')) return; [...document.querySelectorAll('main button')].find(button => ['Nhập bản gốc', 'Bản gốc'].includes(button.textContent.trim()))?.click(); })()`);
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-source-pane] textarea'))`), 'source input');
  await replaceValue('[data-source-pane] textarea', key);
  await waitFor(
    () => main.webContents.executeJavaScript(`[...document.querySelectorAll('[data-source-start]')].map(element => element.textContent || '').join('').toLocaleLowerCase('vi').includes(${JSON.stringify(updatedMeaning.toLocaleLowerCase('vi'))})`),
    'dictionary update applied to translation',
  );
  return { durationMs: Date.now() - startedAt, actions: width < 768 ? 8 : 7, dictionaryApplied: true };
}

app.whenReady().then(async () => {
  try {
    await waitFor(
      () => main && !main.webContents.isLoading() && main.webContents.getURL().startsWith('http'),
      'desktop window',
    );
    await waitFor(
      () => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-translate-workspace]'))`),
      'initial app',
    );
    const definitions = [
      { id: 1, device: 'desktop', width: 1280, theme: 'dark' },
      { id: 2, device: 'desktop', width: 1280, theme: 'light' },
      { id: 3, device: 'desktop', width: 1280, theme: 'sepia' },
      { id: 4, device: 'mobile', width: 390, theme: 'dark' },
      { id: 5, device: 'mobile', width: 390, theme: 'sepia' },
    ];
    const sessions = [];
    for (const definition of definitions) {
      await reloadSession(definition.width, definition.theme);
      const sessionStartedAt = Date.now();
      const translate = await runTranslateFlow(definition.id);
      const batch = await runBatchFlow(definition.id);
      const dictionary = await runDictionaryFlow(definition.id, definition.width);
      const layout = await layoutAudit();
      assert.equal(layout.theme, definition.theme);
      sessions.push({ ...definition, durationMs: Date.now() - sessionStartedAt, tokens: { canvas: layout.canvas, text: layout.text }, flows: { translate, batch, dictionary } });
    }
    assert.equal(new Set(sessions.map(session => session.tokens.canvas)).size, 3, 'Ba theme chưa tạo ba canvas token riêng biệt');
    assert.equal(sessions.every(session => Object.values(session.flows).every(flow => flow.durationMs > 0)), true);
    console.log('PASS UX-14: 5 recorded sessions × 3 critical flows');
    console.log(JSON.stringify({ sessions }, null, 2));
    clearTimeout(timeout);
    app.exit(0);
  } catch (error) {
    console.error(error);
    clearTimeout(timeout);
    app.exit(1);
  }
});
