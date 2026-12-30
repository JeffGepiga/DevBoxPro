const fs = require('fs');
const path = require('path');

const localElectronDist = path.resolve(__dirname, 'node_modules/electron/dist');
const isAppxBuild = process.argv.includes('appx') || process.env.MS_STORE_BUILD === 'true';

/**
 * @type {import('electron-builder').Configuration}
 * @see https://www.electron.build/configuration/configuration
 */
module.exports = {
  appId: 'com.devbox.pro',
  productName: 'DevBox Pro',
  copyright: 'Copyright © 2024 DevBox Pro',
  protocols: [
    {
      name: 'DevBox Pro Protocol',
      schemes: ['devbox'],
    },
  ],
  asar: true,
  // Reuse the local Electron binary when present (avoids re-downloading 138MB locally),
  // but fall back to electron-builder's automatic download in CI when node_modules/electron/dist isn't populated.
  ...(fs.existsSync(localElectronDist) ? { electronDist: './node_modules/electron/dist' } : {}),
  directories: {
    output: 'dist',
    buildResources: 'resources',
  },
  files: [
    'src/main/**/*',
    'src/shared/**/*',
    'config/binaries.json',
    'config/compatibility.json',
    '!src/main/**/*.map',
    'node_modules/**/*',
    '!node_modules/.cache/**/*',
    '!node_modules/.vite/**/*',
    {
      from: 'src/renderer/dist',
      to: 'renderer',
    },
  ],
  asarUnpack: [
    'src/main/services/extractWorker.js',
    'node_modules/adm-zip/**/*',
    'node_modules/fs-extra/**/*',
    'node_modules/graceful-fs/**/*',
    'node_modules/jsonfile/**/*',
    'node_modules/universalify/**/*',
  ],
  extraFiles: [
    {
      from: 'build/icon.png',
      to: 'icon.png',
    },
    {
      from: 'logo.ico',
      to: 'icon.ico',
    },
  ],
  extraResources: [
    {
      from: 'vcredist',
      to: 'vcredist',
      // MSIX packages do not run NSIS/VC_redist.x64.exe; keep only the VC++ runtime DLLs
      filter: isAppxBuild ? ['**/*.dll'] : ['**/*'],
    },
    {
      from: 'resources/php',
      to: 'php',
      filter: ['**/*'],
    },
    {
      from: 'resources/mysql',
      to: 'mysql',
      filter: ['**/*'],
    },
    {
      from: 'resources/redis',
      to: 'redis',
      filter: ['**/*'],
    },
    {
      from: 'resources/mailpit',
      to: 'mailpit',
      filter: ['**/*'],
    },
    {
      from: 'resources/phpmyadmin',
      to: 'phpmyadmin',
      filter: ['**/*'],
    },
  ],
  win: {
    executableName: 'DevBoxPro',
    target: [
      {
        target: 'nsis',
        arch: ['x64'],
      },
      {
        target: 'portable',
        arch: ['x64'],
      },
    ],
    icon: 'build/icon.png',
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'DevBox Pro',
    include: 'resources/installer.nsh',
    artifactName: 'DevBox-Pro-Setup-${version}.${ext}',
  },
  portable: {
    artifactName: 'DevBox-Pro-${version}.${ext}',
    splashImage: 'build/splash.bmp',
  },
  appx: {
    applicationId: 'DevBoxPro',
    // Microsoft Partner Center (Product management -> Product identity)
    identityName: process.env.MS_STORE_IDENTITY_NAME || 'JeffreyGepiga.DevBoxPro',
    publisher: process.env.MS_STORE_PUBLISHER || 'CN=96B08F33-8484-4206-8B54-06AAF52B1C8B',
    publisherDisplayName: process.env.MS_STORE_PUBLISHER_DISPLAY_NAME || 'Jeffrey Gepiga',
    displayName: 'DevBox Pro',
    backgroundColor: '#0f172a',
    showNameOnTiles: true,
    languages: ['en-US'],
    artifactName: 'DevBox-Pro-${version}-${arch}.${ext}',
  },
  mac: {
    target: [
      {
        target: 'dmg',
        arch: ['x64', 'arm64'],
      },
      {
        target: 'zip',
        arch: ['x64', 'arm64'],
      },
    ],
    icon: 'resources/icons/icon.icns',
    category: 'public.app-category.developer-tools',
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: 'resources/entitlements.mac.plist',
    entitlementsInherit: 'resources/entitlements.mac.plist',
    artifactName: '${productName}-${version}-${os}-${arch}.${ext}',
  },
  dmg: {
    contents: [
      {
        x: 130,
        y: 220,
      },
      {
        x: 410,
        y: 220,
        type: 'link',
        path: '/Applications',
      },
    ],
    window: {
      width: 540,
      height: 380,
    },
  },
  linux: {
    target: [
      {
        target: 'AppImage',
        arch: ['x64'],
      },
      {
        target: 'deb',
        arch: ['x64'],
      },
    ],
    icon: 'resources/icons',
    category: 'Development',
    artifactName: '${productName}-${version}-${os}-${arch}.${ext}',
  },
  publish: {
    provider: 'github',
    owner: 'JeffGepiga',
    repo: 'DevBoxPro',
  },
};
