const path = require('path');
const fs = require('fs-extra');
const tar = require('tar');
const { Worker } = require('worker_threads');
const { spawn } = require('child_process');

module.exports = {
  async extractArchive(archivePath, destPath, id, options = {}) {
    this.emitProgress(id, { status: 'extracting', progress: 0 });

    const ext = path.extname(archivePath).toLowerCase();
    const basename = path.basename(archivePath).toLowerCase();

    await fs.ensureDir(destPath);

    if (ext === '.zip') {
      const isValidZip = await this.validateZipFile(archivePath);
      if (!isValidZip) {
        const fileStart = await fs.readFile(archivePath, { encoding: 'utf8', flag: 'r' }).catch(() => '');
        const first500 = fileStart.slice(0, 500).toLowerCase();
        if (first500.includes('<!doctype') || first500.includes('<html')) {
          throw new Error('Downloaded file is HTML instead of ZIP. The download source may be blocking automated downloads or the URL is invalid.');
        }
        throw new Error('Invalid ZIP file. The download may have been corrupted or blocked.');
      }
      await this.extractZipAsync(archivePath, destPath, id);
    } else if (basename.endsWith('.tar.gz') || ext === '.tgz') {
      const strip = typeof options.strip === 'number'
        ? options.strip
        : await this.getTarStripCount(archivePath);
      await this.extractTarGzWithProgress(archivePath, destPath, id, {
        strip,
        filter: options.filter,
      });
    } else if (basename.endsWith('.tar.xz') || ext === '.txz') {
      await this.extractTarXzWithSystemTar(archivePath, destPath);
    } else if (basename.endsWith('.tar.zst') || ext === '.tzst') {
      await this.extractTarZstWithSystemTar(archivePath, destPath);
    }

    this.emitProgress(id, { status: 'extracting', progress: 100 });
  },

  async extractTarGzWithProgress(archivePath, destPath, id, { strip = 0, filter } = {}) {
    const stat = await fs.stat(archivePath).catch(() => null);
    const totalBytes = stat?.size || 0;

    if (!totalBytes) {
      await tar.x({
        file: archivePath,
        cwd: destPath,
        strip,
        ...(typeof filter === 'function' ? { filter } : {}),
      });
      return;
    }

    let bytesRead = 0;
    let lastReportedProgress = 0;

    const readStream = fs.createReadStream(archivePath);
    readStream.on('data', (chunk) => {
      bytesRead += chunk.length;
      const pct = Math.min(99, Math.round((bytesRead / totalBytes) * 100));
      if (pct > lastReportedProgress) {
        lastReportedProgress = pct;
        this.emitProgress(id, { status: 'extracting', progress: pct });
      }
    });

    await tar.x({
      input: readStream,
      cwd: destPath,
      strip,
      ...(typeof filter === 'function' ? { filter } : {}),
    });
  },

  async getTarStripCount(archivePath) {
    let firstSegment = null;
    let hasNestedEntries = false;
    let hasRootFiles = false;

    await tar.t({
      file: archivePath,
      onentry: (entry) => {
        if (!entry?.path || entry.type === 'Directory') {
          return;
        }

        const normalizedPath = String(entry.path).replace(/\\/g, '/').replace(/^\.\//, '');
        const segments = normalizedPath.split('/').filter(Boolean);

        if (segments.length <= 1) {
          hasRootFiles = true;
          return;
        }

        hasNestedEntries = true;
        if (firstSegment === null) {
          firstSegment = segments[0];
          return;
        }

        if (firstSegment !== segments[0]) {
          firstSegment = false;
        }
      },
    });

    if (hasRootFiles || !hasNestedEntries || !firstSegment) {
      return 0;
    }

    return 1;
  },

  async extractTarXzWithSystemTar(archivePath, destPath) {
    if (process.platform === 'win32') {
      throw new Error('Automatic .tar.xz extraction is not supported on Windows.');
    }

    const strip = await this.getTarXzStripCount(archivePath);
    const args = [`--strip-components=${strip}`, '-xJf', archivePath, '-C', destPath];

    await new Promise((resolve, reject) => {
      const proc = spawn('tar', args, {
        windowsHide: true,
        shell: false,
      });

      let stderr = '';

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('error', (error) => {
        reject(error);
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve();
          return;
        }

        reject(new Error(stderr.trim() || `tar exited with code ${code}`));
      });
    });
  },

  async getTarXzStripCount(archivePath) {
    const entries = await new Promise((resolve, reject) => {
      const proc = spawn('tar', ['-tJf', archivePath], {
        windowsHide: true,
        shell: false,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('error', (error) => {
        reject(error);
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve(stdout.split(/\r?\n/).filter(Boolean));
          return;
        }

        reject(new Error(stderr.trim() || `tar exited with code ${code}`));
      });
    });

    let firstSegment = null;
    let hasNestedEntries = false;
    let hasRootFiles = false;

    for (const entryPath of entries) {
      const normalizedPath = String(entryPath).replace(/\\/g, '/').replace(/^\.\//, '');
      const segments = normalizedPath.split('/').filter(Boolean);

      if (segments.length <= 1) {
        hasRootFiles = true;
        continue;
      }

      hasNestedEntries = true;
      if (firstSegment === null) {
        firstSegment = segments[0];
        continue;
      }

      if (firstSegment !== segments[0]) {
        firstSegment = false;
      }
    }

    if (hasRootFiles || !hasNestedEntries || !firstSegment) {
      return 0;
    }

    return 1;
  },

  async extractTarZstWithSystemTar(archivePath, destPath) {
    if (process.platform === 'win32') {
      throw new Error('Automatic .tar.zst extraction is not supported on Windows.');
    }

    const strip = await this.getTarZstStripCount(archivePath);
    const args = [`--strip-components=${strip}`, '--zstd', '-xf', archivePath, '-C', destPath];

    await new Promise((resolve, reject) => {
      const proc = spawn('tar', args, {
        windowsHide: true,
        shell: false,
      });

      let stderr = '';

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('error', (error) => {
        reject(error);
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve();
          return;
        }

        reject(new Error(stderr.trim() || `tar exited with code ${code}`));
      });
    });
  },

  async getTarZstStripCount(archivePath) {
    const entries = await new Promise((resolve, reject) => {
      const proc = spawn('tar', ['--zstd', '-tf', archivePath], {
        windowsHide: true,
        shell: false,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('error', (error) => {
        reject(error);
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve(stdout.split(/\r?\n/).filter(Boolean));
          return;
        }

        reject(new Error(stderr.trim() || `tar exited with code ${code}`));
      });
    });

    let firstSegment = null;
    let hasNestedEntries = false;
    let hasRootFiles = false;

    for (const entryPath of entries) {
      const normalizedPath = String(entryPath).replace(/\\/g, '/').replace(/^\.\//, '');
      const segments = normalizedPath.split('/').filter(Boolean);

      if (segments.length <= 1) {
        hasRootFiles = true;
        continue;
      }

      hasNestedEntries = true;
      if (firstSegment === null) {
        firstSegment = segments[0];
        continue;
      }

      if (firstSegment !== segments[0]) {
        firstSegment = false;
      }
    }

    if (hasRootFiles || !hasNestedEntries || !firstSegment) {
      return 0;
    }

    return 1;
  },

  async validateZipFile(filePath) {
    try {
      const buffer = Buffer.alloc(4);
      const fd = await fs.open(filePath, 'r');
      await new Promise((resolve, reject) => {
        require('fs').read(fd, buffer, 0, 4, 0, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      await fs.close(fd);
      return buffer[0] === 0x50 && buffer[1] === 0x4B;
    } catch (err) {
      this.managers?.log?.systemError('Error validating ZIP file', { error: err.message });
      return false;
    }
  },

  async extractZipAsync(archivePath, destPath, id) {
    return new Promise((resolve, reject) => {
      try {
        // Worker threads cannot execute scripts from inside an ASAR archive.
        // When packaged, resolve the worker to its unpacked location (app.asar.unpacked).
        const rawWorkerPath = path.join(__dirname, '..', 'extractWorker.js');
        const workerPath = rawWorkerPath.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);

        const worker = new Worker(workerPath, {
          workerData: { archivePath, destPath },
        });

        this.activeWorkers.set(id, { worker, reject, destPath });

        worker.on('message', (message) => {
          if (message.type === 'progress') {
            this.emitProgress(id, { status: 'extracting', progress: message.progress });
          } else if (message.type === 'done') {
            this.activeWorkers.delete(id);
            resolve();
          } else if (message.type === 'error') {
            this.activeWorkers.delete(id);
            reject(new Error(message.error));
          }
        });

        worker.on('error', (error) => {
          this.activeWorkers.delete(id);
          reject(error);
        });

        worker.on('exit', (code) => {
          this.activeWorkers.delete(id);
          if (code !== 0) {
            reject(new Error(`Worker stopped with exit code ${code}`));
          }
        });
      } catch (error) {
        reject(error);
      }
    });
  },
};