const fs = require('fs');
const { BrowserWindow, nativeImage, nativeTheme } = require('electron');

function buildSplashHtml({ iconDataUrl = '', isDark = true } = {}) {
  const bg = isDark ? '#0f172a' : '#ffffff';
  const cardBorder = isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(15, 23, 42, 0.12)';
  const titleColor = isDark ? '#f8fafc' : '#0f172a';
  const subColor = isDark ? '#94a3b8' : '#475569';
  const trackColor = isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(15, 23, 42, 0.1)';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: ${bg};
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    user-select: none;
    -webkit-app-region: drag;
  }
  .container {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    border: 1px solid ${cardBorder};
    padding: 24px;
  }
  .logo {
    width: 60px;
    height: 60px;
    object-fit: contain;
  }
  .title {
    font-size: 20px;
    font-weight: 700;
    color: ${titleColor};
    letter-spacing: -0.01em;
  }
  .status {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    color: ${subColor};
    margin-top: 4px;
  }
  .spinner {
    width: 16px;
    height: 16px;
    border: 2px solid ${trackColor};
    border-top-color: #38bdf8;
    border-radius: 50%;
    animation: spin 0.75s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
</style>
</head>
<body>
  <div class="container">
    ${iconDataUrl ? `<img class="logo" src="${iconDataUrl}" alt="DevBox Pro" />` : ''}
    <div class="title">DevBox Pro</div>
    <div class="status">
      <span class="spinner"></span>
      <span>Starting DevBox Pro...</span>
    </div>
  </div>
</body>
</html>`;
}

function createSplashWindow({ iconPath } = {}) {
  if (process.env.PLAYWRIGHT_TEST === 'true') {
    return null;
  }

  let icon;
  let iconDataUrl = '';
  try {
    if (iconPath && fs.existsSync(iconPath)) {
      icon = nativeImage.createFromPath(iconPath);
      const raw = fs.readFileSync(iconPath);
      iconDataUrl = `data:image/png;base64,${raw.toString('base64')}`;
    }
  } catch {
    // Ignore icon loading errors for splash
  }

  const isDark = nativeTheme?.shouldUseDarkColors ?? true;
  const splash = new BrowserWindow({
    width: 380,
    height: 230,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    center: true,
    show: false,
    icon,
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  splash.once('ready-to-show', () => {
    if (!splash.isDestroyed()) {
      splash.show();
    }
  });

  const html = buildSplashHtml({ iconDataUrl, isDark });
  void splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  return splash;
}

function closeSplashWindow(splashWindow) {
  if (splashWindow && typeof splashWindow.isDestroyed === 'function' && !splashWindow.isDestroyed()) {
    if (typeof splashWindow.destroy === 'function') {
      splashWindow.destroy();
    } else if (typeof splashWindow.close === 'function') {
      splashWindow.close();
    }
  }
}

module.exports = {
  buildSplashHtml,
  createSplashWindow,
  closeSplashWindow,
};
