const path = require('path');
const fs = require('fs-extra');
const unzipper = require('unzipper');
const { spawn } = require('child_process');

module.exports = {
  async downloadPostgresql(version = '17') {
    const id = `postgresql-${version}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.postgresql[version]?.[platform];

    this.ensureAutomatedDownloadAvailable(downloadInfo, `PostgreSQL ${version}`, platform);

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'postgresql', version, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);

      this.emitProgress(id, { status: 'extracting', progress: 0 });
      const directory = await unzipper.Open.file(downloadPath);
      const totalFiles = directory.files.length;
      let processed = 0;

      for (const file of directory.files) {
        if (file.path.includes('pgAdmin') || file.path.toLowerCase().endsWith('.asar')) {
          processed++;
          continue;
        }

        const targetPath = path.join(extractPath, file.path);
        if (file.type === 'Directory') {
          await fs.ensureDir(targetPath);
        } else {
          await fs.ensureDir(path.dirname(targetPath));
          await new Promise((resolve, reject) => {
            file.stream()
              .pipe(fs.createWriteStream(targetPath))
              .on('finish', resolve)
              .on('error', reject);
          });
        }

        processed++;
        if (processed % 200 === 0) {
          const pct = Math.round((processed / totalFiles) * 90);
          this.emitProgress(id, { status: 'extracting', progress: pct });
        }
      }

      this.emitProgress(id, { status: 'extracting', progress: 95 });

      const pgsqlDir = path.join(extractPath, 'pgsql');
      if (await fs.pathExists(pgsqlDir)) {
        await fs.copy(pgsqlDir, extractPath, { overwrite: true });
        await fs.remove(pgsqlDir);
      }

      await fs.remove(downloadPath);
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true, version };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError(`Failed to download PostgreSQL ${version}`, { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  getPostgresqlBinPath(version = '17') {
    const platform = this.getPlatform();
    return path.join(this.resourcesPath, 'postgresql', version, platform, 'bin');
  },

  async downloadPython(version = '3.13') {
    const id = `python-${version}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.python[version]?.[platform];

    if (!downloadInfo) {
      throw new Error(`Python ${version} not available for ${platform}`);
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'python', version, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);

      if (platform === 'win') {
        const majorMinor = version.replace('.', '').replace('.', '');
        const pthFile = path.join(extractPath, `python${majorMinor}._pth`);
        if (await fs.pathExists(pthFile)) {
          let content = await fs.readFile(pthFile, 'utf8');
          content = content.replace('#import site', 'import site');
          await fs.writeFile(pthFile, content);
        }
      }

      await this.bootstrapPip(extractPath, platform, id);

      await fs.remove(downloadPath);
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true, version };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError(`Failed to download Python ${version}`, { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  async bootstrapPip(pythonDir, platform, id) {
    const pyExe = platform === 'win' ? 'python.exe' : 'bin/python3';
    const pythonPath = path.join(pythonDir, pyExe);

    if (!await fs.pathExists(pythonPath)) {
      this.managers?.log?.systemWarn('Cannot bootstrap pip: Python executable not found');
      return;
    }

    try {
      this.emitProgress(id, { status: 'installing_pip', progress: 85, message: 'Installing pip...' });

      const getPipPath = path.join(pythonDir, 'get-pip.py');
      const getPipUrl = 'https://bootstrap.pypa.io/get-pip.py';
      const getPipId = `${id}-getpip`;

      try {
        await this.downloadFile(getPipUrl, getPipPath, getPipId);
        this.emitProgress(getPipId, { status: 'completed', progress: 100 });
      } catch (err) {
        this.emitProgress(getPipId, { status: 'error', error: err.message });
        throw err;
      }

      await new Promise((resolve, reject) => {
        const proc = spawn(pythonPath, [getPipPath, '--no-warn-script-location'], {
          cwd: pythonDir,
          windowsHide: true,
          env: { ...process.env },
        });

        let stderr = '';
        proc.stdout.on('data', () => { });
        proc.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        proc.on('close', (code) => {
          if (code === 0) {
            resolve();
            return;
          }

          reject(new Error(`get-pip.py failed with code ${code}: ${stderr}`));
        });

        proc.on('error', (err) => {
          reject(new Error(`Failed to run get-pip.py: ${err.message}`));
        });
      });

      await fs.remove(getPipPath);

      this.managers?.log?.system?.('pip bootstrapped successfully');
    } catch (error) {
      this.managers?.log?.systemWarn?.('Failed to bootstrap pip', { error: error.message });
    }
  },

  getPythonPath(version = '3.13') {
    const platform = this.getPlatform();
    const pyDir = path.join(this.resourcesPath, 'python', version, platform);
    const pyExe = platform === 'win' ? 'python.exe' : 'bin/python3';
    return path.join(pyDir, pyExe);
  },

  async runPip(version = '3.13', args = [], onOutput = null) {
    const pyPath = this.getPythonPath(version);
    const pipArgs = ['-m', 'pip', ...args];

    if (!await fs.pathExists(pyPath)) {
      throw new Error(`Python ${version} is not installed`);
    }

    return new Promise((resolve, reject) => {
      const proc = spawn(pyPath, pipArgs, {
        windowsHide: true,
        shell: false,
      });
      let stdout = '';
      let stderr = '';
      proc.stdout.on('data', (data) => {
        stdout += data;
        onOutput?.(data.toString().trim(), 'stdout');
      });
      proc.stderr.on('data', (data) => {
        stderr += data;
        onOutput?.(data.toString().trim(), 'stderr');
      });
      proc.on('close', (code) => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || `pip exited with code ${code}`)));
      proc.on('error', reject);
    });
  },

  async downloadMongodb(version = '8.0') {
    const id = `mongodb-${version}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.mongodb[version]?.[platform];

    if (!downloadInfo) {
      throw new Error(`MongoDB ${version} not available for ${platform}`);
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'mongodb', version, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);

      const contents = await fs.readdir(extractPath);
      const extractedDir = contents.find((entry) => entry.startsWith('mongodb-'));
      if (extractedDir) {
        const srcPath = path.join(extractPath, extractedDir);
        const files = await fs.readdir(srcPath);
        for (const file of files) {
          await fs.move(path.join(srcPath, file), path.join(extractPath, file), { overwrite: true });
        }
        await fs.remove(srcPath);
      }

      await this.downloadMongosh(version);
      await this.downloadMongoTools(version);

      await fs.remove(downloadPath);
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true, version };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError(`Failed to download MongoDB ${version}`, { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  async downloadMongosh(mongoVersion = '8.0') {
    const id = `mongosh-${mongoVersion}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.mongosh?.latest?.[platform];

    if (!downloadInfo) {
      return { success: false, error: 'mongosh not available for this platform' };
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'mongodb', mongoVersion, platform);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);

      const contents = await fs.readdir(extractPath);
      const mongoshDir = contents.find((entry) => entry.startsWith('mongosh-'));
      if (mongoshDir) {
        const srcBin = path.join(extractPath, mongoshDir, 'bin');
        const destBin = path.join(extractPath, 'bin');
        if (await fs.pathExists(srcBin)) {
          const binFiles = await fs.readdir(srcBin);
          for (const file of binFiles) {
            await fs.move(path.join(srcBin, file), path.join(destBin, file), { overwrite: true });
          }
        }
        await fs.remove(path.join(extractPath, mongoshDir));
      }

      await fs.remove(downloadPath);
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemWarn('Failed to download mongosh', { error: error.message });
      return { success: false, error: error.message };
    }
  },

  async downloadMongoTools(mongoVersion = '8.0') {
    const id = `mongotools-${mongoVersion}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.mongotools?.latest?.[platform];

    if (!downloadInfo) {
      return { success: false, error: 'MongoDB Database Tools not available for this platform' };
    }

    this.ensureAutomatedDownloadAvailable(downloadInfo, 'MongoDB Database Tools', platform);

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'mongodb', mongoVersion, platform);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);

      // Move tools binaries from nested directory into the main bin folder
      const contents = await fs.readdir(extractPath);
      const toolsDir = contents.find((entry) => entry.startsWith('mongodb-database-tools'));
      if (toolsDir) {
        const srcBin = path.join(extractPath, toolsDir, 'bin');
        const destBin = path.join(extractPath, 'bin');
        if (await fs.pathExists(srcBin)) {
          const binFiles = await fs.readdir(srcBin);
          for (const file of binFiles) {
            await fs.move(path.join(srcBin, file), path.join(destBin, file), { overwrite: true });
          }
        }
        await fs.remove(path.join(extractPath, toolsDir));
      }

      await fs.remove(downloadPath);
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemWarn('Failed to download MongoDB Database Tools', { error: error.message });
      return { success: false, error: error.message };
    }
  },

  getMongodbBinPath(version = '8.0') {
    const platform = this.getPlatform();
    return path.join(this.resourcesPath, 'mongodb', version, platform, 'bin');
  },

  async downloadSqlite(version = '3') {
    const normalizedVersion = version || '3';
    const id = 'sqlite';
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.sqlite[normalizedVersion]?.[platform];

    if (!downloadInfo || downloadInfo.url === 'builtin') {
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true, builtin: true, version: normalizedVersion };
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'sqlite', normalizedVersion, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);
      await fs.remove(downloadPath);

      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true, version: normalizedVersion };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError('Failed to download SQLite', { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  getSqlitePath(version = '3') {
    const platform = this.getPlatform();
    const sqliteDir = path.join(this.resourcesPath, 'sqlite', version, platform);
    const sqliteExe = platform === 'win' ? 'sqlite3.exe' : 'sqlite3';
    return path.join(sqliteDir, sqliteExe);
  },

  async downloadMinio() {
    const id = 'minio';
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.minio?.latest?.[platform];

    if (!downloadInfo) {
      throw new Error(`MinIO not available for ${platform}`);
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const minioDir = path.join(this.resourcesPath, 'minio', platform);
      await fs.ensureDir(minioDir);

      const destPath = path.join(minioDir, downloadInfo.filename);

      await this.downloadFile(downloadInfo.url, destPath, id);
      await this.checkCancelled(id, destPath);

      if (platform !== 'win') {
        await fs.chmod(destPath, '755');
      }

      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError('Failed to download MinIO', { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  getMinioPath() {
    const platform = this.getPlatform();
    const minioDir = path.join(this.resourcesPath, 'minio', platform);
    const minioExe = platform === 'win' ? 'minio.exe' : 'minio';
    return path.join(minioDir, minioExe);
  },

  async downloadMemcached(version = '1.6') {
    const id = `memcached-${version}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.memcached[version]?.[platform];

    if (!downloadInfo) {
      throw new Error(`Memcached ${version} not available for ${platform}`);
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'memcached', version, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);

      const contents = await fs.readdir(extractPath);
      const extractedDir = contents.find((entry) => entry.startsWith('memcached-'));
      if (extractedDir) {
        const srcPath = path.join(extractPath, extractedDir);
        const stat = await fs.stat(srcPath);
        if (stat.isDirectory()) {
          const files = await fs.readdir(srcPath);
          for (const file of files) {
            await fs.move(path.join(srcPath, file), path.join(extractPath, file), { overwrite: true });
          }
          await fs.remove(srcPath);
        }
      }

      if (platform === 'win') {
        const binPath = path.join(extractPath, 'bin');
        if (await fs.pathExists(binPath)) {
          const binFiles = await fs.readdir(binPath);
          for (const file of binFiles) {
            await fs.move(path.join(binPath, file), path.join(extractPath, file), { overwrite: true });
          }
          await fs.remove(binPath);
        }
      }

      await fs.remove(downloadPath);
      this.emitProgress(id, { status: 'completed', progress: 100 });
      return { success: true, version };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError(`Failed to download Memcached ${version}`, { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  getMemcachedPath(version = '1.6') {
    const platform = this.getPlatform();
    const memcachedDir = path.join(this.resourcesPath, 'memcached', version, platform);
    const memcachedExe = platform === 'win' ? 'memcached.exe' : 'memcached';
    return path.join(memcachedDir, memcachedExe);
  },

  async downloadGo(version = '1.27') {
    const id = `go-${version}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.go?.[version]?.[platform];

    if (!downloadInfo) {
      throw new Error(`Go ${version} not available for ${platform}`);
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'go', version, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id);

      // Go Windows ZIP extracts a nested "go/" folder; flatten it if present
      const nestedGoDir = path.join(extractPath, 'go');
      if (await fs.pathExists(nestedGoDir)) {
        const stat = await fs.stat(nestedGoDir);
        if (stat.isDirectory()) {
          const files = await fs.readdir(nestedGoDir);
          for (const file of files) {
            await fs.move(path.join(nestedGoDir, file), path.join(extractPath, file), { overwrite: true });
          }
          await fs.remove(nestedGoDir);
        }
      }

      const goExe = platform === 'win' ? 'go.exe' : 'go';
      if (!await fs.pathExists(path.join(extractPath, 'bin', goExe))) {
        await fs.remove(extractPath);
        throw new Error(`Go ${version} installation is incomplete after extraction. Please try downloading it again.`);
      }

      await this.setupGoEnvironment(version, extractPath);
      await fs.remove(downloadPath);

      this.emitProgress(id, { status: 'completed', progress: 100 });
      return {
        success: true,
        version,
        path: extractPath,
      };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError(`Failed to download Go ${version}`, { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  async setupGoEnvironment(version, goPath) {
    const platform = this.getPlatform();
    const binDir = path.join(this.resourcesPath, 'bin');
    await fs.ensureDir(binDir);

    if (platform === 'win') {
      const goExe = path.join(goPath, 'bin', 'go.exe');
      const gofmtExe = path.join(goPath, 'bin', 'gofmt.exe');

      const goBat = `@echo off\nset "GOROOT=${goPath}"\n"${goExe}" %*`;
      const gofmtBat = `@echo off\nset "GOROOT=${goPath}"\n"${gofmtExe}" %*`;

      await fs.writeFile(path.join(binDir, `go${version}.cmd`), goBat);
      await fs.writeFile(path.join(binDir, `gofmt${version}.cmd`), gofmtBat);
      return;
    }

    const goBin = path.join(goPath, 'bin', 'go');
    const gofmtBin = path.join(goPath, 'bin', 'gofmt');

    try {
      await fs.chmod(goBin, 0o755);
      if (await fs.pathExists(gofmtBin)) {
        await fs.chmod(gofmtBin, 0o755);
      }
      await fs.symlink(goBin, path.join(binDir, `go${version}`));
      await fs.symlink(gofmtBin, path.join(binDir, `gofmt${version}`));
    } catch {
      // Ignore existing symlink errors
    }
  },

  getGoBinPath(version = '1.27') {
    const platform = this.getPlatform();
    return path.join(this.resourcesPath, 'go', version, platform, 'bin');
  },

  getGoPath(version = '1.27') {
    const platform = this.getPlatform();
    const goExe = platform === 'win' ? 'go.exe' : 'go';
    return path.join(this.getGoBinPath(version), goExe);
  },

  async downloadRust(version = '1.101') {
    const id = `rust-${version}`;
    const platform = this.getPlatform();
    const downloadInfo = this.downloads.rust?.[version]?.[platform];

    if (!downloadInfo) {
      throw new Error(`Rust ${version} not available for ${platform}`);
    }

    try {
      this.emitProgress(id, { status: 'starting', progress: 0 });

      const downloadPath = path.join(this.resourcesPath, 'downloads', downloadInfo.filename);
      const extractPath = path.join(this.resourcesPath, 'rust', version, platform);

      await fs.remove(extractPath);
      await fs.ensureDir(extractPath);

      await this.downloadFile(downloadInfo.url, downloadPath, id);
      await this.checkCancelled(id, downloadPath);
      await this.extractArchive(downloadPath, extractPath, id, {
        strip: 1,
        // Skip rust-docs (~20,000+ offline HTML files) which slows down Windows NTFS extraction drastically
        filter: (entryPath) => !/(^|\/)rust-docs(\/|$)/.test(String(entryPath).replace(/\\/g, '/')),
      });

      this.emitProgress(id, { status: 'extracting', progress: 95, message: 'Organizing Rust toolchain...' });
      await this.normalizeRustToolchainStructure(extractPath);

      const rustcExe = platform === 'win' ? 'rustc.exe' : 'rustc';
      const cargoExe = platform === 'win' ? 'cargo.exe' : 'cargo';
      const hasRustc = await fs.pathExists(path.join(extractPath, 'bin', rustcExe));
      const hasCargo = await fs.pathExists(path.join(extractPath, 'bin', cargoExe));

      if (!hasRustc || !hasCargo) {
        await fs.remove(extractPath);
        throw new Error(`Rust ${version} installation is incomplete after extraction (missing rustc or cargo). Please try downloading it again.`);
      }

      await this.setupRustEnvironment(version, extractPath);
      await fs.remove(downloadPath);

      this.emitProgress(id, { status: 'completed', progress: 100 });
      return {
        success: true,
        version,
        path: extractPath,
      };
    } catch (error) {
      if (error.cancelled) {
        return { success: false, cancelled: true };
      }
      this.managers?.log?.systemError(`Failed to download Rust ${version}`, { error: error.message });
      this.emitProgress(id, { status: 'error', error: error.message });
      throw error;
    }
  },

  async normalizeRustToolchainStructure(extractPath) {
    // If there is a single top-level rust-* directory (e.g. from a ZIP import), unwrap it first
    const topEntries = await fs.readdir(extractPath);
    if (topEntries.length === 1) {
      const singlePath = path.join(extractPath, topEntries[0]);
      const stat = await fs.stat(singlePath).catch(() => null);
      if (stat && stat.isDirectory() && topEntries[0] !== 'bin') {
        const innerEntries = await fs.readdir(singlePath);
        for (const item of innerEntries) {
          await fs.move(path.join(singlePath, item), path.join(extractPath, item), { overwrite: true });
        }
        await fs.remove(singlePath);
      }
    }

    // Official Rust standalone tarballs contain a "components" file listing subdirectories
    // (rustc, cargo, rust-std-*, rust-mingw, clippy-preview, rustfmt-preview, etc.).
    // Merge each component's payload into extractPath so bin/, lib/, libexec/, share/ form a valid sysroot.
    const componentsFile = path.join(extractPath, 'components');
    let componentNames = [];

    if (await fs.pathExists(componentsFile)) {
      const content = await fs.readFile(componentsFile, 'utf8');
      componentNames = content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    } else {
      // Fallback: detect standard Rust component folders if components manifest is absent
      const currentEntries = await fs.readdir(extractPath);
      const knownPrefixes = ['rustc', 'cargo', 'rust-std-', 'rust-mingw', 'clippy', 'rustfmt', 'rust-analyzer'];
      for (const entry of currentEntries) {
        if (knownPrefixes.some((prefix) => entry === prefix || entry.startsWith(prefix))) {
          const full = path.join(extractPath, entry);
          const stat = await fs.stat(full).catch(() => null);
          if (stat && stat.isDirectory()) {
            componentNames.push(entry);
          }
        }
      }
    }

    if (componentNames.length === 0) {
      return;
    }

    const mergeDirFast = async (srcDir, destDir) => {
      if (!await fs.pathExists(destDir)) {
        await fs.move(srcDir, destDir, { overwrite: true });
        return;
      }

      const entries = await fs.readdir(srcDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === 'manifest.in') continue;
        const src = path.join(srcDir, entry.name);
        const dest = path.join(destDir, entry.name);
        if (entry.isDirectory()) {
          await mergeDirFast(src, dest);
        } else {
          await fs.move(src, dest, { overwrite: true });
        }
      }
    };

    for (const component of componentNames) {
      const componentDir = path.join(extractPath, component);
      if (!await fs.pathExists(componentDir)) {
        continue;
      }

      if (component === 'rust-docs' || component.startsWith('rust-docs-')) {
        await fs.remove(componentDir);
        continue;
      }

      const stat = await fs.stat(componentDir).catch(() => null);
      if (!stat || !stat.isDirectory()) {
        continue;
      }

      const subEntries = await fs.readdir(componentDir, { withFileTypes: true });
      for (const subEntry of subEntries) {
        if (subEntry.name === 'manifest.in') {
          continue;
        }
        const src = path.join(componentDir, subEntry.name);
        const dest = path.join(extractPath, subEntry.name);
        if (subEntry.isDirectory()) {
          await mergeDirFast(src, dest);
        } else {
          await fs.move(src, dest, { overwrite: true });
        }
      }

      await fs.remove(componentDir);
    }

    // Clean up installer metadata files
    for (const installerFile of ['components', 'install.sh', 'rust-installer-version']) {
      const filePath = path.join(extractPath, installerFile);
      if (await fs.pathExists(filePath)) {
        await fs.remove(filePath).catch(() => {});
      }
    }
  },

  async setupRustEnvironment(version, rustPath) {
    const platform = this.getPlatform();
    const binDir = path.join(this.resourcesPath, 'bin');
    await fs.ensureDir(binDir);

    const cargoHome = path.join(rustPath, 'cargo-home');
    await fs.ensureDir(cargoHome);

    if (platform === 'win') {
      const rustcExe = path.join(rustPath, 'bin', 'rustc.exe');
      const cargoExe = path.join(rustPath, 'bin', 'cargo.exe');
      const rustfmtExe = path.join(rustPath, 'bin', 'rustfmt.exe');

      const makeBat = (exePath) => `@echo off\nset "CARGO_HOME=${cargoHome}"\nset "PATH=${path.join(rustPath, 'bin')};${path.join(cargoHome, 'bin')};%PATH%"\n"${exePath}" %*`;

      await fs.writeFile(path.join(binDir, `rustc${version}.cmd`), makeBat(rustcExe));
      await fs.writeFile(path.join(binDir, `cargo${version}.cmd`), makeBat(cargoExe));
      if (await fs.pathExists(rustfmtExe)) {
        await fs.writeFile(path.join(binDir, `rustfmt${version}.cmd`), makeBat(rustfmtExe));
      }
      return;
    }

    const rustcBin = path.join(rustPath, 'bin', 'rustc');
    const cargoBin = path.join(rustPath, 'bin', 'cargo');
    const rustfmtBin = path.join(rustPath, 'bin', 'rustfmt');

    try {
      await fs.chmod(rustcBin, 0o755);
      await fs.chmod(cargoBin, 0o755);
      await fs.symlink(rustcBin, path.join(binDir, `rustc${version}`));
      await fs.symlink(cargoBin, path.join(binDir, `cargo${version}`));
      if (await fs.pathExists(rustfmtBin)) {
        await fs.chmod(rustfmtBin, 0o755);
        await fs.symlink(rustfmtBin, path.join(binDir, `rustfmt${version}`));
      }
    } catch {
      // Ignore existing symlink errors
    }
  },

  getRustBinPath(version = '1.101') {
    const platform = this.getPlatform();
    return path.join(this.resourcesPath, 'rust', version, platform, 'bin');
  },

  getRustcPath(version = '1.101') {
    const platform = this.getPlatform();
    const rustcExe = platform === 'win' ? 'rustc.exe' : 'rustc';
    return path.join(this.getRustBinPath(version), rustcExe);
  },

  getCargoPath(version = '1.101') {
    const platform = this.getPlatform();
    const cargoExe = platform === 'win' ? 'cargo.exe' : 'cargo';
    return path.join(this.getRustBinPath(version), cargoExe);
  },
};