const { app, BrowserWindow, ipcMain, dialog, Menu, nativeImage, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');
const pkg = require('../package.json');

let mainWindow = null;

const dataFile = () => path.join(app.getPath('userData'), 'genealogie.json');
const jsonFilters = [{ name: 'Arbre généalogique (JSON)', extensions: ['json'] }];

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 880,
    minWidth: 960,
    minHeight: 600,
    title: 'Arbre généalogique',
    backgroundColor: '#0f1a18',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow = win;
  win.once('ready-to-show', () => win.show());
  Menu.setApplicationMenu(null);
  if (process.env.VITE_DEV_URL) win.loadURL(process.env.VITE_DEV_URL);
  else win.loadFile(path.join(__dirname, '../dist/index.html'));
}

ipcMain.handle('db:load', () => {
  try {
    return JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  } catch {
    return null;
  }
});

ipcMain.handle('db:save', (_e, data) => {
  fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
  fs.writeFileSync(dataFile(), JSON.stringify(data, null, 2));
  return true;
});

ipcMain.handle('db:export', async (_e, data) => {
  const r = await dialog.showSaveDialog({ defaultPath: 'arbre.json', filters: jsonFilters });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, JSON.stringify(data, null, 2));
  return true;
});

ipcMain.handle('db:import', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: jsonFilters });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
  } catch {
    return null;
  }
});

// Photos : copiées (recadrées en carré, 400 px) dans le dossier de l'app + une copie de secours dans Documents
const photosDir = () => path.join(app.getPath('userData'), 'photos');
const backupDir = () => path.join(app.getPath('documents'), 'ArbreGenealogique', 'photos');

ipcMain.handle('photo:pick', async () => {
  const r = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'Images (JPG, PNG)', extensions: ['jpg', 'jpeg', 'png'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) return null;
  const { width, height } = img.getSize();
  const side = Math.min(width, height);
  const out = Math.min(side, 400);
  const square = img
    .crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side })
    .resize({ width: out, height: out, quality: 'best' });
  const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;
  const buf = square.toJPEG(90);
  for (const dir of [photosDir(), backupDir()]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), buf);
    } catch {}
  }
  return name;
});

ipcMain.handle('photo:get', (_e, name) => {
  if (typeof name !== 'string' || !/^[\w-]+\.jpg$/.test(name)) return null;
  for (const dir of [photosDir(), backupDir()]) {
    try {
      return 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, name)).toString('base64');
    } catch {}
  }
  return null;
});

// ---------- Mise à jour automatique (Windows installé, ou Linux en AppImage) ----------
// Windows : l'installateur NSIS met à jour en place, en arrière-plan. AppImage : le fichier est remplacé.
// Un .deb ne peut pas s'auto-mettre à jour : il reste sur le mode « manuel » (bandeau + téléchargement).
const useUpdater =
  (process.platform === 'win32' && app.isPackaged) || (process.platform === 'linux' && !!process.env.APPIMAGE);
let updater = null;

function setupUpdater() {
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // installe à la fermeture si l'utilisateur ne redémarre pas
  const send = (p) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update:status', p);
  };
  autoUpdater.on('update-available', (i) => send({ state: 'downloading', percent: 0, version: i.version }));
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => send({ state: 'ready', version: i.version }));
  autoUpdater.on('error', () => send({ state: 'error' }));
  updater = autoUpdater;
}

// ---------- Mises à jour (Linux / version non installée) : compare la version installée à la dernière release GitHub ----------
const repoSlug = () => {
  const u = (pkg.repository && (pkg.repository.url || pkg.repository)) || '';
  const m = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(u);
  return m ? m[1] : null;
};
const parseV = (v) => String(v).replace(/^v/, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
const isNewer = (a, b) => {
  const x = parseV(a);
  const y = parseV(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

async function manualCheck() {
  const current = app.getVersion();
  const slug = repoSlug();
  if (!slug || slug.startsWith('VOTRE-PSEUDO')) return { current, error: 'Dépôt GitHub non configuré dans package.json.' };
  try {
    const res = await net.fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'arbre-genealogique' },
    });
    if (!res.ok) return { current, error: `GitHub a répondu ${res.status}.` };
    const rel = await res.json();
    const latest = String(rel.tag_name || '').replace(/^v/, '');
    const ext = process.platform === 'win32' ? '.exe' : '.deb';
    const asset = (rel.assets || []).find((a) => a.name.toLowerCase().endsWith(ext));
    return { current, latest, newer: isNewer(latest, current), url: asset ? asset.browser_download_url : rel.html_url };
  } catch {
    return { current, error: 'Impossible de joindre GitHub (hors ligne ?).' };
  }
}

ipcMain.handle('update:check', async () => {
  if (useUpdater && updater) {
    const current = app.getVersion();
    try {
      const r = await updater.checkForUpdates();
      return { mode: 'auto', current, latest: r?.updateInfo?.version, newer: !!r?.isUpdateAvailable };
    } catch {
      return { mode: 'auto', current, error: 'Impossible de joindre GitHub (hors ligne ?).' };
    }
  }
  return { mode: 'manual', ...(await manualCheck()) };
});

ipcMain.handle('update:install', () => {
  if (updater) updater.quitAndInstall(true, true); // silencieux, puis relance l'application
});

ipcMain.handle('shell:open', (_e, url) => {
  if (typeof url === 'string' && url.startsWith('https://github.com/')) shell.openExternal(url);
});

app.whenReady().then(() => {
  createWindow();
  if (useUpdater) setupUpdater();
});
app.on('window-all-closed', () => app.quit());
