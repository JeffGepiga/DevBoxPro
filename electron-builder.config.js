const fs = require('fs');
const path = require('path');

const localElectronDist = path.resolve(__dirname, 'node_modules/electron/dist');

/**
 * @type {import('electron-builder').Configuration}
 * @see https://www.electron.build/configuration/configuration
 */
module.exports = {
  appId: 'com.devbox.pro',
  productName: 'DevBox Pro',
  copyright: 'Copyright © 2024 DevBox Pro',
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
      filter: ['**/*'],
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
