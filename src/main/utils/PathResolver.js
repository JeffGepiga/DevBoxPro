const fs = require('fs');
const os = require('os');
const path = require('path');

let cachedExePath;
let cachedPortableRoot;

function getExeDir(app) {
  const exePath = typeof app?.getPath === 'function' ? app.getPath('exe') : '';
  if (!exePath) {
    return process.cwd();
  }
  return path.dirname(exePath);
}

function normalizePathForComparison(targetPath) {
  if (!targetPath) {
    return '';
  }

  const normalized = path.normalize(targetPath);
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

function isPathInside(parentPath, childPath) {
  const normalizedParent = normalizePathForComparison(parentPath);
  const normalizedChild = normalizePathForComparison(childPath);

  if (!normalizedParent || !normalizedChild) {
    return false;
  }

  const relativePath = path.relative(normalizedParent, normalizedChild);
  return relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath));
}

function isLikelyStandardInstallDir(exeDir) {
  if (process.platform !== 'win32') {
    return false;
  }

  const candidateRoots = [
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs') : null,
    process.env.ProgramFiles || null,
    process.env['ProgramFiles(x86)'] || null,
  ].filter(Boolean);

  return candidateRoots.some((rootPath) => isPathInside(rootPath, exeDir));
}

function pathHasMeaningfulEntries(targetPath) {
  if (!targetPath || !fs.existsSync(targetPath)) {
    return false;
  }

  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) {
    return true;
  }

  return fs.readdirSync(targetPath).length > 0;
}

function hasExistingStandardInstallState(app) {
  const userDataPath = typeof app?.getPath === 'function' ? app.getPath('userData') : null;
  const candidatePaths = [
    path.join(os.homedir(), '.devbox-pro'),
    userDataPath ? path.join(userDataPath, 'data') : null,
    userDataPath ? path.join(userDataPath, 'resources') : null,
  ].filter(Boolean);

  return candidatePaths.some((targetPath) => pathHasMeaningfulEntries(targetPath));
}

function getPortableRootFromEnv(app) {
  const envPortableDir = process.env.PORTABLE_EXECUTABLE_DIR;

  if (!envPortableDir) {
    return null;
  }

  if (hasExistingStandardInstallState(app)) {
    return null;
  }

  return path.normalize(envPortableDir);
}

function getPortableRoot(app) {
  const exePath = typeof app?.getPath === 'function' ? app.getPath('exe') : '';
  const envPortableRoot = getPortableRootFromEnv(app);

  if (exePath === cachedExePath && cachedPortableRoot !== undefined) {
    return cachedPortableRoot;
  }

  if (envPortableRoot) {
    cachedExePath = exePath;
    cachedPortableRoot = envPortableRoot;
    return cachedPortableRoot;
  }

  const exeDir = getExeDir(app);
  const flagPath = path.join(exeDir, 'portable.flag');
  const hasPortableFlag = fs.existsSync(flagPath);

  cachedExePath = exePath;
  cachedPortableRoot = hasPortableFlag && !isLikelyStandardInstallDir(exeDir) ? exeDir : null;
  return cachedPortableRoot;
}

function getDataPath(app) {
  const portableRoot = getPortableRoot(app);
  if (portableRoot) {
    return path.join(portableRoot, 'data');
  }

  return path.join(os.homedir(), '.devbox-pro');
}

function getResourcesPath(app) {
  const portableRoot = getPortableRoot(app);
  if (portableRoot) {
    return path.join(portableRoot, 'resources-user');
  }

  // Under Microsoft Store (MSIX), %APPDATA% (userData) is virtualized inside the package
  // container, so external terminals running CLI shims cannot see binaries stored there.
  // Store downloaded runtimes under ~/.devbox-pro/resources so both DevBox Pro and
  // external shells share the exact same non-virtualized path.
  if (process.windowsStore) {
    return path.join(os.homedir(), '.devbox-pro', 'resources');
  }

  return path.join(app.getPath('userData'), 'resources');
}

function getAppCachePath(app, ...segments) {
  const portableRoot = getPortableRoot(app);
  const basePath = portableRoot || app.getPath('userData');
  return segments.length > 0 ? path.join(basePath, ...segments) : basePath;
}

function __resetForTests() {
  cachedExePath = undefined;
  cachedPortableRoot = undefined;
}

module.exports = {
  getPortableRoot,
  getDataPath,
  getResourcesPath,
  getAppCachePath,
  __resetForTests,
};