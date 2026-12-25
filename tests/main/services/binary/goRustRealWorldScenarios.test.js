import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

require('../../../helpers/mockElectronCjs');

const os = require('os');
const path = require('path');
const fs = require('fs-extra');
const AdmZip = require('adm-zip');
const tar = require('tar');

const BinaryDownloadManager = require('../../../../src/main/services/BinaryDownloadManager');
const cliBinaries = require('../../../../src/main/services/cli/binaries');
const cliShims = require('../../../../src/main/services/cli/shims');

async function createGoWindowsZip(archivePath, versionStr = 'go1.27.5') {
  const zip = new AdmZip();
  zip.addFile('go/VERSION', Buffer.from(`${versionStr}\n`, 'utf8'));
  zip.addFile('go/bin/go.exe', Buffer.from('MZ-fake-go-exe', 'utf8'));
  zip.addFile('go/bin/gofmt.exe', Buffer.from('MZ-fake-gofmt-exe', 'utf8'));
  zip.addFile('go/src/fmt/print.go', Buffer.from('package fmt\n', 'utf8'));
  await fs.ensureDir(path.dirname(archivePath));
  zip.writeZip(archivePath);
}

async function createGoUnixTarGz(archivePath, tempStageDir, versionStr = 'go1.26.12') {
  const rootDir = path.join(tempStageDir, 'go');
  await fs.ensureDir(path.join(rootDir, 'bin'));
  await fs.writeFile(path.join(rootDir, 'VERSION'), `${versionStr}\n`, 'utf8');
  await fs.writeFile(path.join(rootDir, 'bin', 'go'), '#!/bin/sh\necho go\n', 'utf8');
  await fs.writeFile(path.join(rootDir, 'bin', 'gofmt'), '#!/bin/sh\necho gofmt\n', 'utf8');
  await fs.ensureDir(path.dirname(archivePath));
  await tar.c({ gzip: true, file: archivePath, cwd: tempStageDir }, ['go']);
}

async function createRustStandaloneTarGz(archivePath, tempStageDir, {
  folderName = 'rust-1.101.0-x86_64-pc-windows-gnu',
  isWin = true,
  includeCargo = true,
  includeRustfmt = true,
  includeMingw = true,
} = {}) {
  const rootDir = path.join(tempStageDir, folderName);
  const exe = isWin ? '.exe' : '';
  const components = ['rustc', 'rust-std-target'];
  if (includeCargo) components.push('cargo');
  if (includeRustfmt) components.push('rustfmt-preview');
  if (includeMingw) components.push('rust-mingw');

  await fs.ensureDir(rootDir);
  await fs.writeFile(path.join(rootDir, 'components'), `${components.join('\n')}\n`, 'utf8');
  await fs.writeFile(path.join(rootDir, 'install.sh'), '#!/bin/sh\n', 'utf8');
  await fs.writeFile(path.join(rootDir, 'rust-installer-version'), '3\n', 'utf8');

  // rustc component
  await fs.ensureDir(path.join(rootDir, 'rustc', 'bin'));
  await fs.writeFile(path.join(rootDir, 'rustc', 'manifest.in'), 'file:bin/rustc\n', 'utf8');
  await fs.writeFile(path.join(rootDir, 'rustc', 'bin', `rustc${exe}`), 'fake-rustc', 'utf8');

  // cargo component
  if (includeCargo) {
    await fs.ensureDir(path.join(rootDir, 'cargo', 'bin'));
    await fs.writeFile(path.join(rootDir, 'cargo', 'manifest.in'), 'file:bin/cargo\n', 'utf8');
    await fs.writeFile(path.join(rootDir, 'cargo', 'bin', `cargo${exe}`), 'fake-cargo', 'utf8');
  }

  // rust-std component
  await fs.ensureDir(path.join(rootDir, 'rust-std-target', 'lib', 'rustlib', 'target', 'lib'));
  await fs.writeFile(path.join(rootDir, 'rust-std-target', 'manifest.in'), 'file:lib/rustlib\n', 'utf8');
  await fs.writeFile(path.join(rootDir, 'rust-std-target', 'lib', 'rustlib', 'target', 'lib', 'libstd.rlib'), 'fake-rlib', 'utf8');

  // rustfmt-preview component
  if (includeRustfmt) {
    await fs.ensureDir(path.join(rootDir, 'rustfmt-preview', 'bin'));
    await fs.writeFile(path.join(rootDir, 'rustfmt-preview', 'manifest.in'), 'file:bin/rustfmt\n', 'utf8');
    await fs.writeFile(path.join(rootDir, 'rustfmt-preview', 'bin', `rustfmt${exe}`), 'fake-rustfmt', 'utf8');
  }

  // rust-mingw component (bundled Windows linker)
  if (includeMingw) {
    await fs.ensureDir(path.join(rootDir, 'rust-mingw', 'bin'));
    await fs.writeFile(path.join(rootDir, 'rust-mingw', 'manifest.in'), 'file:bin/gcc.exe\n', 'utf8');
    await fs.writeFile(path.join(rootDir, 'rust-mingw', 'bin', `gcc${exe}`), 'fake-gcc-linker', 'utf8');
  }

  await fs.ensureDir(path.dirname(archivePath));
  await tar.c({ gzip: true, file: archivePath, cwd: tempStageDir }, [folderName]);
}

describe('Go & Rust binaries — real-world end-to-end scenarios', () => {
  let tempRoot;
  let resourcesPath;
  let stageDir;
  let manager;

  beforeEach(async () => {
    vi.restoreAllMocks();
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'devboxpro-go-rust-'));
    resourcesPath = path.join(tempRoot, 'resources');
    stageDir = path.join(tempRoot, 'stage');
    await fs.ensureDir(resourcesPath);
    await fs.ensureDir(path.join(resourcesPath, 'downloads'));
    await fs.ensureDir(stageDir);

    manager = new BinaryDownloadManager();
    manager.resourcesPath = resourcesPath;
    manager.managers = {
      log: {
        system: vi.fn(),
        systemWarn: vi.fn(),
        systemError: vi.fn(),
      },
    };
    // Avoid worker thread issues during ZIP extraction in vitest by using AdmZip directly
    manager.extractZipAsync = async (zipPath, destPath) => {
      const zip = new AdmZip(zipPath);
      zip.extractAllTo(destPath, true);
    };
  });

  afterEach(async () => {
    await fs.remove(tempRoot).catch(() => {});
  });

  describe('Go full download, extraction, shims, and detection lifecycle', () => {
    it('installs Go 1.27 on Windows from a real nested ZIP archive, creates GOROOT shims, and detects it as installed', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      const progressEvents = [];
      manager.emitProgress = vi.fn((id, data) => progressEvents.push({ id, ...data }));

      manager.downloadFile = vi.fn(async (_url, destPath) => {
        await createGoWindowsZip(destPath, 'go1.27.5');
      });

      const result = await manager.downloadGo('1.27');

      expect(result).toEqual({
        success: true,
        version: '1.27',
        path: path.join(resourcesPath, 'go', '1.27', 'win'),
      });

      // Nested go/ directory was flattened
      expect(await fs.pathExists(path.join(resourcesPath, 'go', '1.27', 'win', 'bin', 'go.exe'))).toBe(true);
      expect(await fs.pathExists(path.join(resourcesPath, 'go', '1.27', 'win', 'bin', 'gofmt.exe'))).toBe(true);
      expect(await fs.pathExists(path.join(resourcesPath, 'go', '1.27', 'win', 'go'))).toBe(false);

      // Versioned wrapper shims created with GOROOT
      const goShimPath = path.join(resourcesPath, 'bin', 'go1.27.cmd');
      const gofmtShimPath = path.join(resourcesPath, 'bin', 'gofmt1.27.cmd');
      expect(await fs.pathExists(goShimPath)).toBe(true);
      expect(await fs.pathExists(gofmtShimPath)).toBe(true);
      const shimContent = await fs.readFile(goShimPath, 'utf8');
      expect(shimContent).toContain(`set "GOROOT=${path.join(resourcesPath, 'go', '1.27', 'win')}"`);

      // Downloaded archive cleaned up
      expect(await fs.pathExists(path.join(resourcesPath, 'downloads', manager.downloads.go['1.27'].win.filename))).toBe(false);

      // Installed detection reports Go 1.27 installed and other versions false
      const installed = await manager.getInstalledBinaries();
      expect(installed.go['1.27']).toBe(true);
      expect(installed.go['1.26']).toBe(false);

      // Progress lifecycle emitted starting -> extracting -> completed
      expect(progressEvents.some((e) => e.status === 'starting')).toBe(true);
      expect(progressEvents.some((e) => e.status === 'completed' && e.progress === 100)).toBe(true);
    });

    it('installs Go 1.26 on Linux from a real .tar.gz archive and detects it as installed', async () => {
      manager.getPlatform = vi.fn(() => 'linux');
      manager.downloadFile = vi.fn(async (_url, destPath) => {
        await createGoUnixTarGz(destPath, path.join(stageDir, 'go-unix'), 'go1.26.12');
      });

      const result = await manager.downloadGo('1.26');

      expect(result.success).toBe(true);
      expect(await fs.pathExists(path.join(resourcesPath, 'go', '1.26', 'linux', 'bin', 'go'))).toBe(true);
      expect(await fs.pathExists(path.join(resourcesPath, 'go', '1.26', 'linux', 'bin', 'gofmt'))).toBe(true);

      const installed = await manager.getInstalledBinaries();
      expect(installed.go['1.26']).toBe(true);
      expect(installed.go['1.27']).toBe(false);
    });

    it('cleans up partial directory and throws when Go archive is missing bin/go.exe', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      manager.downloadFile = vi.fn(async (_url, destPath) => {
        const zip = new AdmZip();
        zip.addFile('go/README.md', Buffer.from('corrupt archive without binary', 'utf8'));
        zip.writeZip(destPath);
      });

      await expect(manager.downloadGo('1.27')).rejects.toThrow(/Go 1\.27 installation is incomplete/i);
      expect(await fs.pathExists(path.join(resourcesPath, 'go', '1.27', 'win'))).toBe(false);
    });

    it('handles mid-download cancellation for Go cleanly', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      manager.downloadFile = vi.fn().mockResolvedValue(undefined);
      manager.checkCancelled = vi.fn().mockRejectedValue(Object.assign(new Error('Cancelled'), { cancelled: true }));

      const result = await manager.downloadGo('1.27');
      expect(result).toEqual({ success: false, cancelled: true });
    });
  });

  describe('Rust full standalone multi-component toolchain lifecycle', () => {
    it('extracts and merges official multi-component Rust .tar.gz on Windows (rustc, cargo, rust-std, rust-mingw, rustfmt)', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      manager.downloadFile = vi.fn(async (_url, destPath) => {
        await createRustStandaloneTarGz(destPath, path.join(stageDir, 'rust-win'), {
          folderName: 'rust-1.101.0-x86_64-pc-windows-gnu',
          isWin: true,
          includeCargo: true,
          includeRustfmt: true,
          includeMingw: true,
        });
      });

      const result = await manager.downloadRust('1.101');
      const rustRoot = path.join(resourcesPath, 'rust', '1.101', 'win');

      expect(result).toEqual({
        success: true,
        version: '1.101',
        path: rustRoot,
      });

      // Merged sysroot binaries and standard library
      expect(await fs.pathExists(path.join(rustRoot, 'bin', 'rustc.exe'))).toBe(true);
      expect(await fs.pathExists(path.join(rustRoot, 'bin', 'cargo.exe'))).toBe(true);
      expect(await fs.pathExists(path.join(rustRoot, 'bin', 'rustfmt.exe'))).toBe(true);
      expect(await fs.pathExists(path.join(rustRoot, 'bin', 'gcc.exe'))).toBe(true);
      expect(await fs.pathExists(path.join(rustRoot, 'lib', 'rustlib', 'target', 'lib', 'libstd.rlib'))).toBe(true);

      // Component dirs and installer metadata cleaned up
      expect(await fs.pathExists(path.join(rustRoot, 'rustc'))).toBe(false);
      expect(await fs.pathExists(path.join(rustRoot, 'cargo'))).toBe(false);
      expect(await fs.pathExists(path.join(rustRoot, 'components'))).toBe(false);
      expect(await fs.pathExists(path.join(rustRoot, 'install.sh'))).toBe(false);
      expect(await fs.pathExists(path.join(rustRoot, 'manifest.in'))).toBe(false);

      // Isolated cargo-home directory and versioned shims created
      expect(await fs.pathExists(path.join(rustRoot, 'cargo-home'))).toBe(true);
      const cargoShim = await fs.readFile(path.join(resourcesPath, 'bin', 'cargo1.101.cmd'), 'utf8');
      expect(cargoShim).toContain(`set "CARGO_HOME=${path.join(rustRoot, 'cargo-home')}"`);
      expect(await fs.pathExists(path.join(resourcesPath, 'bin', 'rustc1.101.cmd'))).toBe(true);
      expect(await fs.pathExists(path.join(resourcesPath, 'bin', 'rustfmt1.101.cmd'))).toBe(true);

      // Installed detection sees Rust 1.101 as installed
      const installed = await manager.getInstalledBinaries();
      expect(installed.rust['1.101']).toBe(true);
      expect(installed.rust['1.100']).toBe(false);
    });

    it('rejects and cleans up incomplete Rust archive missing cargo binary', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      manager.downloadFile = vi.fn(async (_url, destPath) => {
        await createRustStandaloneTarGz(destPath, path.join(stageDir, 'rust-incomplete'), {
          folderName: 'rust-1.101.0-x86_64-pc-windows-gnu',
          isWin: true,
          includeCargo: false,
          includeRustfmt: false,
          includeMingw: false,
        });
      });

      await expect(manager.downloadRust('1.101')).rejects.toThrow(/missing rustc or cargo/i);
      expect(await fs.pathExists(path.join(resourcesPath, 'rust', '1.101', 'win'))).toBe(false);
    });
  });

  describe('Custom archive imports via importBinary', () => {
    it('imports custom Go 1.28 ZIP and Rust 1.102 .tar.gz and detects both as custom installed versions', async () => {
      manager.getPlatform = vi.fn(() => 'win');

      const customGoZip = path.join(stageDir, 'go1.28.0.windows-amd64.zip');
      await createGoWindowsZip(customGoZip, 'go1.28.0');

      const customRustTar = path.join(stageDir, 'rust-1.102.0-x86_64-pc-windows-gnu.tar.gz');
      await createRustStandaloneTarGz(customRustTar, path.join(stageDir, 'rust-custom'), {
        folderName: 'rust-1.102.0-x86_64-pc-windows-gnu',
        isWin: true,
      });

      const goImport = await manager.importBinary('go', '1.28', customGoZip);
      const rustImport = await manager.importBinary('rust', '1.102', customRustTar);

      expect(goImport.success).toBe(true);
      expect(rustImport.success).toBe(true);

      const installed = await manager.getInstalledBinaries();
      expect(installed.go['1.28']).toBe(true);
      expect(installed.rust['1.102']).toBe(true);
    });
  });

  describe('Safe in-place updates preserving custom files', () => {
    it('detects outdated Go 1.27, flags custom go.env, and preserves go.env during updatePackage', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      const goDir = path.join(resourcesPath, 'go', '1.27', 'win');
      await fs.ensureDir(path.join(goDir, 'bin'));
      await fs.writeFile(path.join(goDir, 'bin', 'go.exe'), 'old-go', 'utf8');
      await fs.writeFile(path.join(goDir, 'go.env'), 'GOPROXY=https://proxy.corp.internal\n', 'utf8');
      await fs.writeJson(path.join(goDir, '.version-info.json'), { service: 'go', version: '1.27.0' });

      const details = await manager.getPackageVersionDetails('go', '1.27');
      expect(details.installed).toBe(true);
      expect(details.installedVersion).toBe('1.27.0');
      expect(details.configuredVersion).toBe('1.27.5');
      expect(details.hasUpdate).toBe(true);

      const mods = await manager.checkPackageModifications('go', '1.27');
      expect(mods.hasModifications).toBe(true);
      expect(mods.modifiedFiles).toContain('go.env');

      manager.downloadFile = vi.fn(async (_url, destPath) => {
        await createGoWindowsZip(destPath, 'go1.27.5');
      });

      const updateRes = await manager.updatePackage('go', '1.27', { preserveModifications: true });
      expect(updateRes.success).toBe(true);
      expect(updateRes.newVersion).toBe('1.27.5');

      // Custom go.env preserved and binary replaced
      expect(await fs.readFile(path.join(goDir, 'go.env'), 'utf8')).toBe('GOPROXY=https://proxy.corp.internal\n');
      expect(await fs.readFile(path.join(goDir, 'bin', 'go.exe'), 'utf8')).toBe('MZ-fake-go-exe');
      const updatedMeta = await fs.readJson(path.join(goDir, '.version-info.json'));
      expect(updatedMeta.version).toBe('1.27.5');
    }, 15000);

    it('detects custom Cargo binaries/config in cargo-home and preserves them during Rust updatePackage', async () => {
      manager.getPlatform = vi.fn(() => 'win');
      const rustDir = path.join(resourcesPath, 'rust', '1.101', 'win');
      await fs.ensureDir(path.join(rustDir, 'bin'));
      await fs.ensureDir(path.join(rustDir, 'cargo-home', 'bin'));
      await fs.writeFile(path.join(rustDir, 'bin', 'rustc.exe'), 'old-rustc', 'utf8');
      await fs.writeFile(path.join(rustDir, 'bin', 'cargo.exe'), 'old-cargo', 'utf8');
      await fs.writeFile(path.join(rustDir, 'cargo-home', 'bin', 'cargo-watch.exe'), 'user-cargo-watch', 'utf8');
      await fs.writeFile(path.join(rustDir, 'cargo-home', 'config.toml'), '[build]\njobs = 4\n', 'utf8');
      await fs.writeJson(path.join(rustDir, '.version-info.json'), { service: 'rust', version: '1.100.9' });

      const details = await manager.getPackageVersionDetails('rust', '1.101');
      expect(details.hasUpdate).toBe(true);

      const mods = await manager.checkPackageModifications('rust', '1.101');
      expect(mods.hasModifications).toBe(true);
      expect(mods.customPackages).toContain('cargo-watch.exe');
      expect(mods.modifiedFiles).toContain('cargo-home/config.toml');

      manager.downloadFile = vi.fn(async (_url, destPath) => {
        await createRustStandaloneTarGz(destPath, path.join(stageDir, 'rust-update'), {
          folderName: 'rust-1.101.0-x86_64-pc-windows-gnu',
          isWin: true,
        });
      });

      const updateRes = await manager.updatePackage('rust', '1.101', { preserveModifications: true });
      expect(updateRes.success).toBe(true);
      expect(updateRes.newVersion).toBe('1.101.0');

      // Both user cargo-home tools and config survived the toolchain upgrade
      expect(await fs.readFile(path.join(rustDir, 'cargo-home', 'bin', 'cargo-watch.exe'), 'utf8')).toBe('user-cargo-watch');
      expect(await fs.readFile(path.join(rustDir, 'cargo-home', 'config.toml'), 'utf8')).toBe('[build]\njobs = 4\n');
      expect(await fs.readFile(path.join(rustDir, 'bin', 'rustc.exe'), 'utf8')).toBe('fake-rustc');
    }, 15000);
  });

  describe('Polyglot project CLI environment & direct shims', () => {
    it('builds a polyglot project env with GOROOT, CARGO_HOME, and PATH for PHP + Node + Go + Rust', async () => {
      const platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
      const exe = process.platform === 'win32' ? '.exe' : '';

      const goBinDir = path.join(resourcesPath, 'go', '1.27', platform, 'bin');
      const rustBinDir = path.join(resourcesPath, 'rust', '1.101', platform, 'bin');
      await fs.ensureDir(goBinDir);
      await fs.ensureDir(rustBinDir);
      await fs.writeFile(path.join(goBinDir, `go${exe}`), 'fake-go');
      await fs.writeFile(path.join(rustBinDir, `rustc${exe}`), 'fake-rustc');
      await fs.writeFile(path.join(rustBinDir, `cargo${exe}`), 'fake-cargo');

      const store = new Map();
      const cliContext = {
        resourcesPath,
        configStore: {
          get: (k, def) => (store.has(k) ? store.get(k) : def),
          set: (k, v) => store.set(k, v),
          delete: (k) => store.delete(k),
        },
        ...cliBinaries,
      };

      const env = cliContext.buildProjectEnv({
        phpVersion: '8.4',
        services: {
          go: true,
          goVersion: '1.27',
          rust: true,
          rustVersion: '1.101',
        },
      });

      expect(env.GOROOT).toBe(path.join(resourcesPath, 'go', '1.27', platform));
      expect(env.CARGO_HOME).toBe(path.join(resourcesPath, 'rust', '1.101', platform, 'cargo-home'));
      expect(env.PATH).toContain(goBinDir);
      expect(env.PATH).toContain(rustBinDir);
      expect(env.PATH).toContain(path.join(resourcesPath, 'rust', '1.101', platform, 'cargo-home', 'bin'));
    });

    it('installs and removes direct CLI shims for go, gofmt, rustc, and cargo', async () => {
      const cliDir = path.join(tempRoot, 'cli');
      const store = new Map();
      const cliContext = {
        resourcesPath,
        configStore: {
          get: (k, def) => (store.has(k) ? store.get(k) : def),
          set: (k, v) => store.set(k, v),
          delete: (k) => store.delete(k),
        },
        getCliPath: () => cliDir,
        getProjectsFilePath: () => path.join(cliDir, 'projects.json'),
        syncProjectsFile: vi.fn().mockResolvedValue(undefined),
        ...cliBinaries,
        ...cliShims,
      };

      await cliContext.installDirectShims();

      const ext = process.platform === 'win32' ? '.cmd' : '';
      for (const cmd of ['go', 'gofmt', 'rustc', 'cargo']) {
        const shimPath = path.join(cliDir, `${cmd}${ext}`);
        expect(await fs.pathExists(shimPath)).toBe(true);
        const content = await fs.readFile(shimPath, 'utf8');
        expect(content).toContain(resourcesPath);
      }

      await cliContext.removeDirectShims();

      for (const cmd of ['go', 'gofmt', 'rustc', 'cargo']) {
        expect(await fs.pathExists(path.join(cliDir, `${cmd}${ext}`))).toBe(false);
      }
    });
  });
});
