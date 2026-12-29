// Polyfill util.isObject/isFunction removed in modern Node.js
// Required by sudo-prompt v9.x which still references these legacy methods
const util = require('util');
if (!util.isObject) util.isObject = (arg) => arg !== null && typeof arg === 'object';
if (!util.isFunction) util.isFunction = (arg) => typeof arg === 'function';

const { app, BrowserWindow, ipcMain, Menu, Tray, nativeTheme, dialog, nativeImage, shell } = require('electron');
const path = require('path');

// Disable hardware acceleration to save 40-80MB of RAM since we don't need intense GPU rendering
app.disableHardwareAcceleration();

// Match electron-builder's appId so Windows taskbar pinning and notifications stay bound across updates
if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') {
  app.setAppUserModelId('com.devbox.pro');
}

const { ServiceManager } = require('./services/ServiceManager');
const { ProjectManager } = require('./services/ProjectManager');
const { PhpManager } = require('./services/PhpManager');
const { SslManager } = require('./services/SslManager');
const { SupervisorManager } = require('./services/SupervisorManager');
const { DatabaseManager } = require('./services/DatabaseManager');
const { LogManager } = require('./services/LogManager');
const BinaryDownloadManager = require('./services/BinaryDownloadManager');
const { TunnelManager } = require('./services/TunnelManager');
const { WindowsSchedulerManager } = require('./services/WindowsSchedulerManager');

const CliManager = require('./services/CliManager');
const { GitManager } = require('./services/GitManager');
const { UpdateManager } = require('./services/UpdateManager');
const { MigrationManager } = require('./services/MigrationManager');
const { ConfigStore } = require('./utils/ConfigStore');
const pathResolver = require('./utils/PathResolver');
const { cleanupStaleManagedWebServerProcesses } = require('./utils/StartupCleanup');
const { showAndFocusWindow } = require('./utils/WindowUtils');
const { createSplashWindow, closeSplashWindow } = require('./utils/SplashWindow');
const { setupIpcHandlers } = require('./ipc/handlers');

const GENERATED_CONFIG_SCHEMA_VERSION = 2;

// Single instance lock - prevent multiple instances of the app
const isPlaywright = process.env.PLAYWRIGHT_TEST === 'true';
let gotTheLock = true;
if (!isPlaywright) {
  gotTheLock = app.requestSingleInstanceLock();
}

if (!gotTheLock) {
  // Another instance is already running, quit this one
  app.quit();
} else {
  // This is the first instance - set up handler for second instance attempts
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    // Someone tried to run a second instance, focus our window instead
    if (!showAndFocusWindow(mainWindow, app)) {
      void ensureMainWindow();
    }
  });
}

// Keep references to prevent garbage collection
let mainWindow = null;
let splashWindow = null;
let tray = null;
let pendingMainWindowPromise = null;

// Manager instances
const managers = {};

const isDev = (process.env.NODE_ENV === 'development' || !app.isPackaged) && !process.env.PLAYWRIGHT_TEST;

function getResourcePath() {
  return pathResolver.getResourcesPath(app);
}

async function checkAndRegenerateMigratedConfigs() {
  const migration = new MigrationManager(pathResolver, app);
  if (!(await migration.needsConfigRegeneration())) {
    return;
  }

  try {
    await migration.regenerateConfigs(managers);
  } catch (error) {
    managers.log?.systemWarn('Failed to regenerate migrated configs', { error: error.message });
  }
}

async function checkAndRepairGeneratedConfigs() {
  const currentVersion = Number(managers.config?.get('internal.generatedConfigSchemaVersion', 0) || 0);
  if (currentVersion >= GENERATED_CONFIG_SCHEMA_VERSION) {
    return;
  }

  try {
    const repair = new MigrationManager(pathResolver, app);
    await repair.regenerateConfigs(managers);
    managers.config?.set('internal.generatedConfigSchemaVersion', GENERATED_CONFIG_SCHEMA_VERSION);
  } catch (error) {
    managers.log?.systemWarn('Failed to repair generated web server configs after update', { error: error.message });
  }
}

async function checkAndMigrate() {
  const migration = new MigrationManager(pathResolver, app);

  if (await migration.needsLegacyInstallMigration()) {
    await migration.migrateLegacyInstallData();
  }

  if (!(await migration.needsMigration())) {
    return;
  }

  const { response } = await dialog.showMessageBox({
    type: 'question',
    title: 'Previous Installation Found',
    message: 'DevBox Pro found data from a previous installation.\n\nWould you like to copy your existing projects, settings, and downloaded binaries into this portable folder?',
    detail: 'Please stop services in your previous DevBox Pro installation before continuing. Database data cannot be moved automatically and will start fresh.\n\n"Start Fresh" begins with an empty portable installation.',
    buttons: ['Copy & Migrate', 'Start Fresh'],
    defaultId: 0,
    cancelId: 1,
  });

  if (response === 0) {
    await migration.migrate();
    return;
  }

  await migration.markDone();
}

async function createWindow() {
  const fs = require('fs');
  // Get icon path that works in both dev and production
  let iconPath;
  if (isDev) {
    iconPath = path.join(__dirname, '../../build/icon.png');
  } else {
    // In production, icon is in the app directory (extraFiles)
    iconPath = path.join(path.dirname(app.getPath('exe')), 'icon.png');
  }

  // Create native image for better Windows support
  let icon;
  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath);
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: 'DevBox Pro',
    icon: icon,
    center: true,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1a1a2e' : '#ffffff',
    show: false,
  });

  let mainWindowShown = false;
  const showMainAndCloseSplash = () => {
    closeSplashWindow(splashWindow);
    splashWindow = null;
    if (!mainWindowShown && mainWindow && !(typeof mainWindow.isDestroyed === 'function' && mainWindow.isDestroyed())) {
      mainWindowShown = true;
      mainWindow.show();
    }
  };

  // Register ready-to-show BEFORE loading the renderer so the event is never missed
  mainWindow.once('ready-to-show', showMainAndCloseSplash);

  // Load the app
  if (isDev) {
    await mainWindow.loadURL('http://localhost:3000');
    // Uncomment to open DevTools in dev mode
    // mainWindow.webContents.openDevTools();
  } else {
    // In production or Playwright E2E, load the built index.html
    let rendererPath;
    if (process.env.PLAYWRIGHT_TEST) {
      // Playwright runs from project root -> src/main/main.js
      rendererPath = path.join(__dirname, '..', 'renderer', 'dist', 'index.html');
    } else {
      // Packaged app runs from resources/app.asar
      rendererPath = path.join(app.getAppPath(), 'renderer', 'index.html');
    }
    await mainWindow.loadFile(rendererPath);
  }

  // Update managers with new window reference
  if (managers.supervisor) managers.supervisor.setMainWindow(mainWindow);
  if (managers.update) managers.update.setMainWindow(mainWindow);

  // Log renderer errors
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    managers.log?.systemError(`Failed to load: ${errorDescription} (${errorCode})`);
  });

  // Secure external link handling: prevent unmanaged child windows, route external URLs to system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
        shell.openExternal(url);
      }
    } catch {}
    return { action: 'deny' };
  });

  // Restrict navigation away from the local app origin
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const isLocal = url.startsWith('http://localhost:3000') || url.startsWith('file://');
    if (!isLocal) {
      event.preventDefault();
      try {
        const parsed = new URL(url);
        if (['http:', 'https:'].includes(parsed.protocol)) {
          shell.openExternal(url);
        }
      } catch {}
    }
  });

  // Disable browser shortcuts that don't make sense for a desktop app
  mainWindow.webContents.on('before-input-event', (event, input) => {
    // Block Ctrl/Cmd+R (reload), Ctrl/Cmd+Shift+R (hard reload)
    if ((input.control || input.meta) && input.key.toLowerCase() === 'r') {
      event.preventDefault();
    }
    // Block Ctrl/Cmd+Shift+I in production (DevTools) - allow in dev
    if (!isDev && (input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i') {
      event.preventDefault();
    }
    // Block Ctrl/Cmd+U (view source)
    if ((input.control || input.meta) && input.key.toLowerCase() === 'u') {
      event.preventDefault();
    }
  });

  // Ensure main window is shown once load finishes (covers dev mode or if ready-to-show fired early)
  if (isDev) {
    showMainAndCloseSplash();
  }

  // Fallback: show window after timeout if ready-to-show doesn't fire
  setTimeout(() => {
    showMainAndCloseSplash();
  }, 3000);

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

async function ensureMainWindow(options = {}) {
  const { focusExisting = false } = options;

  if (mainWindow && !(typeof mainWindow.isDestroyed === 'function' && mainWindow.isDestroyed())) {
    if (typeof mainWindow.isMinimized === 'function' && mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    if (typeof mainWindow.show === 'function') {
      mainWindow.show();
    }

    if (focusExisting) {
      showAndFocusWindow(mainWindow, app);
    }

    return mainWindow;
  }

  if (pendingMainWindowPromise) {
    return pendingMainWindowPromise;
  }

  pendingMainWindowPromise = createWindow()
    .finally(() => {
      pendingMainWindowPromise = null;
    });

  return pendingMainWindowPromise;
}

function createTray() {
  try {
    const fs = require('fs');
    let iconPath;

    // Try multiple possible icon locations
    const possiblePaths = [];
    const isWindows = process.platform === 'win32';

    // On Windows, prefer .ico format for tray
    const iconFile = isWindows ? 'icon.ico' : 'icon.png';
    const fallbackFile = 'icon.png';

    if (isDev) {
      possiblePaths.push(path.join(__dirname, '../../build', iconFile));
      possiblePaths.push(path.join(__dirname, '../../build', fallbackFile));
      possiblePaths.push(path.join(__dirname, '../../logo.ico'));
      possiblePaths.push(path.join(__dirname, '../../resources/icons', iconFile));
    } else {
      // In production, try several locations
      possiblePaths.push(path.join(path.dirname(app.getPath('exe')), iconFile));
      possiblePaths.push(path.join(path.dirname(app.getPath('exe')), fallbackFile));
      possiblePaths.push(path.join(process.resourcesPath, iconFile));
      possiblePaths.push(path.join(process.resourcesPath, fallbackFile));
      possiblePaths.push(path.join(app.getAppPath(), '..', iconFile));
      possiblePaths.push(path.join(app.getAppPath(), '..', fallbackFile));
    }

    // Find first existing icon
    iconPath = possiblePaths.find(p => fs.existsSync(p));

    // Check if tray icon exists, skip tray if not
    if (!iconPath) {
      return;
    }

    // Create native image for better Windows support - resize for tray
    let icon = nativeImage.createFromPath(iconPath);

    // Check if icon loaded successfully
    if (icon.isEmpty()) {
      return;
    }

    // Resize icon to appropriate tray size (16x16 on Windows, can be larger on macOS)
    const traySize = isWindows ? 16 : 22;
    icon = icon.resize({ width: traySize, height: traySize });

    tray = new Tray(icon);

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open DevBox Pro',
        click: () => {
          void ensureMainWindow({ focusExisting: true });
        },
      },
      { type: 'separator' },
      {
        label: 'Start All Services',
        click: () => managers.service?.startAllServices(),
      },
      {
        label: 'Stop All Services',
        click: () => managers.service?.stopAllServices(),
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setToolTip('DevBox Pro');
    tray.setContextMenu(contextMenu);

    tray.on('double-click', () => {
      void ensureMainWindow({ focusExisting: true });
    });
  } catch (error) {
    managers.log?.systemError('Failed to create tray', { error: error.message });
  }
}

async function initializeManagers() {
  const startTime = Date.now();

  const resourcePath = getResourcePath();
  const configStore = new ConfigStore();

  // Initialize managers - create instances first (fast)
  managers.config = configStore;
  managers.log = new LogManager(configStore);
  managers.php = new PhpManager(resourcePath, configStore, managers);
  managers.ssl = new SslManager(resourcePath, configStore, managers);
  managers.database = new DatabaseManager(resourcePath, configStore, managers);
  managers.supervisor = new SupervisorManager(resourcePath, configStore, managers);
  managers.service = new ServiceManager(resourcePath, configStore, managers);
  managers.project = new ProjectManager(configStore, managers);
  managers.binaryDownload = new BinaryDownloadManager();
  managers.binaryDownload.managers = managers;
  managers.tunnel = new TunnelManager(resourcePath, configStore, managers);
  managers.scheduler = new WindowsSchedulerManager(resourcePath, configStore, managers);

  managers.cli = new CliManager(configStore, managers);
  managers.git = new GitManager(configStore, managers);
  managers.update = new UpdateManager(managers);

  // Critical initializations (must complete before UI)
  await Promise.all([
    managers.log.initialize(),
    managers.ssl.initialize(),
  ]);

  return managers;
}

// Non-critical initializations that can happen after window is shown
async function initializeManagersDeferred() {
  const startTime = Date.now();
  const resourcePath = getResourcePath();

  try {
    // These can run in parallel
    await Promise.all([
      managers.php.initialize(),
      managers.database.initialize(),
      managers.supervisor.initialize(),
      managers.project.initialize(),
      managers.service.initialize(),

    ]);

    // These depend on others or are slower
    await managers.binaryDownload.initialize();
    await managers.cli.initialize(resourcePath);
    await managers.git.initialize();
  } catch (error) {
    managers.log?.systemError('Error in deferred initialization', { error: error.message });
  }
}

async function startup() {
  try {
    const startTime = Date.now();

    const splashIconPath = isDev
      ? path.join(__dirname, '../../build/icon.png')
      : path.join(path.dirname(app.getPath('exe')), 'icon.png');
    splashWindow = createSplashWindow({ iconPath: splashIconPath });

    await checkAndMigrate();

    // Initialize critical managers only (fast)
    await initializeManagers();

    await checkAndRegenerateMigratedConfigs();
    await checkAndRepairGeneratedConfigs();
    await cleanupStaleManagedWebServerProcesses(getResourcePath(), managers.log);

    // Register IPC handlers before loading the renderer so initial data requests
    // cannot beat handler setup during installer-launched startup.
    setupIpcHandlers(ipcMain, managers, () => mainWindow);

    // Mark auto-start projects as starting BEFORE loading the window so the
    // Dashboard renders their loading spinners immediately on first paint
    // (instead of waiting for deferred init and core services to finish).
    const configuredProjects = managers.config.get('projects', []);
    const initialAutoStartProjects = configuredProjects.filter(p => p.autoStart);
    for (const project of initialAutoStartProjects) {
      managers.project.autoStartingProjects?.add(project.id);
    }

    // Create main window immediately so user sees the app
    await ensureMainWindow();

    // Create system tray
    createTray();

    // Set mainWindow on supervisor for real-time output events
    managers.supervisor.setMainWindow(mainWindow);

    // Set mainWindow on update manager for update progress events
    managers.update.setMainWindow(mainWindow);

    // Initialize remaining managers in background (don't block UI)
    // IMPORTANT: Auto-start projects must run AFTER deferred init completes,
    // otherwise ServiceManager may not be initialized when startProject() tries
    // to start services — causing failures on slower devices.
    initializeManagersDeferred().then(async () => {
      // Auto-start services if enabled (after deferred init)
      const settings = managers.config.get('settings', {});
      if (settings.autoStartServices) {
        try {
          await managers.service.startCoreServices();
        } catch (err) {
          managers.log?.systemError('Error auto-starting services', { error: err.message });
        }
      }

      // Auto-start projects that have autoStart enabled
      try {
        const projects = managers.project.getAllProjects();
        const autoStartProjects = projects.filter(p => p.autoStart);
        if (autoStartProjects.length > 0) {
          for (const project of autoStartProjects) {
            managers.project.autoStartingProjects?.add(project.id);
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('project:autoStarting', {
                projectId: project.id,
                projectName: project.name
              });
            }
          }

          for (const project of autoStartProjects) {
            try {
              await managers.project.startProject(project.id);

              managers.project.autoStartingProjects?.delete(project.id);
              // Notify frontend that project started successfully
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('project:autoStarted', {
                  projectId: project.id,
                  success: true
                });
              }
            } catch (err) {
              managers.project.autoStartingProjects?.delete(project.id);
              managers.log?.systemError(`Failed to auto-start project ${project.name}`, { error: err.message });
              // Notify frontend about failure
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('project:autoStarted', {
                  projectId: project.id,
                  success: false,
                  error: err.message
                });
              }
            }
          }
        }
      } catch (err) {
        managers.log?.systemError('Error auto-starting projects', { error: err.message });
      } finally {
        // Ensure no project stays stuck in the starting state if startup errored early
        if (managers.project.autoStartingProjects?.size > 0) {
          for (const projectId of Array.from(managers.project.autoStartingProjects)) {
            managers.project.autoStartingProjects.delete(projectId);
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('project:autoStarted', {
                projectId,
                success: false,
              });
            }
          }
        }
      }
    });
  } catch (error) {
    closeSplashWindow(splashWindow);
    splashWindow = null;
    managers.log?.systemError('Startup failed', { error: error.message, stack: error.stack });
    dialog.showErrorBox('DevBox Pro could not start', error.message);
    app.quit();
  }
}

// App event handlers
app.whenReady().then(startup);

app.on('window-all-closed', async () => {
  // Don't quit when window is closed - keep app running in tray
  // The app will only quit when user clicks "Quit" from tray or we set app.isQuitting = true
  if (process.platform === 'darwin') {
    // On macOS, apps typically stay active until explicitly quit
    return;
  }

  // On Windows/Linux, only quit if user explicitly requested it
  if (app.isQuitting) {
    await gracefulShutdown();
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void ensureMainWindow();
    return;
  }

  if (mainWindow && !(typeof mainWindow.isDestroyed === 'function' && mainWindow.isDestroyed())) {
    if (typeof mainWindow.isMinimized === 'function' && mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
  }
});

// Track if we're already shutting down to prevent multiple cleanup attempts
let isShuttingDown = false;

/**
 * Force kill all DevBox processes on Windows
 */
async function forceKillAllProcesses() {
  if (process.platform !== 'win32') return;

  const { killProcessByName, killProcessesByPath } = require('./utils/SpawnUtils');

  // Processes that are safe to kill globally (DevBox-specific)
  const processesToKill = [
    'php-cgi.exe',
    'nginx.exe',
    'httpd.exe',
    'mysqld.exe',
    'mariadbd.exe',
    'redis-server.exe',
    'mailpit.exe',
    'postgres.exe',
    'mongod.exe',
    'memcached.exe',
    'minio.exe',
    'cloudflared.exe',
    'zrok.exe',
  ];

  for (const processName of processesToKill) {
    try {
      await killProcessByName(processName, true);
    } catch (e) {
      // Ignore - process might not be running
    }
  }

  // Kill PHP and Node processes running from our resources path only
  const userDataPath = path.dirname(getResourcePath());

  try {
    await killProcessesByPath('php.exe', userDataPath);
  } catch (e) {
    // Ignore
  }

  try {
    await killProcessesByPath('node.exe', userDataPath);
  } catch (e) {
    // Ignore
  }
}

/**
 * Gracefully shutdown all services and projects
 */
async function gracefulShutdown() {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  try {
    // Stop all running projects first
    if (managers.project) {
      await managers.project.stopAllProjects();
    }

    if (managers.tunnel) {
      await managers.tunnel.stopAllTunnels();
    }

    // Then stop all services
    if (managers.service) {
      await managers.service.stopAllServices();
    }

    // Final force kill to ensure no orphan processes remain
    await forceKillAllProcesses();
  } catch (error) {
    managers.log?.systemError('Error during shutdown', { error: error.message });
    // Even if there's an error, still try to force kill
    await forceKillAllProcesses();
  }
}

app.on('before-quit', async (event) => {
  // Already shutting down, don't prevent - let it quit
  if (isShuttingDown) {
    return;
  }

  // First time - prevent quit, do graceful shutdown, then quit again
  event.preventDefault();
  app.isQuitting = true;

  await gracefulShutdown();

  // Now quit the app - isShuttingDown is true so this will go through
  app.quit();
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  managers.log?.systemError('Uncaught exception', { error: error.message, stack: error.stack });
});

process.on('unhandledRejection', (reason, promise) => {
  managers.log?.systemError('Unhandled rejection', { reason: String(reason) });
});

module.exports = { managers };
