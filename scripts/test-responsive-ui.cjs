// Run after build:desktop: electron scripts/test-responsive-ui.cjs
const { app } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-responsive-ui-')));
const timeout = setTimeout(() => { console.error('FAIL responsive UI test timed out'); app.exit(1); }, 180000);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const waitFor = async predicate => {
  for (let attempt = 0; attempt < 240; attempt++) {
    const result = await predicate();
    if (result) return result;
    await wait(50);
  }
  throw new Error('Window or view did not load');
};

let main;
let allowWindowVisible = false;
app.on('browser-window-created', (_event, window) => {
  if (!main) main = window;
  window.on('show', () => { if (!allowWindowVisible) window.hide(); });
  window.hide();
});

require('../desktop-build/main.cjs');

const tabLabels = {
  translate: 'Dịch nhanh',
  batch: 'Dịch nhiều chương',
  library: 'Thư viện',
  dictionary: 'Từ điển',
  settings: 'Cài đặt',
};

async function selectTab(tab) {
  const expected = tabLabels[tab];
  const selected = await main.webContents.executeJavaScript(`(() => {
    const current = document.querySelector('[data-mobile-section-title]')?.textContent?.trim();
    if (current === ${JSON.stringify(expected)}) return true;
    const primary = [...document.querySelectorAll('[data-primary-navigation] button')].find(button =>
      button.getAttribute('aria-label') === ${JSON.stringify(expected)} && getComputedStyle(button.closest('[data-primary-navigation]')).display !== 'none'
    );
    if (primary) { primary.click(); return true; }
    document.querySelector('button[aria-label="Mở menu"]')?.click();
    return false;
  })()`);
  if (selected) { await wait(180); return; }
  await wait(100);
  const clicked = await main.webContents.executeJavaScript(`(() => {
    const label = ${JSON.stringify(expected)};
    const button = [...document.querySelectorAll('[data-navigation-overlay] button')].find(element => element.textContent.trim() === label || element.getAttribute('aria-label') === label);
    if (!button) return false;
    button.click();
    return true;
  })()`);
  assert.equal(clicked, true, `Không mở được màn hình ${expected}`);
  await wait(180);
}

async function audit(width, tab) {
  main.setBounds({ x: 0, y: 0, width, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(140);
  await selectTab(tab);
  return main.webContents.executeJavaScript(`(() => {
    const activeView = document.querySelector('main > div:not(.hidden)');
    const scope = [document.querySelector('header'), activeView].filter(Boolean);
    const allButtons = scope.flatMap(root => [...root.querySelectorAll('button')]);
    const visible = allButtons.filter(button => {
      const rect = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight && style.display !== 'none' && style.visibility !== 'hidden';
    });
    const describe = button => button.getAttribute('aria-label') || button.getAttribute('title') || button.textContent.trim().replace(/\\s+/g, ' ').slice(0, 48) || '<không tên>';
    const rectOf = button => {
      const raw = button.getBoundingClientRect();
      let left = Math.max(0, raw.left);
      let right = Math.min(innerWidth, raw.right);
      let top = Math.max(0, raw.top);
      let bottom = Math.min(innerHeight, raw.bottom);
      for (let parent = button.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const clipsX = ['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX);
        const clipsY = ['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowY);
        if (clipsX || clipsY) {
          const clip = parent.getBoundingClientRect();
          if (clipsX) { left = Math.max(left, clip.left); right = Math.min(right, clip.right); }
          if (clipsY) { top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom); }
        }
      }
      return { left, right, top, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top), rawWidth: raw.width, rawHeight: raw.height };
    };
    const overlaps = [];
    for (let first = 0; first < visible.length; first++) {
      const a = rectOf(visible[first]);
      for (let second = first + 1; second < visible.length; second++) {
        const b = rectOf(visible[second]);
        const overlapWidth = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapHeight = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapWidth > 1 && overlapHeight > 1) overlaps.push(describe(visible[first]) + ' <> ' + describe(visible[second]));
      }
    }
    const undersized = visible
      .map(button => ({ name: describe(button), rect: rectOf(button) }))
      .filter(item => item.rect.rawWidth < 24 || item.rect.rawHeight < 24);
    const important = [...document.querySelectorAll('[data-translate-toolbar] button, [data-primary-navigation] [data-nav-tab], .desktop-sidebar-utility, .touch-target, .library-icon-action, .tts-transport button')]
      .filter(button => {
        const rect = button.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      })
      .map(button => ({ name: describe(button), rect: rectOf(button) }))
      .filter(item => item.rect.rawWidth < 40 || item.rect.rawHeight < 40);
    const unnamed = scope.flatMap(root => [...root.querySelectorAll('button, a[href], input, select, textarea, [role="button"]')])
      .filter(control => {
        const rect = control.getBoundingClientRect();
        const style = getComputedStyle(control);
        if (rect.width <= 0 || rect.height <= 0 || style.display === 'none' || style.visibility === 'hidden') return false;
        const labelledBy = control.getAttribute('aria-labelledby');
        const explicitLabel = control.id && document.querySelector('label[for="' + CSS.escape(control.id) + '"]');
        return !control.getAttribute('aria-label') && !(labelledBy && document.getElementById(labelledBy)) && !explicitLabel && !control.getAttribute('title') && !control.getAttribute('placeholder') && !control.textContent?.trim();
      })
      .map(control => control.outerHTML.slice(0, 160));
    const textElements = scope.flatMap(root => [...root.querySelectorAll('h1, h2, h3, h4, p, span, label, button, input, select, textarea, th, td')]);
    const smallText = textElements.filter(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const copy = element.textContent?.trim() || element.getAttribute('placeholder') || element.getAttribute('aria-label') || '';
      return copy && rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && Number.parseFloat(style.fontSize) < 12;
    }).map(element => ({
      copy: (element.textContent?.trim() || element.getAttribute('placeholder') || element.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 48),
      size: Number.parseFloat(getComputedStyle(element).fontSize),
    }));
    const frame = document.querySelector('#app-frame')?.getBoundingClientRect();
    const toolbar = document.querySelector('[data-translate-toolbar]')?.getBoundingClientRect();
    const toolbarGroup = document.querySelector('[data-translate-toolbar] [role="group"]');
    return {
      viewport: { width: innerWidth, clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth },
      frameOverflow: frame ? frame.left < -0.5 || frame.right > innerWidth + 0.5 : true,
      toolbarOverflow: toolbar ? toolbar.left < -0.5 || toolbar.right > innerWidth + 0.5 : false,
      toolbarGroupOverflow: toolbarGroup ? toolbarGroup.scrollWidth > toolbarGroup.clientWidth + 1 : false,
      overlaps,
      undersized,
      important,
      unnamed,
      smallText,
    };
  })()`);
}

async function auditToolbarMoreMenu() {
  main.setBounds({ x: 0, y: 0, width: 360, height: 839 });
  main.hide();
  await wait(120);
  await selectTab('translate');
  const primaryActions = await main.webContents.executeJavaScript(`(() => {
    const group = document.querySelector('[data-translate-toolbar] [role="group"]');
    if (!group) return [];
    return [...group.querySelectorAll(':scope > button, :scope > div > button[aria-haspopup="menu"]')]
      .map(button => button.getAttribute('aria-label'));
  })()`);
  assert.deepEqual(primaryActions, ['Mở tệp', 'Dán từ clipboard', 'Sao chép bản dịch', 'Lưu file .txt', 'Thêm công cụ']);

  const opened = await main.webContents.executeJavaScript(`(() => {
    const trigger = document.querySelector('main > div:not(.hidden) button[aria-label="Thêm công cụ"]');
    trigger?.click();
    return Boolean(trigger);
  })()`);
  assert.equal(opened, true, 'Thiếu nút Thêm công cụ');
  await wait(80);
  const menu = await main.webContents.executeJavaScript(`(() => {
    const element = document.querySelector('main > div:not(.hidden) [role="menu"][aria-label="Công cụ bổ sung"]');
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return {
      insideViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      items: [...element.querySelectorAll('[role^="menuitem"]')].map(item => ({
        action: item.getAttribute('data-toolbar-action'),
        height: item.getBoundingClientRect().height,
      })),
    };
  })()`);
  assert.ok(menu, 'Menu Thêm không mở');
  assert.equal(menu.insideViewport, true, 'Menu Thêm vượt viewport 360px');
  assert.deepEqual(menu.items.map(item => item.action), ['refresh', 'clear', 'find-replace', 'sync-scroll']);
  assert.equal(menu.items.every(item => item.height >= 44), true, `Tác vụ trong menu Thêm nhỏ hơn 44px: ${JSON.stringify(menu.items)}`);

  await main.webContents.executeJavaScript(`document.querySelector('main > div:not(.hidden) [data-toolbar-action="find-replace"]')?.click()`);
  await wait(50);
  const findOpened = await main.webContents.executeJavaScript(`Boolean(document.querySelector('main > div:not(.hidden) input[placeholder^="Tìm từ"]'))`);
  assert.equal(findOpened, true, 'Tác vụ Tìm và thay thế không mở panel');
  const closeClicked = await main.webContents.executeJavaScript(`(() => {
    const input = document.querySelector('main > div:not(.hidden) input[placeholder^="Tìm từ"]');
    for (let parent = input?.parentElement; parent; parent = parent.parentElement) {
      const button = parent.querySelector(':scope > div button[title="Đóng thanh tìm kiếm"], :scope > button[title="Đóng thanh tìm kiếm"]');
      if (button) { button.click(); return true; }
    }
    return false;
  })()`);
  assert.equal(closeClicked, true, 'Không tìm thấy nút đóng Tìm và thay thế');
  await wait(100);
  const findClosed = await main.webContents.executeJavaScript(`!document.querySelector('main > div:not(.hidden) input[placeholder^="Tìm từ"]')`);
  assert.equal(findClosed, true, 'Tác vụ Tìm và thay thế không đóng panel');

  const emptyCtas = await main.webContents.executeJavaScript(`[...document.querySelectorAll('main > div:not(.hidden) button')]
    .map(button => button.textContent.trim())
    .filter(text => text === 'Mở tệp' || text === 'Dán văn bản')`);
  assert.deepEqual(emptyCtas.sort(), ['Dán văn bản', 'Mở tệp']);
}

async function auditSourceSplit() {
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(140);
  await selectTab('translate');
  await main.webContents.executeJavaScript(`(() => {
    const style = document.createElement('style');
    style.dataset.responsiveTest = 'disable-transitions';
    style.textContent = '* { transition-duration: 0s !important; animation-duration: 0s !important; }';
    document.head.append(style);
  })()`);
  const initial = await main.webContents.executeJavaScript(`(() => {
    const workspace = document.querySelector('[data-translate-workspace]');
    const source = document.querySelector('[data-source-pane]');
    const divider = document.querySelector('[data-split-divider]');
    return {
      value: Number(divider?.getAttribute('aria-valuenow')),
      sourceHeight: source?.getBoundingClientRect().height || 0,
      workspaceHeight: workspace?.getBoundingClientRect().height || 0,
      collapse: Boolean(document.querySelector('button[aria-label="Thu gọn vùng nguồn"]')),
    };
  })()`);
  assert.equal(initial.value, 35, 'Tỷ lệ nguồn mobile mặc định phải là 35%');
  assert.equal(initial.sourceHeight >= 140, true, `Vùng nguồn mobile thấp hơn 140px: ${initial.sourceHeight}`);
  assert.equal(initial.collapse, true, 'Thiếu nút Thu gọn vùng nguồn');

  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Thu gọn vùng nguồn"]')?.click()`);
  await wait(80);
  const collapsed = await main.webContents.executeJavaScript(`(() => {
    const source = document.querySelector('[data-source-pane]');
    return {
      collapsed: source?.getAttribute('data-source-collapsed'),
      height: source?.getBoundingClientRect().height,
      expand: Boolean(document.querySelector('button[aria-label="Mở rộng vùng nguồn"]')),
    };
  })()`);
  assert.deepEqual(collapsed, { collapsed: 'true', height: 40, expand: true });
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Mở rộng vùng nguồn"]')?.click()`);
  await wait(80);

  const dragDispatch = await main.webContents.executeJavaScript(`(async () => {
    try {
      const workspace = document.querySelector('[data-translate-workspace]').getBoundingClientRect();
      const divider = document.querySelector('[data-split-divider]');
      const rect = divider.getBoundingClientRect();
      divider.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }));
      await new Promise(resolve => setTimeout(resolve, 30));
      divider.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: rect.left + rect.width / 2, clientY: workspace.top + workspace.height * 0.45 }));
      await new Promise(resolve => setTimeout(resolve, 30));
      divider.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: rect.left + rect.width / 2, clientY: workspace.top + workspace.height * 0.45 }));
      return 'ok';
    } catch (error) {
      return String(error?.stack || error);
    }
  })()`);
  assert.equal(dragDispatch, 'ok', `Không phát được PointerEvent: ${dragDispatch}`);
  await wait(100);
  const dragged = await main.webContents.executeJavaScript(`(() => ({
    value: Number(document.querySelector('[data-split-divider]')?.getAttribute('aria-valuenow')),
    saved: Number(localStorage.getItem('convert_source_split_mobile')),
    sourceHeight: document.querySelector('[data-source-pane]')?.getBoundingClientRect().height || 0,
  }))()`);
  assert.equal(dragged.value >= 43 && dragged.value <= 47, true, `Kéo divider không đạt khoảng 45%: ${JSON.stringify(dragged)}`);
  assert.equal(dragged.saved, dragged.value, 'Tỷ lệ kéo chưa được lưu');
  assert.equal(dragged.sourceHeight >= 140, true, 'Vùng nguồn thấp hơn 140px sau khi kéo');

  main.webContents.reload();
  await waitFor(() => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-translate-workspace]'))`));
  await wait(150);
  await selectTab('translate');
  const restored = await main.webContents.executeJavaScript(`Number(document.querySelector('[data-split-divider]')?.getAttribute('aria-valuenow'))`);
  assert.equal(restored, dragged.value, 'Tỷ lệ nguồn không được khôi phục sau reload');

  await main.webContents.executeJavaScript(`document.querySelector('[data-split-divider]')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
  await wait(80);
  const reset = await main.webContents.executeJavaScript(`(() => ({
    value: Number(document.querySelector('[data-split-divider]')?.getAttribute('aria-valuenow')),
    saved: Number(localStorage.getItem('convert_source_split_mobile')),
  }))()`);
  assert.deepEqual(reset, { value: 50, saved: 50 });

  const readingModeEnabled = await main.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('button[aria-label="Toàn màn hình đọc"]');
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(readingModeEnabled, true, 'Không tìm thấy nút Toàn màn hình đọc');
  await wait(80);
  const savedReadingMode = await main.webContents.executeJavaScript(`(() => ({
    saved: localStorage.getItem('convert_translate_reading_mode'),
    sourceHidden: !document.querySelector('[data-source-pane]'),
    exitButton: Boolean(document.querySelector('button[aria-label="Hiện ô nhập tiếng Trung"]')),
  }))()`);
  assert.deepEqual(savedReadingMode, { saved: 'true', sourceHidden: true, exitButton: true });

  main.webContents.reload();
  await waitFor(() => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-translate-workspace]'))`));
  await wait(150);
  await selectTab('translate');
  const restoredReadingMode = await main.webContents.executeJavaScript(`(() => ({
    saved: localStorage.getItem('convert_translate_reading_mode'),
    sourceHidden: !document.querySelector('[data-source-pane]'),
    exitButton: Boolean(document.querySelector('button[aria-label="Hiện ô nhập tiếng Trung"]')),
  }))()`);
  assert.deepEqual(restoredReadingMode, { saved: 'true', sourceHidden: true, exitButton: true }, 'Chế độ toàn màn hình đọc không được khôi phục sau reload');

  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Hiện ô nhập tiếng Trung"]')?.click()`);
  await wait(80);
  const readingModeDisabled = await main.webContents.executeJavaScript(`(() => ({
    saved: localStorage.getItem('convert_translate_reading_mode'),
    sourceVisible: Boolean(document.querySelector('[data-source-pane]')),
  }))()`);
  assert.deepEqual(readingModeDisabled, { saved: 'false', sourceVisible: true });
}

async function auditThemePopoverAnchor() {
  for (const width of [390, 1280]) {
    main.setBounds({ x: 0, y: 0, width, height: 839 });
    main.hide();
    await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
    await wait(140);
    await selectTab('translate');
    const opened = await main.webContents.executeJavaScript(`(() => {
      const button = document.querySelector('button[aria-label="Giao diện"]');
      if (!button) return false;
      if (button.getAttribute('aria-expanded') !== 'true') button.click();
      return true;
    })()`);
    assert.equal(opened, true, `${width}px: không tìm thấy nút Giao diện`);
    await wait(80);
    const geometry = await main.webContents.executeJavaScript(`(() => {
      const frame = document.querySelector('#app-frame')?.getBoundingClientRect();
      const button = document.querySelector('button[aria-label="Giao diện"]')?.getBoundingClientRect();
      const popoverElement = document.querySelector('#theme-popover');
      const popover = popoverElement?.getBoundingClientRect();
      const topElement = popover ? document.elementFromPoint(popover.left + 12, popover.top + 12) : null;
      return frame && button && popover && popoverElement ? {
        rightEdgeDelta: Math.abs(button.right - popover.right),
        contained: popover.left >= frame.left - 1 && popover.right <= frame.right + 1,
        topVisible: Boolean(topElement && popoverElement.contains(topElement)),
      } : null;
    })()`);
    assert.ok(geometry, `${width}px: menu Giao diện không hiển thị`);
    assert.equal(geometry.rightEdgeDelta <= 1, true, `${width}px: menu Giao diện không neo đúng vào nút mở`);
    assert.equal(geometry.contained, true, `${width}px: menu Giao diện tràn khỏi khung ứng dụng`);
    assert.equal(geometry.topVisible, true, `${width}px: phần đầu menu Giao diện bị toolbar che khuất`);
    await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Đóng menu giao diện"]')?.click()`);
    await wait(50);
  }
}

async function auditBatchDisclosure() {
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  await wait(120);
  await selectTab('batch');
  const empty = await main.webContents.executeJavaScript(`(() => {
    const root = document.querySelector('[data-batch-state]');
    return {
      state: root?.getAttribute('data-batch-state'),
      cta: [...root.querySelectorAll('button')].some(button => button.textContent.includes('Chọn tệp để bắt đầu')),
      toolbars: root.querySelectorAll('[data-batch-toolbar]').length,
      search: Boolean(root.querySelector('input[placeholder="Tìm chương..."]')),
    };
  })()`);
  assert.deepEqual(empty, { state: 'empty', cta: true, toolbars: 0, search: false });

  const imported = await main.webContents.executeJavaScript(`(() => {
    const input = document.querySelector('[data-batch-state] input[type="file"]');
    if (!input) return false;
    const content = '第1章 测试章节\\n天地玄黄宇宙洪荒\\n\\n第2章 第二章节\\n日月盈昃辰宿列张';
    const transfer = new DataTransfer();
    transfer.items.add(new File([content], 'ux06-test.txt', { type: 'text/plain' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  assert.equal(imported, true, 'Không thể nhập tệp kiểm thử UX-06');
  await waitFor(() => main.webContents.executeJavaScript(`document.querySelector('[data-batch-state]')?.getAttribute('data-batch-state') === 'ready'`));
  const ready = await main.webContents.executeJavaScript(`(() => {
    const root = document.querySelector('[data-batch-state]');
    return {
      translate: Boolean([...root.querySelectorAll('button')].find(button => button.textContent.includes('Dịch tất cả'))),
      search: Boolean(root.querySelector('input[placeholder="Tìm chương..."]')),
      save: Boolean(root.querySelector('[data-batch-toolbar="settings"]')),
    };
  })()`);
  assert.deepEqual(ready, { translate: true, search: true, save: false });

  await main.webContents.executeJavaScript(`(() => {
    window.__responsiveOriginalWorker = window.Worker;
    window.Worker = class ResponsiveUiWorker {
      postMessage() {}
      terminate() {}
    };
  })()`);
  const translating = await main.webContents.executeJavaScript(`(async () => {
    const translate = [...document.querySelectorAll('[data-batch-state] button')].find(button => button.textContent.includes('Dịch tất cả'));
    translate?.click();
    await new Promise(resolve => setTimeout(resolve, 30));
    [...document.querySelectorAll('[data-batch-state] button')].find(button => button.textContent.includes('Tạm dừng'))?.click();
    await new Promise(resolve => setTimeout(resolve, 30));
    const root = document.querySelector('[data-batch-state]');
    return {
      state: root?.getAttribute('data-batch-state'),
      resume: Boolean([...root.querySelectorAll('button')].find(button => button.textContent.includes('Tiếp tục'))),
      stop: Boolean([...root.querySelectorAll('button')].find(button => button.textContent.trim() === 'Dừng')),
      search: Boolean(root.querySelector('input[placeholder="Tìm chương..."]')),
      save: Boolean(root.querySelector('[data-batch-toolbar="settings"]')),
    };
  })()`);
  assert.deepEqual(translating, { state: 'translating', resume: true, stop: true, search: false, save: false });
  await main.webContents.executeJavaScript(`[...document.querySelectorAll('[data-batch-state] button')].find(button => button.textContent.trim() === 'Dừng')?.click()`);
  await main.webContents.executeJavaScript(`window.Worker = window.__responsiveOriginalWorker; true`);
}

async function auditSettingsAccessibility() {
  await selectTab('settings');
  return main.webContents.executeJavaScript(`(() => [...document.querySelectorAll('main > div:not(.hidden) input[type="checkbox"]')].map(input => {
    const label = input.labels?.[0];
    const descriptionId = input.getAttribute('aria-describedby');
    return {
      id: input.id,
      name: label?.textContent?.trim() || '',
      descriptionExists: Boolean(descriptionId && document.getElementById(descriptionId)),
      borderRadius: getComputedStyle(input).borderRadius,
    };
  }))()`);
}

async function auditViewModeMenu() {
  main.setBounds({ x: 0, y: 0, width: 360, height: 839 });
  main.hide();
  await wait(120);
  await selectTab('translate');
  for (const { mode, label } of [
    { mode: 'hanviet', label: 'Hán Việt' },
    { mode: 'parallel', label: 'Song song' },
    { mode: 'vietphrase', label: 'Vietphrase' },
  ]) {
    const opened = await main.webContents.executeJavaScript(`(() => {
      const trigger = document.querySelector('button[aria-haspopup="listbox"]');
      trigger?.click();
      return Boolean(trigger);
    })()`);
    assert.equal(opened, true, 'Thiếu nút chọn chế độ bản dịch');
    await wait(80);
    const menu = await main.webContents.executeJavaScript(`(() => {
      const listbox = document.querySelector('[role="listbox"][aria-label="Chế độ bản dịch"]');
      if (!listbox) return null;
      const rect = listbox.getBoundingClientRect();
      return {
        insideViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
        options: [...listbox.querySelectorAll('[role="option"]')].map(option => ({ text: option.textContent.trim(), height: option.getBoundingClientRect().height })),
      };
    })()`);
    assert.ok(menu, 'Menu chế độ bản dịch không mở');
    assert.equal(menu.insideViewport, true, 'Menu chế độ bản dịch vượt viewport 360px');
    assert.equal(menu.options.length, 3, 'Menu chế độ bản dịch phải có đúng ba lựa chọn');
    assert.equal(menu.options.every(option => option.height >= 44), true, `Lựa chọn chế độ nhỏ hơn 44px: ${JSON.stringify(menu.options)}`);
    const selected = await main.webContents.executeJavaScript(`(() => {
      const option = document.querySelector(${JSON.stringify(`[role="option"][data-translation-mode="${mode}"]`)});
      option?.click();
      return Boolean(option);
    })()`);
    assert.equal(selected, true, `Không chọn được chế độ ${label}`);
    await wait(80);
    const currentName = await main.webContents.executeJavaScript(`document.querySelector('button[aria-haspopup="listbox"]')?.getAttribute('aria-label') || ''`);
    assert.match(currentName, new RegExp(label), `Nút chế độ không cập nhật thành ${label}`);
  }
}

async function auditPrimaryNavigation() {
  await main.webContents.executeJavaScript(`(() => {
    localStorage.setItem('hermes.desktopSidebarCollapsed', 'false');
    localStorage.setItem('hermes.desktopSidebarWidth', '224');
  })()`);
  main.webContents.reload();
  await waitFor(() => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-primary-navigation="mobile"]'))`));
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(120);
  await selectTab('translate');
  const mobile = await main.webContents.executeJavaScript(`(() => {
    const navigation = document.querySelector('[data-primary-navigation="mobile"]');
    const desktop = document.querySelector('[data-primary-navigation="desktop"]');
    const menu = document.querySelector('button[aria-label="Mở menu"]');
    const rect = navigation.getBoundingClientRect();
    return {
      display: getComputedStyle(navigation).display,
      desktopDisplay: getComputedStyle(desktop).display,
      menuDisplay: getComputedStyle(menu).display,
      inside: rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight + 1,
      items: [...navigation.querySelectorAll('button')].map(button => ({
        label: button.getAttribute('aria-label'), current: button.getAttribute('aria-current'),
        width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height,
      })),
    };
  })()`);
  assert.equal(mobile.display, 'flex', 'Bottom navigation không hiển thị ở mobile');
  assert.equal(mobile.desktopDisplay, 'none', 'Desktop rail vẫn hiển thị ở mobile');
  assert.notEqual(mobile.menuDisplay, 'none', 'Menu phụ không truy cập được ở mobile');
  assert.equal(mobile.inside, true, 'Bottom navigation vượt viewport mobile');
  assert.deepEqual(mobile.items.map(item => item.label), ['Dịch nhanh', 'Dịch nhiều chương', 'Thư viện', 'Từ điển']);
  assert.equal(mobile.items.every(item => item.width >= 40 && item.height >= 56), true, `Vùng chạm bottom navigation quá nhỏ: ${JSON.stringify(mobile.items)}`);
  assert.equal(mobile.items.filter(item => item.current === 'page').length, 1, 'Mobile phải có đúng một mục đang chọn');

  for (const tab of ['batch', 'library', 'dictionary']) {
    await selectTab(tab);
    const active = await main.webContents.executeJavaScript(`(() => ({
      current: document.querySelector('[data-primary-navigation="mobile"] button[aria-current="page"]')?.getAttribute('data-nav-tab'),
      title: document.querySelector('[data-mobile-section-title]')?.textContent?.trim(),
    }))()`);
    assert.deepEqual(active, { current: tab, title: tabLabels[tab] }, `Bottom navigation không chuyển đúng sang ${tab}`);
  }

  allowWindowVisible = true;
  main.show();
  main.focus();
  await wait(80);
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Mở menu"]')?.click()`);
  await wait(80);
  const drawer = await main.webContents.executeJavaScript(`(() => {
    const overlay = document.querySelector('[data-navigation-overlay]');
    const visible = element => { const rect = element.getBoundingClientRect(); return getComputedStyle(element).display !== 'none' && rect.width > 0 && rect.height > 0; };
    return {
      label: overlay?.querySelector('[role="navigation"]')?.getAttribute('aria-label'),
      visiblePrimary: [...overlay.querySelectorAll('[data-primary-drawer-nav] button')].filter(visible).length,
      settings: [...overlay.querySelectorAll('button')].some(button => visible(button) && button.getAttribute('aria-label') === 'Cài đặt'),
    };
  })()`);
  assert.deepEqual(drawer, { label: 'Menu phụ', visiblePrimary: 0, settings: true });
  await main.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await waitFor(() => main.webContents.executeJavaScript(`!document.querySelector('[data-navigation-overlay]') && document.activeElement === document.querySelector('[data-drawer-trigger]')`));
  main.setBounds({ x: 0, y: 0, width: 1280, height: 839 });
  main.focus();
  await main.webContents.executeJavaScript(`(() => {
    const style = document.createElement('style');
    style.dataset.desktopNavigationTest = 'true';
    style.textContent = '';
    document.head.append(style);
  })()`);
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(140);
  const desktop = await main.webContents.executeJavaScript(`(() => {
    const navigation = document.querySelector('[data-primary-navigation="desktop"]');
    const mobile = document.querySelector('[data-primary-navigation="mobile"]');
    const menu = document.querySelector('button[aria-label="Mở menu"]');
    const frame = document.querySelector('#app-frame').getBoundingClientRect();
    const rect = navigation.getBoundingClientRect();
    return {
      innerWidth,
      frameWidth: frame.width,
      navigationWidth: rect.width,
      display: getComputedStyle(navigation).display,
      mobileDisplay: getComputedStyle(mobile).display,
      menuDisplay: getComputedStyle(menu).display,
      inside: rect.left >= frame.left && rect.right <= frame.right && rect.top >= frame.top && rect.bottom <= frame.bottom,
      items: [...navigation.querySelectorAll('[data-nav-tab]')].map(button => ({ label: button.getAttribute('aria-label'), width: button.offsetWidth, height: button.offsetHeight })),
      utilities: navigation.querySelectorAll('.desktop-sidebar-utility').length,
      metrics: navigation.querySelectorAll('[data-reading-metric]').length,
      resizer: navigation.querySelector('[role="separator"]')?.getAttribute('aria-valuenow'),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.equal(desktop.display, 'flex', `Navigation rail không hiển thị ở desktop: ${JSON.stringify(desktop)}`);
  assert.equal(desktop.mobileDisplay, 'none', 'Bottom navigation vẫn hiển thị ở desktop');
  assert.equal(desktop.menuDisplay, 'none', 'Hamburger menu phải ẩn khi desktop có rail');
  assert.equal(desktop.inside && !desktop.overflow, true, 'Navigation rail gây tràn desktop');
  assert.deepEqual(desktop.items.map(item => item.label), ['Dịch nhanh', 'Dịch nhiều chương', 'Thư viện', 'Từ điển', 'Cài đặt']);
  assert.equal(desktop.items.every(item => item.width >= 40 && item.height >= 44), true, `Vùng chạm desktop rail quá nhỏ: ${JSON.stringify(desktop.items)}`);
  assert.deepEqual({ utilities: desktop.utilities, metrics: desktop.metrics, resizer: desktop.resizer }, { utilities: 4, metrics: 3, resizer: '224' });
  const desktopActive = await main.webContents.executeJavaScript(`document.querySelector('[data-primary-navigation="desktop"] button[aria-current="page"]')?.getAttribute('data-nav-tab')`);
  assert.equal(desktopActive, 'dictionary', 'Desktop rail không đồng bộ mục đang chọn từ mobile');

  await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-collapse').click()`);
  await wait(800);
  const collapsedState = await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-desktop').classList.contains('is-collapsed')`);
  const collapsedWidth = await main.webContents.executeJavaScript(`Math.round(document.querySelector('.primary-navigation-desktop').getBoundingClientRect().width)`);
  const collapsedTools = await main.webContents.executeJavaScript(`Boolean(document.querySelector('.primary-navigation-desktop .desktop-sidebar-tools'))`);
  const collapsed = { collapsed: collapsedState, width: collapsedWidth, tools: collapsedTools };
  assert.deepEqual(collapsed, { collapsed: true, width: 72, tools: false });

  await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-brand-button').click()`);
  await wait(800);
  await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-resizer').focus()`);
  await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-resizer').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))`);
  await wait(800);
  const expandedCollapsed = await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-desktop').classList.contains('is-collapsed')`);
  const expandedWidth = await main.webContents.executeJavaScript(`Math.round(document.querySelector('.primary-navigation-desktop').getBoundingClientRect().width)`);
  const expandedValue = await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-resizer').getAttribute('aria-valuenow')`);
  const expanded = { collapsed: expandedCollapsed, width: expandedWidth, value: expandedValue };
  assert.deepEqual(expanded, { collapsed: false, width: 320, value: '320' });

  await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-resizer').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))`);
  await wait(80);
  main.webContents.reload();
  await waitFor(() => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('.primary-navigation-desktop.is-collapsed'))`));
  const persistedWidth = await main.webContents.executeJavaScript(`Math.round(document.querySelector('.primary-navigation-desktop').getBoundingClientRect().width)`);
  const persistedCollapsed = await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-desktop').classList.contains('is-collapsed')`);
  const persisted = { width: persistedWidth, collapsed: persistedCollapsed };
  assert.deepEqual(persisted, { width: 72, collapsed: true });
  await main.webContents.executeJavaScript(`document.querySelector('.primary-navigation-brand-button').click()`);
  await wait(220);

  await main.webContents.executeJavaScript(`document.querySelector('style[data-desktop-navigation-test]')?.remove()`);
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  allowWindowVisible = false;
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(120);
  await selectTab('translate');
}

async function auditCompactDrawer() {
  main.setBounds({ x: 0, y: 0, width: 360, height: 640 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(120);
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Mở menu"]')?.click()`);
  await wait(120);
  const drawer = await main.webContents.executeJavaScript(`(() => {
    const overlay = document.querySelector('[data-navigation-overlay]');
    const panel = overlay?.querySelector('.studio-drawer');
    const footer = overlay?.querySelector('[data-drawer-footer]');
    const metrics = [...(overlay?.querySelectorAll('[data-reading-metric]') || [])];
    const utilityButtons = [...(overlay?.querySelectorAll('[data-drawer-utilities] button') || [])];
    const rect = panel?.getBoundingClientRect();
    const footerRect = footer?.getBoundingClientRect();
    return {
      viewport: { width: innerWidth, height: innerHeight },
      panelInside: Boolean(rect && rect.top >= 0 && rect.bottom <= innerHeight + 1),
      footerInside: Boolean(rect && footerRect && footerRect.top >= rect.top && footerRect.bottom <= rect.bottom + 1),
      metricCount: metrics.length,
      metricRows: new Set(metrics.map(metric => Math.round(metric.getBoundingClientRect().top))).size,
      utilities: utilityButtons.map(button => ({
        label: button.getAttribute('aria-label'),
        text: button.textContent.trim(),
        height: button.getBoundingClientRect().height,
        bottom: button.getBoundingClientRect().bottom,
      })),
      accountStatus: Boolean(overlay?.querySelector('[data-drawer-account] [data-account-status], [data-drawer-account] [class*="rounded-2xl"]')),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.equal(drawer.panelInside && drawer.footerInside && !drawer.overflow, true, `Drawer vượt khung 360×640: ${JSON.stringify(drawer)}`);
  assert.equal(drawer.metricCount, 3, 'Thống kê thu gọn phải có đúng một hàng 3 chỉ số');
  assert.equal(drawer.metricRows, 1, 'Thống kê mặc định vẫn chiếm nhiều hơn một hàng');
  assert.deepEqual(drawer.utilities.map(item => item.text), ['', '', '', ''], 'Tiện ích phải giữ dạng icon-only');
  assert.deepEqual(drawer.utilities.map(item => item.label), ['Thông báo', 'Cài đặt', 'Tìm kiếm', 'API keys']);
  assert.equal(drawer.utilities.every(item => item.height >= 44 && item.bottom <= drawer.viewport.height + 1), true, `Tiện ích drawer bị cắt hoặc quá nhỏ: ${JSON.stringify(drawer.utilities)}`);
  assert.equal(drawer.accountStatus, true, 'Trạng thái tài khoản không hiển thị thành một hàng');

  await main.webContents.executeJavaScript(`document.querySelector('[data-drawer-utilities] button[aria-label="Tìm kiếm"]')?.click()`);
  await wait(80);
  const searchInside = await main.webContents.executeJavaScript(`(() => {
    const panel = document.querySelector('#drawer-search-panel');
    if (!panel) return false;
    const rect = panel.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
  })()`);
  assert.equal(searchInside, true, 'Bảng tìm kiếm drawer bị cắt ở 360×640');
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Đóng menu"]')?.click()`);
  await wait(80);
}

async function auditDictionaryMobile() {
  main.setBounds({ x: 0, y: 0, width: 360, height: 640 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(120);
  await selectTab('dictionary');
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-dictionary-toolbar]') && document.querySelector('[data-dictionary-row]'))`));
  const layout = await main.webContents.executeJavaScript(`(() => {
    const rect = selector => {
      const element = document.querySelector(selector); if (!element) return null;
      const value = element.getBoundingClientRect();
      return { left: value.left, right: value.right, top: value.top, bottom: value.bottom, width: value.width, height: value.height };
    };
    const frame = rect('#app-frame');
    const tabs = rect('[data-dictionary-tabs]');
    const toolbar = rect('[data-dictionary-toolbar]');
    const pager = document.querySelector('[data-dictionary-pagination]');
    const row = document.querySelector('[data-dictionary-row]');
    const source = row?.querySelector('.dictionary-row-source')?.getBoundingClientRect();
    const meaning = row?.querySelector('.dictionary-row-meaning')?.getBoundingClientRect();
    const action = row?.querySelector('[data-dictionary-row-menu] > button')?.getBoundingClientRect();
    const selectedTab = document.querySelector('[data-dictionary-tabs] [aria-selected="true"]')?.getBoundingClientRect();
    return {
      frame, tabs, toolbar,
      headerExists: Boolean(document.querySelector('[data-dictionary-header]')),
      controlHeight: tabs && toolbar ? toolbar.bottom - tabs.top : Infinity,
      toolbarActions: [...document.querySelectorAll('[data-dictionary-toolbar] > button, [data-dictionary-toolbar] > [data-dictionary-management] > button')].map(button => button.getAttribute('aria-label')),
      tabCount: document.querySelectorAll('[data-dictionary-tabs] [role="tab"]').length,
      selectedTabInside: Boolean(selectedTab && tabs && selectedTab.left >= tabs.left && selectedTab.right <= tabs.right),
      stickySearch: getComputedStyle(document.querySelector('[data-dictionary-toolbar]')).position,
      pager: rect('[data-dictionary-pagination]'),
      pagerOverflow: pager.scrollWidth > pager.clientWidth,
      pagerRows: new Set([...pager.children].map(element => Math.round(element.getBoundingClientRect().top))).size,
      currentPage: pager.querySelector('input[aria-label="Đến trang"]')?.value,
      currentPageWidth: pager.querySelector('input[aria-label="Đến trang"]')?.getBoundingClientRect().width,
      totalPagesText: pager.querySelector('[data-dictionary-total-pages]')?.textContent?.trim(),
      row: rect('[data-dictionary-row]'),
      rowDisplay: getComputedStyle(row).display,
      checkboxDisplay: getComputedStyle(row.querySelector('.dictionary-row-select')).display,
      twoLines: Boolean(source && meaning && meaning.top >= source.bottom - 1),
      actionSize: action && { width: action.width, height: action.height },
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.equal(layout.headerExists, false, 'Hàng tiêu đề Từ điển vẫn còn hiển thị');
  assert.equal(layout.controlHeight <= 100, true, `Tab và toolbar cao quá 100px: ${JSON.stringify(layout)}`);
  assert.equal(layout.tabs.height <= 44 && layout.toolbar.height <= 54, true, `Tab hoặc toolbar quá cao: ${JSON.stringify(layout)}`);
  assert.deepEqual(layout.toolbarActions, ['Lọc và sắp xếp', 'Thêm mục từ điển', 'Quản lý từ điển'], 'Thứ tự thao tác toolbar chưa đúng');
  assert.equal(layout.tabCount, 11, 'Thiếu tab loại từ điển trên mobile');
  assert.equal(layout.selectedTabInside, true, 'Tab đang chọn không nằm trong vùng nhìn thấy');
  assert.equal(layout.stickySearch, 'sticky', 'Ô tìm kiếm mobile không sticky');
  assert.equal(layout.pager.height <= 48 && !layout.pagerOverflow && layout.pagerRows === 1, true, `Phân trang mobile chưa gọn một hàng: ${JSON.stringify(layout.pager)}`);
  assert.equal(layout.currentPage, '1', 'Ô trang hiện tại không hiển thị chính xác');
  assert.equal(layout.currentPageWidth >= 48, true, `Ô trang hiện tại quá hẹp: ${layout.currentPageWidth}px`);
  assert.match(layout.totalPagesText || '', /^\/ [\d.]+$/, `Tổng số trang không hiển thị đầy đủ: ${layout.totalPagesText}`);
  assert.equal(layout.rowDisplay === 'grid' && layout.checkboxDisplay === 'none' && layout.twoLines, true, `Dòng từ điển mobile chưa đúng bố cục hai dòng: ${JSON.stringify(layout)}`);
  assert.equal(layout.actionSize.width >= 40 && layout.actionSize.height >= 40, true, 'Nút thao tác dòng từ điển quá nhỏ');
  assert.equal(layout.overflow, false, 'Màn Từ điển gây tràn ngang');

  for (const label of ['Vietphrase', 'Name chính', 'Name phụ', 'Phiên âm Hán Việt']) {
    const selected = await main.webContents.executeJavaScript(`(() => {
      const tab = [...document.querySelectorAll('[data-dictionary-tabs] [role="tab"]')].find(element => element.textContent.trim() === ${JSON.stringify(label)});
      tab?.click();
      return Boolean(tab);
    })()`);
    assert.equal(selected, true, `Không tìm thấy tab ${label}`);
    await wait(40);
    await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Thêm mục từ điển"]')?.click()`);
    await wait(40);
    const dialog = await main.webContents.executeJavaScript(`(() => {
      const panel = document.querySelector('[role="dialog"][aria-labelledby="dictionary-add-title"]');
      return panel ? {
        title: panel.querySelector('#dictionary-add-title')?.textContent?.replace(/\\s+/g, ' ').trim(),
        save: [...panel.querySelectorAll('button')].find(button => button.textContent.includes('Lưu vào'))?.textContent?.replace(/\\s+/g, ' ').trim(),
        placeholder: document.querySelector('[data-dictionary-toolbar] input[type="search"]')?.getAttribute('placeholder'),
        fieldPlaceholders: [...panel.querySelectorAll('input[type="text"]')].map(input => input.getAttribute('placeholder')),
        hasExampleText: /Ví dụ:|\\(vd:/.test(panel.textContent),
      } : null;
    })()`);
    assert.deepEqual(dialog, {
      title: `Thêm mục mới vào ${label}`,
      save: `Lưu vào ${label}`,
      placeholder: `Tìm trong ${label}...`,
      fieldPlaceholders: [null, null],
      hasExampleText: false,
    }, `Nhãn cửa sổ chưa đồng nhất với tab ${label}`);
    await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Đóng cửa sổ thêm mục"]')?.click()`);
    await wait(30);
  }
  await main.webContents.executeJavaScript(`[
    ...document.querySelectorAll('[data-dictionary-tabs] [role="tab"]')
  ].find(element => element.textContent.trim() === 'Vietphrase')?.click()`);
  await wait(40);

  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Lọc và sắp xếp"]')?.click()`);
  await wait(80);
  const sheet = await main.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('#app-frame').getBoundingClientRect();
    const overlay = document.querySelector('[data-dictionary-filter-sheet]').getBoundingClientRect();
    const dialog = document.querySelector('[data-dictionary-filter-sheet] [role="dialog"]').getBoundingClientRect();
    return {
      inside: overlay.left >= frame.left && overlay.right <= frame.right && overlay.top >= frame.top && overlay.bottom <= frame.bottom,
      dialogInside: dialog.left >= overlay.left && dialog.right <= overlay.right && dialog.top >= overlay.top && dialog.bottom <= overlay.bottom,
      selects: document.querySelectorAll('[data-dictionary-filter-sheet] select').length,
    };
  })()`);
  assert.equal(sheet.inside && sheet.dialogInside && sheet.selects >= 2, true, `Bottom sheet bộ lọc bị tràn: ${JSON.stringify(sheet)}`);
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Đóng bộ lọc"]')?.click()`);
  await wait(50);

  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Quản lý từ điển"]')?.click()`);
  await wait(50);
  const management = await main.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('#app-frame').getBoundingClientRect();
    const menu = document.querySelector('[role="menu"][aria-label="Quản lý từ điển"]');
    const rect = menu.getBoundingClientRect();
    return { inside: rect.left >= frame.left && rect.right <= frame.right && rect.top >= frame.top && rect.bottom <= frame.bottom, items: [...menu.querySelectorAll('[role="menuitem"]')].map(item => item.textContent.trim()) };
  })()`);
  assert.equal(management.inside, true, 'Menu quản lý từ điển bị tràn khung mobile');
  assert.equal(management.items.some(item => item.includes('Nhập TXT')) && management.items.some(item => item.includes('Xuất bản sao lưu')) && management.items.some(item => item.includes('Đặt lại từ điển')), true, 'Menu quản lý thiếu nhập, xuất hoặc đặt lại');
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Quản lý từ điển"]')?.click()`);

  await main.webContents.executeJavaScript(`document.querySelector('[data-dictionary-row-menu] > button')?.click()`);
  await wait(50);
  const rowActions = await main.webContents.executeJavaScript(`[...document.querySelectorAll('[data-dictionary-row-menu] [role="menuitem"]')].map(item => item.textContent.trim())`);
  assert.equal(rowActions.includes('Chỉnh sửa') && rowActions.includes('Xóa mục'), true, 'Menu thao tác dòng thiếu sửa hoặc xóa');
  await main.webContents.executeJavaScript(`document.querySelector('[data-dictionary-row-menu] > button')?.click()`);

  main.setBounds({ x: 0, y: 0, width: 1000, height: 800 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(120);
  const desktopToolbar = await main.webContents.executeJavaScript(`(() => {
    const toolbar = document.querySelector('[data-dictionary-toolbar]');
    const rect = toolbar.getBoundingClientRect();
    return {
      headerExists: Boolean(document.querySelector('[data-dictionary-header]')),
      display: getComputedStyle(toolbar).display,
      inside: rect.left >= 0 && rect.right <= innerWidth && toolbar.scrollWidth <= toolbar.clientWidth,
      actions: [...toolbar.querySelectorAll(':scope > button, :scope > [data-dictionary-management] > button')].map(button => button.getAttribute('aria-label')),
    };
  })()`);
  assert.deepEqual(desktopToolbar, {
    headerExists: false,
    display: 'flex',
    inside: true,
    actions: ['Lọc và sắp xếp', 'Thêm mục từ điển', 'Quản lý từ điển'],
  }, 'Toolbar Từ điển desktop chưa dùng bố cục thống nhất');

  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Quản lý từ điển"]')?.click()`);
  await wait(50);
  const desktopManagement = await main.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('#app-frame').getBoundingClientRect();
    const menu = document.querySelector('[role="menu"][aria-label="Quản lý từ điển"]');
    const rect = menu.getBoundingClientRect();
    return rect.left >= frame.left && rect.right <= frame.right && rect.top >= frame.top && rect.bottom <= frame.bottom;
  })()`);
  assert.equal(desktopManagement, true, 'Menu quản lý bị tràn trên desktop');
  await main.webContents.executeJavaScript(`document.querySelector('button[aria-label="Quản lý từ điển"]')?.click()`);
}

async function auditDesignPrimitives() {
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(100);

  await selectTab('translate');
  const translateEmpty = await main.webContents.executeJavaScript(`(() => {
    const empty = document.querySelector('.ui-empty-state');
    return empty ? {
      title: empty.querySelector('.ui-empty-state-title')?.textContent?.trim(),
      buttons: [...empty.querySelectorAll('.ui-button')].map(button => ({ text: button.textContent.trim(), height: button.getBoundingClientRect().height })),
    } : null;
  })()`);
  assert.ok(translateEmpty, 'Dá»‹ch nhanh chÆ°a dÃ¹ng EmptyState primitive');
  assert.equal(translateEmpty.buttons.length, 2, 'Empty state Dá»‹ch nhanh pháº£i cÃ³ hai hÃ nh Ä‘á»™ng');
  assert.equal(translateEmpty.buttons.every(button => button.height >= 44), true, `Button empty state Dá»‹ch nhanh nhá» hÆ¡n 44px: ${JSON.stringify(translateEmpty.buttons)}`);

  await selectTab('batch');
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-batch-state]'))`));
  const batchEmpty = await main.webContents.executeJavaScript(`(() => {
    const empty = document.querySelector('[data-batch-state] .ui-empty-state');
    const button = empty?.querySelector('.ui-button');
    return empty && button ? { title: empty.querySelector('.ui-empty-state-title')?.textContent?.trim(), height: button.getBoundingClientRect().height } : null;
  })()`);
  assert.ok(batchEmpty, 'Dá»‹ch nhiá»u chÆ°Æ¡ng chÆ°a dÃ¹ng EmptyState/Button primitive');
  assert.equal(batchEmpty.height >= 44, true, 'Button nháº­p tá»‡p Batch nhá» hÆ¡n 44px');

  await selectTab('settings');
  await waitFor(() => main.webContents.executeJavaScript(`document.querySelectorAll('.ui-panel').length === 3`));
  const settings = await main.webContents.executeJavaScript(`(() => ({
    panels: document.querySelectorAll('.ui-panel').length,
    selects: document.querySelectorAll('.ui-select').length,
    buttons: document.querySelectorAll('.ui-button').length,
    toggles: [...document.querySelectorAll('.ui-toggle')].map(toggle => ({
      role: toggle.getAttribute('role'),
      tabIndex: toggle.tabIndex,
      checked: toggle.checked,
      width: toggle.getBoundingClientRect().width,
      height: toggle.getBoundingClientRect().height,
      radius: getComputedStyle(toggle).borderRadius,
    })),
  }))()`);
  assert.equal(settings.panels, 3, 'CÃ i Ä‘áº·t pháº£i dÃ¹ng ba Panel primitive');
  assert.equal(settings.selects, 2, 'CÃ i Ä‘áº·t pháº£i dÃ¹ng hai Select primitive');
  assert.equal(settings.buttons >= 4, true, 'CÃ i Ä‘áº·t chÆ°a dÃ¹ng Button primitive cho cÃ¡c thao tÃ¡c chá»‰nh');
  assert.equal(settings.toggles.length, 2, 'CÃ i Ä‘áº·t pháº£i dÃ¹ng hai Toggle primitive');
  assert.equal(settings.toggles.every(toggle => toggle.role === 'switch' && toggle.tabIndex === 0 && toggle.width === 40 && toggle.height === 24 && toggle.radius !== '50%'), true, `Toggle khÃ´ng Ä‘á»“ng nháº¥t: ${JSON.stringify(settings.toggles)}`);

  const initialToggle = settings.toggles[0].checked;
  await main.webContents.executeJavaScript(`document.querySelector('.ui-toggle')?.click()`);
  await wait(60);
  const toggled = await main.webContents.executeJavaScript(`document.querySelector('.ui-toggle')?.checked`);
  assert.equal(toggled, !initialToggle, 'Toggle khÃ´ng thay Ä‘á»•i tráº¡ng thÃ¡i native');
  await main.webContents.executeJavaScript(`document.querySelector('.ui-toggle')?.click()`);
  await wait(60);

  await selectTab('library');
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('.ui-toolbar[role="toolbar"]'))`));
  const toolbar = await main.webContents.executeJavaScript(`(() => {
    const element = document.querySelector('.ui-toolbar[role="toolbar"]');
    return {
      inside: element.scrollWidth <= element.clientWidth + 1 && document.documentElement.scrollWidth === document.documentElement.clientWidth,
      icons: [...element.querySelectorAll('.ui-icon-button')].map(button => ({ width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height })),
    };
  })()`);
  assert.equal(toolbar.inside, true, 'Toolbar primitive ThÆ° viá»‡n vÆ°á»£t viewport');
  assert.equal(toolbar.icons.length, 2, 'Toolbar ThÆ° viá»‡n pháº£i cÃ³ hai IconButton primitive');
  assert.equal(toolbar.icons.every(icon => icon.width >= 40 && icon.height >= 40), true, `IconButton ThÆ° viá»‡n nhá» hÆ¡n 40px: ${JSON.stringify(toolbar.icons)}`);
}

async function auditLibraryResponsive() {
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(120);
  await selectTab('library');
  await waitFor(() => main.webContents.executeJavaScript(`document.querySelectorAll('[data-novel-grid] > *').length === 1`));
  await main.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const request = indexedDB.open('ConvertAppDB', 4);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('app_store', 'readwrite');
      const store = transaction.objectStore('app_store');
      const read = store.get('library');
      read.onsuccess = () => {
        const library = read.result || { novelsList: [], savedChapters: [] };
        const book = library.novelsList[0];
        if (!book) { reject(new Error('Missing reader fixture book')); return; }
        store.put({ ...library, savedChapters: [{ id: 'ux13-reader-chapter', novelId: book.id, novelTitle: book.title, title: 'Chương kiểm thử reader', originalText: 'Nội dung kiểm thử giao diện đọc truyện trên khung mobile.', vietphraseText: 'Nội dung kiểm thử giao diện đọc truyện trên khung mobile.', savedAt: Date.now() }] }, 'library');
      };
      transaction.oncomplete = () => { db.close(); resolve(true); };
      transaction.onerror = transaction.onabort = () => { const error = transaction.error; db.close(); reject(error); };
    };
  })`);
  main.webContents.reload();
  await waitFor(() => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-translate-toolbar]'))`));
  await selectTab('library');
  await waitFor(() => main.webContents.executeJavaScript(`document.querySelectorAll('[data-novel-grid] > *').length === 1`));

  main.setBounds({ x: 0, y: 0, width: 1280, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(100);
  const mobileFrameEnabled = await main.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('header [data-display-mode-toggle]');
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(mobileFrameEnabled, true, 'KhÃ´ng báº­t Ä‘Æ°á»£c khung Ä‘iá»‡n thoáº¡i Ä‘á»ƒ kiá»ƒm tra reader');
  await wait(120);
  await main.webContents.executeJavaScript(`document.querySelector('[data-novel-grid] > *')?.click()`);
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-library-reader-open]'))`));
  await main.webContents.executeJavaScript(`document.querySelector('[data-library-reader-open]')?.click()`);
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('.library-reader'))`));
  const readerFrame = await main.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('#app-frame').getBoundingClientRect();
    const reader = document.querySelector('.library-reader').getBoundingClientRect();
    return {
      frame: { left: frame.left, top: frame.top, right: frame.right, bottom: frame.bottom, width: frame.width, height: frame.height },
      reader: { left: reader.left, top: reader.top, right: reader.right, bottom: reader.bottom, width: reader.width, height: reader.height },
      position: getComputedStyle(document.querySelector('.library-reader')).position,
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.equal(readerFrame.position, 'absolute', 'Reader pháº£i báº¯t theo app-frame, khÃ´ng pháº£i viewport');
  assert.equal(readerFrame.pageOverflow, false, 'Reader gÃ¢y trÃ n ngang trang');
  assert.equal(
    Math.abs(readerFrame.reader.left - readerFrame.frame.left) <= 1 &&
    Math.abs(readerFrame.reader.top - readerFrame.frame.top) <= 1 &&
    Math.abs(readerFrame.reader.right - readerFrame.frame.right) <= 1 &&
    Math.abs(readerFrame.reader.bottom - readerFrame.frame.bottom) <= 1,
    true,
    `Reader vÆ°á»£t khá»i khung mobile: ${JSON.stringify(readerFrame)}`,
  );
  await main.webContents.executeJavaScript(`document.querySelector('.library-reader [data-reader-close]')?.click()`);
  await waitFor(() => main.webContents.executeJavaScript(`!document.querySelector('.library-reader')`));
  await main.webContents.executeJavaScript(`document.querySelector('[data-library-back-to-list]')?.click()`);
  await waitFor(() => main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-novel-grid]'))`));
  await main.webContents.executeJavaScript(`document.querySelector('header [data-display-mode-toggle]')?.click()`);
  await wait(100);
  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
  await wait(100);

  const single = await main.webContents.executeJavaScript(`(() => {
    const grid = document.querySelector('[data-novel-grid]');
    const card = grid?.firstElementChild;
    const cover = card?.querySelector('[data-book-cover]');
    if (!grid || !card || !cover) return null;
    const gridRect = grid.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const coverRect = cover.getBoundingClientRect();
    return {
      cardRatio: cardRect.width / gridRect.width,
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      cardDisplay: getComputedStyle(card).display,
      cover: { width: coverRect.width, height: coverRect.height },
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.ok(single, 'KhÃ´ng tÃ¬m tháº¥y tháº» truyá»‡n Ä‘á»ƒ kiá»ƒm thá»­ UX-07');
  assert.equal(single.cardRatio >= 0.98, true, `Má»™t truyá»‡n khÃ´ng sá»­ dá»¥ng háº¿t chiá»u rá»™ng mobile: ${single.cardRatio}`);
  assert.deepEqual({ columns: single.columns, display: single.cardDisplay, overflow: single.pageOverflow }, { columns: 1, display: 'grid', overflow: false });
  assert.equal(single.cover.width >= 86 && single.cover.width <= 90 && single.cover.height >= 130 && single.cover.height <= 134, true, `KÃ­ch thÆ°á»›c bÃ¬a mobile khÃ´ng á»•n Ä‘á»‹nh: ${JSON.stringify(single.cover)}`);

  await main.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const request = indexedDB.open('ConvertAppDB', 4);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const now = Date.now();
      const novelsList = Array.from({ length: 20 }, (_, index) => ({
        id: 'ux07-book-' + index,
        title: 'Truyá»‡n kiá»ƒm thá»­ responsive sá»‘ ' + (index + 1),
        author: 'TÃ¡c giáº£ ' + (index + 1),
        genre: index % 2 ? 'Huyá»n huyá»…n' : 'Kiáº¿m hiá»‡p',
        description: 'MÃ´ táº£ dÃ i Ä‘á»ƒ kiá»ƒm tra kháº£ nÄƒng co giÃ£n cá»§a tháº» truyá»‡n.',
        createdAt: now - index,
        updatedAt: now - index,
        isFavorite: index % 3 === 0,
        publicationStatus: index % 2 ? 'ongoing' : 'completed',
      }));
      const transaction = db.transaction('app_store', 'readwrite');
      transaction.objectStore('app_store').put({ novelsList, savedChapters: [] }, 'library');
      transaction.oncomplete = () => { db.close(); resolve(true); };
      transaction.onerror = transaction.onabort = () => { const error = transaction.error; db.close(); reject(error); };
    };
  })`);
  main.webContents.reload();
  await waitFor(() => main && !main.webContents.isLoading() && main.webContents.executeJavaScript(`Boolean(document.querySelector('[data-translate-toolbar]'))`));
  await wait(150);
  await selectTab('library');
  await waitFor(() => main.webContents.executeJavaScript(`document.querySelectorAll('[data-novel-grid] > *').length === 20`));

  for (const width of [360, 390, 448, 560, 768]) {
    main.setBounds({ x: 0, y: 0, width, height: 839 });
    main.hide();
    await main.webContents.executeJavaScript(`window.dispatchEvent(new Event('resize'))`);
    await wait(100);
    const layout = await main.webContents.executeJavaScript(`(() => {
      const grid = document.querySelector('[data-novel-grid]');
      const gridRect = grid.getBoundingClientRect();
      const toolbar = document.querySelector('[data-library-toolbar]');
      const toolbarRect = toolbar.getBoundingClientRect();
      const toolbarControls = [...toolbar.querySelectorAll('button, input')]
        .map(control => control.getBoundingClientRect())
        .filter(rect => rect.width > 0 && rect.height > 0);
      const cards = [...grid.children].map(card => {
        const rect = card.getBoundingClientRect();
        const cover = card.querySelector('[data-book-cover]').getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, display: getComputedStyle(card).display, coverWidth: cover.width, coverHeight: cover.height };
      });
      return {
        count: cards.length,
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        grid: { left: gridRect.left, right: gridRect.right, width: gridRect.width },
        toolbar: {
          height: toolbarRect.height,
          overflow: toolbar.scrollWidth > toolbar.clientWidth + 1,
          controlsInside: toolbarControls.every(rect => rect.left >= toolbarRect.left - 1 && rect.right <= toolbarRect.right + 1),
          centers: toolbarControls.map(rect => Math.round((rect.top + rect.bottom) / 2)),
        },
        cards,
        pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    })()`);
    assert.equal(layout.count, 20, `Thiáº¿u truyá»‡n á»Ÿ ${width}px`);
    assert.equal(layout.pageOverflow, false, `ThÆ° viá»‡n 20 truyá»‡n tráº n ngang á»Ÿ ${width}px`);
    assert.equal(layout.cards.every(card => card.left >= layout.grid.left - 1 && card.right <= layout.grid.right + 1), true, `Tháº» truyá»‡n vÆ°á»£t lÆ°á»›i á»Ÿ ${width}px`);
    assert.equal(layout.toolbar.height <= 61, true, `Library toolbar is taller than one row at ${width}px: ${layout.toolbar.height}px`);
    assert.equal(layout.toolbar.overflow, false, `Library toolbar overflows at ${width}px`);
    assert.equal(layout.toolbar.controlsInside, true, `Library toolbar control escapes its bounds at ${width}px`);
    assert.equal(Math.max(...layout.toolbar.centers) - Math.min(...layout.toolbar.centers) <= 1, true, `Library toolbar controls are not on one row at ${width}px`);
    if (layout.grid.width < 488) {
      assert.equal(layout.columns, 1, `VÃ¹ng ThÆ° viá»‡n háº¹p pháº£i cÃ³ má»™t cá»™t: ${width}px`);
      assert.equal(layout.cards.every(card => card.display === 'grid' && card.width >= layout.grid.width - 1), true, `Tháº» ngang khÃ´ng chiáº¿m háº¿t hÃ ng á»Ÿ ${width}px`);
      assert.equal(layout.cards.every(card => card.coverWidth >= 86 && card.coverWidth <= 90 && card.coverHeight >= 130 && card.coverHeight <= 134), true, `BÃ¬a truyá»‡n mobile sai kÃ­ch thÆ°á»›c á»Ÿ ${width}px`);
    } else {
      assert.equal(layout.columns >= 2, true, `VÃ¹ng ThÆ° viá»‡n rá»™ng pháº£i hiá»‡n tá»« hai cá»™t: ${width}px`);
    }
  }

  main.setBounds({ x: 0, y: 0, width: 390, height: 839 });
  main.hide();
  const toggled = await main.webContents.executeJavaScript(`(() => {
    window.dispatchEvent(new Event('resize'));
    const button = document.querySelector('[data-library-view-toggle]');
    button?.click();
    return Boolean(button);
  })()`);
  assert.equal(toggled, true, 'Thiáº¿u nÃºt chuyá»ƒn dáº¡ng xem ThÆ° viá»‡n');
  await waitFor(() => main.webContents.executeJavaScript(`document.querySelectorAll('.library-list-card').length === 20`));
  const list = await main.webContents.executeJavaScript(`(() => {
    const cards = [...document.querySelectorAll('.library-list-card')];
    return {
      count: cards.length,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      cards: cards.map(card => {
        const rect = card.getBoundingClientRect();
        const cover = card.querySelector('.library-list-cover img').getBoundingClientRect();
        return { display: getComputedStyle(card).display, right: rect.right, coverWidth: cover.width, coverHeight: cover.height };
      }),
    };
  })()`);
  assert.equal(list.count, 20, 'Dáº¡ng danh sÃ¡ch khÃ´ng hiá»ƒn thá»‹ Ä‘á»§ 20 truyá»‡n');
  assert.equal(list.overflow, false, 'Dáº¡ng danh sÃ¡ch ThÆ° viá»‡n tráº n ngang á»Ÿ 390px');
  assert.equal(list.cards.every(card => card.display === 'grid' && card.right <= 390 && card.coverWidth >= 74 && card.coverWidth <= 78 && card.coverHeight >= 106 && card.coverHeight <= 110), true, `Dáº¡ng danh sÃ¡ch mobile sai bá»‘ cá»¥c: ${JSON.stringify(list.cards[0])}`);
}

app.whenReady().then(async () => {
  try {
    await waitFor(() => main && !main.webContents.isLoading() && main.webContents.getURL().startsWith('http'));
    await waitFor(() => main.webContents.executeJavaScript("Boolean(document.querySelector('[data-translate-toolbar]') && document.querySelector('button[aria-label=\"Mở menu\"]'))"));
    allowWindowVisible = true;
    main.showInactive();
    main.hide = () => {};
    const report = [];
    for (const width of [360, 390, 448, 768, 1280]) {
      for (const tab of Object.keys(tabLabels)) {
        const result = await audit(width, tab);
        assert.equal(result.viewport.scrollWidth, result.viewport.clientWidth, `${tab}@${width}: trang bị tràn ngang`);
        assert.equal(result.frameOverflow, false, `${tab}@${width}: app frame vượt viewport`);
        assert.equal(result.toolbarOverflow, false, `${tab}@${width}: toolbar vượt viewport`);
        assert.equal(result.toolbarGroupOverflow, false, `${tab}@${width}: nhóm công cụ phải cuộn ngang`);
        assert.deepEqual(result.overlaps, [], `${tab}@${width}: nút chồng nhau: ${result.overlaps.join(', ')}`);
        assert.deepEqual(result.undersized, [], `${tab}@${width}: control nhỏ hơn 24px: ${result.undersized.map(item => item.name).join(', ')}`);
        assert.deepEqual(result.important, [], `${tab}@${width}: control quan trọng nhỏ hơn 40px: ${result.important.map(item => item.name).join(', ')}`);
        assert.deepEqual(result.smallText, [], `${tab}@${width}: text below 12px: ${result.smallText.map(item => `${item.copy} (${item.size}px)`).join(', ')}`);
        assert.deepEqual(result.unnamed, [], `${tab}@${width}: unnamed controls: ${result.unnamed.join(', ')}`);
        report.push({ width, tab, buttons: 'pass' });
      }
    }
    const checkboxes = await auditSettingsAccessibility();
    assert.equal(checkboxes.length >= 2, true, 'Không tìm thấy checkbox Cài đặt');
    for (const checkbox of checkboxes) {
      assert.ok(checkbox.id, 'Checkbox thiếu id');
      assert.ok(checkbox.name, `Checkbox ${checkbox.id} thiếu accessible name`);
      assert.equal(checkbox.descriptionExists, true, `Checkbox ${checkbox.id} thiếu mô tả`);
      assert.notEqual(checkbox.borderRadius, '50%', `Checkbox ${checkbox.id} đang hiển thị giống radio`);
    }
    await auditToolbarMoreMenu();
    await auditViewModeMenu();
    await auditPrimaryNavigation();
    await auditCompactDrawer();
    await auditDictionaryMobile();
    await auditDesignPrimitives();
    await auditBatchDisclosure();
    await auditLibraryResponsive();
    await auditThemePopoverAnchor();
    await auditSourceSplit();
    console.log('PASS responsive UI at 360/390/448/768/1280 across all five views');
    console.log(JSON.stringify({ checks: report.length, checkboxes: checkboxes.map(item => item.id), viewModes: 3 }));
    clearTimeout(timeout);
    app.exit(0);
  } catch (error) {
    console.error(error);
    clearTimeout(timeout);
    app.exit(1);
  }
});
