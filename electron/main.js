const { app, BrowserWindow, Menu, Tray, Notification, dialog, globalShortcut, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')
const { autoUpdater } = require('electron-updater')

let mainWindow
let tray = null
let isQuitting = false

// --- Reminder state (userData/reminder.json) ---
const reminderFile = path.join(app.getPath('userData'), 'reminder.json')
let reminderTimer = null

function readReminder() {
  try {
    return JSON.parse(fs.readFileSync(reminderFile, 'utf8'))
  } catch {
    return null
  }
}

function writeReminder(r) {
  try {
    fs.writeFileSync(reminderFile, JSON.stringify(r))
  } catch {}
}

function fireReminder() {
  if (Notification.isSupported()) {
    new Notification({
      title: 'Daily challenge awaits!',
      body: 'Keep your streak alive — one question a day builds the habit.'
    }).show()
  }
}

function scheduleReminder(hour, minute) {
  if (reminderTimer) { clearTimeout(reminderTimer); reminderTimer = null }
  if (hour === undefined || minute === undefined) return
  const now = new Date()
  const next = new Date(now)
  next.setHours(hour, minute, 0, 0)
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1)
  const delay = next.getTime() - now.getTime()
  reminderTimer = setTimeout(() => {
    fireReminder()
    scheduleReminder(hour, minute)
  }, delay)
}

// --- Window state persistence ---
const stateFile = path.join(app.getPath('userData'), 'window-state.json')

function loadWindowState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  } catch {
    return {}
  }
}

function saveWindowState() {
  if (!mainWindow) return
  try {
    const bounds = mainWindow.getBounds()
    const maximized = mainWindow.isMaximized()
    fs.writeFileSync(stateFile, JSON.stringify({ ...bounds, maximized }))
  } catch {}
}

function createWindow() {
  const saved = loadWindowState()

  mainWindow = new BrowserWindow({
    width: saved.width || 1200,
    height: saved.height || 800,
    x: saved.x,
    y: saved.y,
    minWidth: 800,
    minHeight: 600,
    icon: path.join(__dirname, '..', 'icon-512.svg'),
    title: 'CyberSec Hub',
    backgroundColor: '#0a0d0d',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  if (saved.maximized) mainWindow.maximize()

  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'))

  mainWindow.once('ready-to-show', () => mainWindow.show())

  var stateSaveTimer=null;
  function debouncedSaveState(){if(stateSaveTimer)clearTimeout(stateSaveTimer);stateSaveTimer=setTimeout(saveWindowState,300)}
  mainWindow.on('close', (e) => {
    saveWindowState()
    if (!isQuitting && tray) {
      e.preventDefault()
      mainWindow.hide()
    }
  })
  mainWindow.on('minimize', () => {
    if (tray) mainWindow.hide()
  })
  mainWindow.on('resize', debouncedSaveState)
  mainWindow.on('move', debouncedSaveState)

  mainWindow.on('closed', () => { mainWindow = null })
}

function openTerminal() {
  if (mainWindow) {
    mainWindow.show()
    mainWindow.focus()
    mainWindow.webContents.executeJavaScript("if(window._openTerminal)window._openTerminal();true").catch(() => {})
  }
}

function toggleWindow() {
  if (!mainWindow) return createWindow()
  if (mainWindow.isVisible()) mainWindow.hide()
  else { mainWindow.show(); mainWindow.focus() }
}

function createTray() {
  const iconPath = path.join(__dirname, 'tray.png')
  tray = new Tray(fs.existsSync(iconPath) ? iconPath : path.join(__dirname, 'icon.png'))
  tray.setToolTip('CyberSec Hub')
  const menu = Menu.buildFromTemplate([
    { label: 'Show / Hide', click: toggleWindow },
    { label: 'Open Terminal', click: openTerminal },
    { type: 'separator' },
    {
      label: 'Check for Updates',
      click: () => { if (mainWindow) autoUpdater.checkForUpdates().catch(() => {}) }
    },
    { type: 'separator' },
    {
      label: 'Quit CyberSec Hub',
      click: () => { isQuitting = true; app.quit() }
    }
  ])
  tray.setContextMenu(menu)
  tray.on('double-click', toggleWindow)
  tray.on('click', () => toggleWindow())
}

function registerGlobalShortcuts() {
  globalShortcut.register('CommandOrControl+Alt+C', openTerminal)
}

// --- App menu ---
const menuTemplate = [
  {
    label: 'File',
    submenu: [
      { role: 'reload' },
      { role: 'forceReload' },
      { type: 'separator' },
      { role: 'quit' }
    ]
  },
  {
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'selectAll' }
    ]
  },
  {
    label: 'View',
    submenu: [
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      { role: 'resetZoom' },
      { type: 'separator' },
      { role: 'togglefullscreen' },
      { type: 'separator' },
      { role: 'toggleDevTools' }
    ]
  },
  {
    label: 'Help',
    submenu: [
      {
        label: 'About CyberSec Hub',
        click: () => {
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'About CyberSec Hub',
            message: 'CyberSec Hub v' + app.getVersion(),
            detail: 'Learn Cybersecurity From Scratch\n\nEducational Use Only'
          })
        }
      }
    ]
  }
]

// --- Auto-updater ---
function setupAutoUpdater() {
  autoUpdater.autoDownload = false

  autoUpdater.on('update-available', (info) => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Update Available',
      message: `CyberSec Hub v${info.version} is available.`,
      detail: 'Download and install the update now?',
      buttons: ['Download', 'Later'],
      defaultId: 0,
      cancelId: 1
    }).then(({ response }) => {
      if (response === 0) autoUpdater.downloadUpdate()
    })
  })

  autoUpdater.on('update-downloaded', () => {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Update Ready',
      message: 'Update downloaded. Restart to install?',
      buttons: ['Restart', 'Later'],
      defaultId: 0,
      cancelId: 1
    }).then(({ response }) => {
      if (response === 0) autoUpdater.quitAndInstall()
    })
  })

  autoUpdater.on('error', (err) => {
    console.error('Auto-updater error:', err)
  })

  mainWindow.webContents.once('did-finish-load', () => {
    autoUpdater.checkForUpdates().catch(() => {})
  })
}

// --- IPC (synchronous, mirrors AndroidBridge API) ---
function setupIpc() {
  ipcMain.on('desktop:notify', (event, title, body) => {
    if (Notification.isSupported()) new Notification({ title, body }).show()
  })

  ipcMain.on('desktop:setReminder', (event, hour, minute) => {
    writeReminder({ hour, minute })
    scheduleReminder(hour, minute)
  })

  ipcMain.on('desktop:clearReminder', () => {
    try { fs.unlinkSync(reminderFile) } catch {}
    if (reminderTimer) { clearTimeout(reminderTimer); reminderTimer = null }
  })

  ipcMain.on('desktop:getReminderTime', (event) => {
    const r = readReminder()
    event.returnValue = r ? String(r.hour).padStart(2, '0') + ':' + String(r.minute).padStart(2, '0') : ''
  })

  ipcMain.on('desktop:saveFile', (event, name, data) => {
    try {
      fs.writeFileSync(path.join(app.getPath('userData'), name), data)
      event.returnValue = true
    } catch { event.returnValue = false }
  })

  ipcMain.on('desktop:loadFile', (event, name) => {
    try {
      event.returnValue = fs.readFileSync(path.join(app.getPath('userData'), name), 'utf8')
    } catch { event.returnValue = '' }
  })

  ipcMain.on('desktop:exportProgress', (event, json) => {
    try {
      const win = mainWindow
      const { canceled, filePath } = dialog.showSaveDialogSync(win, {
        title: 'Export CyberSec Hub Progress',
        defaultPath: 'cybersec-progress.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
      })
      if (!canceled && filePath) {
        fs.writeFileSync(filePath, json)
        event.returnValue = true
      } else {
        event.returnValue = false
      }
    } catch { event.returnValue = false }
  })

  ipcMain.on('desktop:importProgress', (event) => {
    try {
      const win = mainWindow
      const { canceled, filePaths } = dialog.showOpenDialogSync(win, {
        title: 'Import CyberSec Hub Progress',
        properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }]
      })
      event.returnValue = (!canceled && filePaths && filePaths[0])
        ? fs.readFileSync(filePaths[0], 'utf8')
        : ''
    } catch { event.returnValue = '' }
  })

  ipcMain.on('desktop:shareText', (event, subject, text) => {
    const { clipboard } = require('electron')
    clipboard.writeText(text)
    event.returnValue = true
  })
}

app.whenReady().then(() => {
  createWindow()
  createTray()
  registerGlobalShortcuts()
  setupIpc()
  const menu = Menu.buildFromTemplate(menuTemplate)
  Menu.setApplicationMenu(menu)
  setupAutoUpdater()
  const r = readReminder()
  if (r && r.hour !== undefined) scheduleReminder(r.hour, r.minute)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) app.quit()
})

app.on('before-quit', () => { isQuitting = true })

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  if (reminderTimer) { clearTimeout(reminderTimer); reminderTimer = null }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
  else if (mainWindow) { mainWindow.show(); mainWindow.focus() }
})
