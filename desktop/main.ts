import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createGoogleAuthRouter } from '../server/googleAuth';

// 43821 belongs to the 1.1 desktop release. Keeping 1.2 on its own port lets
// an installed 1.2 build and an older 1.1 portable build run side by side.
const DESKTOP_PORT = 43822;

async function listenOnLoopback(web: express.Express) {
  const listen = (port: number) => new Promise<ReturnType<express.Express['listen']>>((resolve, reject) => {
    const server = web.listen(port, '127.0.0.1');
    const onError = (error: NodeJS.ErrnoException) => { server.removeListener('listening', onListening); reject(error); };
    const onListening = () => { server.removeListener('error', onError); resolve(server); };
    server.once('error', onError);
    server.once('listening', onListening);
  });
  try {
    // Keep this release's origin stable so its IndexedDB data survives restarts.
    return await listen(DESKTOP_PORT);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
    // Installed and portable builds use different single-instance locks, so they can
    // legitimately reach this point together. An ephemeral loopback port isolates them.
    return listen(0);
  }
}

let main: BrowserWindow;
let exportDirectory: string | null = null;
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (main) { main.restore(); main.focus(); } });
app.whenReady().then(async () => {
  const root = path.resolve(__dirname, '..');
  const web = express();
  web.disable('x-powered-by');
  web.use('/api/auth', createGoogleAuthRouter({ clientId: process.env.GOOGLE_CLIENT_ID, production: false }));
  web.use(express.static(path.join(root, 'dist')));
  web.get('*', (_req, res) => res.sendFile(path.join(root, 'dist/index.html')));
  // Prefer a fixed loopback origin to keep IndexedDB data across app restarts.
  const server = await listenOnLoopback(web);
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Không mở được Hermes.');
  const origin = `http://127.0.0.1:${address.port}`;
  main = new BrowserWindow({ width: 1200, height: 820, minWidth: 360, autoHideMenuBar: true,
    icon: path.join(root, 'dist/assets/brand/hermes-raven-taskbar.ico'),
    webPreferences: { preload: path.join(root, 'desktop/preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  main.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== origin) event.preventDefault(); });
  const authorized = (event: Electron.IpcMainInvokeEvent) => event.sender === main.webContents && event.senderFrame?.url.startsWith(origin + '/');
  ipcMain.handle('file-export:choose-directory', async event => {
    if (!authorized(event)) throw new Error('Không được phép.');
    const result = await dialog.showOpenDialog(main, { title: 'Chọn thư mục lưu bản dịch', properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths[0]) return null;
    exportDirectory = path.resolve(result.filePaths[0]);
    return { name: path.basename(exportDirectory) || exportDirectory };
  });
  ipcMain.handle('file-export:write-file', async (event, filename: string, bytes: ArrayBuffer | Uint8Array) => {
    if (!authorized(event) || !exportDirectory) throw new Error('Chưa chọn thư mục lưu.');
    if (typeof filename !== 'string' || !filename || path.basename(filename) !== filename || /[\\/:*?"<>|\u0000-\u001f]/.test(filename)) throw new Error('Tên file không hợp lệ.');
    const target = path.join(exportDirectory, filename);
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    await fs.writeFile(target, data);
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size !== data.byteLength) throw new Error(`Không xác minh được file ${filename}.`);
    return { size: stat.size };
  });
  ipcMain.handle('file-export:finish', event => {
    if (!authorized(event)) throw new Error('Không được phép.');
    exportDirectory = null;
  });
  main.on('closed', () => { exportDirectory = null; server.close(); });
  await main.loadURL(origin);
  main.show();
  main.focus();
}).catch(error => { dialog.showErrorBox('Không mở được Hermes', String(error)); app.quit(); });
app.on('window-all-closed', () => app.quit());
