const path = require('path');
const fs = require('fs-extra');
const { spawn } = require('child_process');
const { isPortAvailable, findAvailablePort } = require('../../utils/PortUtils');
const { PRODUCTION_MYSQL } = require('../../../shared/deploymentMode');

function isMySql57(version) {
  return String(version || '').startsWith('5.7');
}

function getRequiredMySqlShareAssets(shareDir, version) {
  if (isMySql57(version)) {
    return [path.join(shareDir, 'errmsg-utf8.txt')];
  }

  return [path.join(shareDir, 'messages_to_error_log.txt')];
}

function getMySqlWindowsTuningConfig(version) {
  const lines = ['innodb_buffer_pool_size=128M'];

  if (isMySql57(version)) {
    lines.push('innodb_log_file_size=64M');
    lines.push('innodb_log_files_in_group=2');
  } else {
    lines.push('innodb_redo_log_capacity=100M');
  }

  lines.push('max_connections=100');
  lines.push('loose-mysqlx=0');
  lines.push('skip-log-bin');

  return lines.join('\n');
}

// Helper function to spawn a process hidden on Windows
function spawnHidden(command, args, options = {}) {
  if (process.platform === 'win32') {
    return spawn(command, args, { ...options, windowsHide: true });
  } else {
    return spawn(command, args, { ...options, detached: true });
  }
}

module.exports = {
  // MySQL
  async startMySQL(version = '8.4', startupOptions = {}) {
    const {
      attemptedRedoRecovery = false,
      attemptedDataDictionaryRecovery = false,
      allowAdoptExisting = true,
    } = startupOptions;
    const mysqlPath = this.getMySQLPath(version);
    const mysqldPath = path.join(mysqlPath, 'bin', process.platform === 'win32' ? 'mysqld.exe' : 'mysqld');

    await this.ensureWindowsRuntimeDlls(mysqlPath, `MySQL ${version}`);

    if (!await fs.pathExists(mysqldPath)) {
      this.managers.log?.systemError(`MySQL ${version} binary not found. Please download MySQL from the Binary Manager.`);
      const status = this.serviceStatus.get('mysql');
      status.status = 'not_installed';
      status.error = `MySQL ${version} binary not found. Please download from Binary Manager.`;
      return;
    }

    const processKey = this.getProcessKey('mysql', version);
    if (this.processes.has(processKey)) {
      return;
    }

    const dataPath = this.getDataPath();
    const dataDir = path.join(dataPath, 'mysql', version, 'data');
    const configPath = path.join(dataPath, 'mysql', version, 'my.cnf');
    const legacyDataDir = this.getLegacyMySQLDataDir(version);
    const shareMessagesPath = path.join(mysqlPath, 'share', 'messages_to_error_log.txt');

    const status = this.serviceStatus.get('mysql');
    const defaultPort = this.getVersionPort('mysql', version, this.serviceConfigs.mysql.defaultPort);
    let port = defaultPort;

    if (!await isPortAvailable(port)) {
      const healthyExpectedPort = await this.checkPortOpen(defaultPort);
      const noTrackedMysql = (this.runningVersions.get('mysql')?.size || 0) === 0;
      const isManagedMysql = healthyExpectedPort
        && allowAdoptExisting
        && ((status?.status === 'error' && status.version === version) || noTrackedMysql)
        && await this.isManagedServiceListeningOnPort('mysql', version, defaultPort);
      if (isManagedMysql) {
        this.serviceConfigs.mysql.actualPort = defaultPort;
        this.runningVersions.get('mysql').set(version, { port: defaultPort, startedAt: new Date() });
        status.port = defaultPort;
        status.version = version;
        status.status = 'running';
        status.error = null;
        status.startedAt = Date.now();
        return;
      }

      port = await findAvailablePort(defaultPort, 100);
      if (!port) {
        throw new Error(`Could not find available port for MySQL starting from ${defaultPort}`);
      }
    }

    this.serviceConfigs.mysql.actualPort = port;

    await fs.ensureDir(dataDir);

    const adoptedLegacyData = await this.maybeAdoptLegacyMySQLData(version, dataDir);

    const isInitialized = await fs.pathExists(path.join(dataDir, 'mysql'));

    if (!isInitialized) {
      try {
        await this.initializeMySQLData(mysqlPath, dataDir, version);
      } catch (error) {
        this.managers.log?.systemError('MySQL initialization failed', { error: error.message });
        const status = this.serviceStatus.get('mysql');
        status.status = 'error';
        status.error = `Initialization failed: ${error.message}`;
        return;
      }
    }

    // Clean stale PID file from a previous crash to prevent startup failures
    const pidFile = path.join(dataDir, 'mysql.pid');
    try {
      if (await fs.pathExists(pidFile)) {
        const stalePid = (await fs.readFile(pidFile, 'utf8')).trim();
        if (stalePid && !this.isProcessAlive(parseInt(stalePid, 10))) {
          this.managers.log?.systemInfo(`Removing stale MySQL PID file (PID ${stalePid} is not running)`, { pidFile });
          await fs.remove(pidFile);
        }
      }
    } catch (error) {
      // PID cleanup is best-effort
    }

    const initFile = await this.createCredentialsInitFile('mysql', version);

    await fs.ensureDir(path.dirname(configPath));
    await this.createMySQLConfig(configPath, dataDir, port, version, initFile);

    let proc;
    let startupStdout = '';
    let startupStderr = '';
    if (process.platform === 'win32') {
      proc = spawnHidden(mysqldPath, [`--defaults-file=${configPath}`], {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      proc.stdout?.on('data', (data) => {
        startupStdout = this.appendProcessOutputSnippet(startupStdout, data);
        this.managers.log?.service('mysql', data.toString());
      });

      proc.stderr?.on('data', (data) => {
        startupStderr = this.appendProcessOutputSnippet(startupStderr, data);
        this.managers.log?.service('mysql', data.toString(), 'error');
      });

      proc.on('error', (error) => {
        this.managers.log?.systemError('MySQL process error', { error: error.message });
        this.logServiceStartupFailure('MySQL', version, {
          error: error.message, configPath, mysqlPath, dataDir,
          stdout: startupStdout, stderr: startupStderr,
        });
        const status = this.serviceStatus.get('mysql');
        status.status = 'error';
        status.error = error.message;
      });

      proc.on('exit', (code) => {
        const status = this.serviceStatus.get('mysql');
        this.processes.delete(processKey);
        if (code !== 0 || (status.status !== 'running' && (startupStdout || startupStderr))) {
          this.logServiceStartupFailure('MySQL', version, {
            code, configPath, mysqlPath, dataDir,
            stdout: startupStdout, stderr: startupStderr,
          });
        }
        if (status.status === 'running') {
          status.status = 'stopped';
          this.runningVersions.get('mysql')?.delete(version);
        }
      });
    } else {
      proc = spawn(mysqldPath, [`--defaults-file=${configPath}`], {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      });

      proc.stdout.on('data', (data) => {
        startupStdout = this.appendProcessOutputSnippet(startupStdout, data);
        this.managers.log?.service('mysql', data.toString());
      });

      proc.stderr.on('data', (data) => {
        startupStderr = this.appendProcessOutputSnippet(startupStderr, data);
        this.managers.log?.service('mysql', data.toString(), 'error');
      });

      proc.on('error', (error) => {
        this.managers.log?.systemError('MySQL process error', { error: error.message });
        this.logServiceStartupFailure('MySQL', version, {
          error: error.message, configPath, mysqlPath, dataDir,
          stdout: startupStdout, stderr: startupStderr,
        });
        const status = this.serviceStatus.get('mysql');
        status.status = 'error';
        status.error = error.message;
      });

      proc.on('exit', (code) => {
        const status = this.serviceStatus.get('mysql');
        this.processes.delete(processKey);
        if (code !== 0 || (status.status !== 'running' && (startupStdout || startupStderr))) {
          this.logServiceStartupFailure('MySQL', version, {
            code, configPath, mysqlPath, dataDir,
            stdout: startupStdout, stderr: startupStderr,
          });
        }
        if (status.status === 'running') {
          status.status = 'stopped';
          this.runningVersions.get('mysql')?.delete(version);
        }
      });
    }

    this.processes.set(processKey, proc);
    status.port = port;
    status.version = version;

    this.runningVersions.get('mysql').set(version, { port, startedAt: new Date() });

    const startupFailurePromise = new Promise((_, reject) => {
      proc.once('error', (error) => {
        const currentStatus = this.serviceStatus.get('mysql');
        if (currentStatus?.status === 'running') {
          return;
        }
        reject(error);
      });

      proc.once('exit', async (code, signal) => {
        const currentStatus = this.serviceStatus.get('mysql');
        if (currentStatus?.status === 'running') {
          return;
        }

        let errorLogTail = '';
        try {
          errorLogTail = await this.getMySQLErrorLogTail(dataDir, 80);
        } catch {
          // Ignore log-tail lookup failures while building the startup error.
        }

        const startupFailureLine = this.extractMySqlStartupFailureLine(errorLogTail);
        const detail = [
          startupFailureLine,
          code !== null && code !== undefined ? `exit code ${code}` : null,
          signal ? `signal ${signal}` : null,
        ].filter(Boolean).join(' | ');

        reject(new Error(detail ? `MySQL exited before becoming ready: ${detail}` : 'MySQL exited before becoming ready'));
      });
    });

    try {
      await Promise.race([
        this.waitForService('mysql', 60000),
        startupFailurePromise,
      ]);
      status.status = 'running';
      status.startedAt = Date.now();
    } catch (error) {
      const errorLogTail = await this.getMySQLErrorLogTail(dataDir, 80);

      if (!attemptedRedoRecovery && await this.hasRecoverableMySQLRedoCorruption(dataDir)) {
        try {
          await this.recoverCorruptMySQLRedoLogs(version, dataDir);
          this.runningVersions.get('mysql').delete(version);
          status.status = 'stopped';
          status.error = null;
          status.startedAt = null;
          status.pid = null;
          return this.startMySQL(version, {
            attemptedRedoRecovery: true,
            attemptedDataDictionaryRecovery,
          });
        } catch (recoveryError) {
          this.managers.log?.systemError(`MySQL ${version} redo recovery failed`, {
            error: recoveryError.message, dataDir,
          });
        }
      }

      if (!attemptedDataDictionaryRecovery && await this.hasRecoverableMySQLDataDictionaryFailure(dataDir)) {
        try {
          const recovered = await this.recoverCorruptMySQLDataDictionary(version, dataDir, mysqlPath);
          if (recovered) {
            this.runningVersions.get('mysql').delete(version);
            status.status = 'stopped';
            status.error = null;
            status.startedAt = null;
            status.pid = null;
            return this.startMySQL(version, {
              attemptedRedoRecovery,
              attemptedDataDictionaryRecovery: true,
            });
          }
        } catch (recoveryError) {
          this.managers.log?.systemError(`MySQL ${version} data dictionary recovery failed`, {
            error: recoveryError.message, dataDir,
          });
        }
      }

      this.managers.log?.systemError(`MySQL ${version} failed to start`, {
        error: error.message,
        errorLogTail: errorLogTail || undefined,
      });
      const startupFailureLine = this.extractMySqlStartupFailureLine(errorLogTail);
      status.status = 'error';
      status.error = startupFailureLine
        ? `Failed to start. ${startupFailureLine}`
        : 'Failed to start within timeout. Check logs for details.';
      this.runningVersions.get('mysql').delete(version);
        throw error;
    }
  },

  // Start MySQL directly without credential verification
  async startMySQLDirect(version = '8.4') {
    const mysqlPath = this.getMySQLPath(version);
    const mysqldPath = path.join(mysqlPath, 'bin', process.platform === 'win32' ? 'mysqld.exe' : 'mysqld');

    await this.ensureWindowsRuntimeDlls(mysqlPath, `MySQL ${version}`);

    if (!await fs.pathExists(mysqldPath)) {
      throw new Error(`MySQL ${version} binary not found`);
    }

    const dataPath = this.getDataPath();
    const dataDir = path.join(dataPath, 'mysql', version, 'data');
    const configPath = path.join(dataPath, 'mysql', version, 'my.cnf');

    const defaultPort = this.getVersionPort('mysql', version, this.serviceConfigs.mysql.defaultPort);
    let port = defaultPort;

    if (!await isPortAvailable(port)) {
      port = await findAvailablePort(defaultPort, 100);
      if (!port) {
        throw new Error(`Could not find available port for MySQL`);
      }
    }

    this.serviceConfigs.mysql.actualPort = port;

    const initFile = await this.createCredentialsInitFile('mysql', version);
    await this.createMySQLConfig(configPath, dataDir, port, version, initFile);

    let proc;
    if (process.platform === 'win32') {
      proc = spawnHidden(mysqldPath, [`--defaults-file=${configPath}`], {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } else {
      proc = spawn(mysqldPath, [`--defaults-file=${configPath}`], {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      });
    }

    let startupStdout = '';
    let startupStderr = '';

    proc.stdout?.on('data', (data) => {
      startupStdout = this.appendProcessOutputSnippet(startupStdout, data);
      this.managers.log?.service('mysql', data.toString());
    });
    proc.stderr?.on('data', (data) => {
      startupStderr = this.appendProcessOutputSnippet(startupStderr, data);
      this.managers.log?.service('mysql', data.toString(), 'error');
    });
    proc.on('error', (error) => {
      this.managers.log?.systemError('MySQL process error', { error: error.message });
      this.logServiceStartupFailure('MySQL', version, {
        error: error.message, configPath, mysqlPath, dataDir,
        stdout: startupStdout, stderr: startupStderr,
      });
    });
    proc.on('exit', (code) => {
      const status = this.serviceStatus.get('mysql');
      if (code !== 0 || (status.status !== 'running' && (startupStdout || startupStderr))) {
        this.logServiceStartupFailure('MySQL', version, {
          code, configPath, mysqlPath, dataDir,
          stdout: startupStdout, stderr: startupStderr,
        });
      }
      if (status.status === 'running') {
        status.status = 'stopped';
        this.runningVersions.get('mysql')?.delete(version);
      }
    });

    this.processes.set(this.getProcessKey('mysql', version), proc);
    const status = this.serviceStatus.get('mysql');
    status.port = port;
    status.version = version;

    this.runningVersions.get('mysql').set(version, { port, startedAt: new Date() });

    await this.waitForService('mysql', 60000);
    status.status = 'running';
    status.startedAt = Date.now();
  },

  async startMySQLWithSkipGrant(version = '8.4', initFile = null) {
    const mysqlPath = this.getMySQLPath(version);
    const mysqldPath = path.join(mysqlPath, 'bin', process.platform === 'win32' ? 'mysqld.exe' : 'mysqld');

    await this.ensureWindowsRuntimeDlls(mysqlPath, `MySQL ${version}`);

    if (!await fs.pathExists(mysqldPath)) {
      throw new Error(`MySQL ${version} binary not found`);
    }

    const processKey = this.getProcessKey('mysql', version);
    const existingProc = this.processes.get(processKey);
    if (existingProc) {
      await this.killProcess(existingProc);
      this.processes.delete(processKey);
    }

    const dataPath = this.getDataPath();
    const dataDir = path.join(dataPath, 'mysql', version, 'data');

    const defaultPort = this.getVersionPort('mysql', version, this.serviceConfigs.mysql.defaultPort);
    let port = defaultPort;

    if (!await isPortAvailable(port)) {
      port = await findAvailablePort(defaultPort, 100);
    }

    this.serviceConfigs.mysql.actualPort = port;

    const configPath = path.join(dataPath, 'mysql', version, 'my_skipgrant.cnf');
    await this.createMySQLConfigWithSkipGrant(configPath, dataDir, port, version, initFile);

    let proc;
    if (process.platform === 'win32') {
      proc = spawnHidden(mysqldPath, [`--defaults-file=${configPath}`], {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } else {
      proc = spawn(mysqldPath, [`--defaults-file=${configPath}`], {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      });
    }

    proc.stdout?.on('data', () => {});
    proc.stderr?.on('data', () => {});

    this.processes.set(this.getProcessKey('mysql', version), proc);
    const status = this.serviceStatus.get('mysql');
    status.port = port;
    status.version = version;

    this.runningVersions.get('mysql').set(version, { port, startedAt: new Date() });

    await this.waitForNamedPipeReady(`MYSQL_${version.replace(/\./g, '')}_SKIP`, 30000);
    status.status = 'running';
  },

  async initializeMySQLData(mysqlPath, dataDir, version = '8.4') {
    const mysqldPath = path.join(mysqlPath, 'bin', process.platform === 'win32' ? 'mysqld.exe' : 'mysqld');
    const shareDir = path.join(mysqlPath, 'share');
    const requiredShareAssets = getRequiredMySqlShareAssets(shareDir, version);

    await this.ensureWindowsRuntimeDlls(mysqlPath, `MySQL ${version}`);

    const shareAssetChecks = await Promise.all(requiredShareAssets.map((assetPath) => fs.pathExists(assetPath)));
    if (!shareAssetChecks.some(Boolean)) {
      const expectedAssets = requiredShareAssets
        .map((assetPath) => path.relative(mysqlPath, assetPath).replace(/\\/g, '/'))
        .join(' or ');
      throw new Error(`MySQL ${version} installation is incomplete (missing ${expectedAssets}). Please re-download from Binary Manager.`);
    }

    await fs.emptyDir(dataDir);

    return new Promise((resolve, reject) => {
      const args = [
        '--initialize-insecure',
        `--basedir=${mysqlPath}`,
        `--datadir=${dataDir}`,
        '--console'
      ];

      const proc = spawn(mysqldPath, args, {
        cwd: mysqlPath,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';
      let settled = false;

      proc.stdout?.on('data', (data) => { stdout += data.toString(); });
      proc.stderr.on('data', (data) => { stderr += data.toString(); });

      proc.on('error', (error) => {
        if (settled) return;
        settled = true;
        reject(new Error(`MySQL initialization failed to launch: ${error.message}`));
      });

      proc.on('exit', (code) => {
        if (settled) return;
        settled = true;
        if (code === 0) {
          resolve();
        } else {
          const details = [stderr.trim(), stdout.trim()].filter(Boolean).join(' | ');
          const suffix = details ? `: ${details}` : ` (exit code ${code}, no output captured)`;
          reject(new Error(`MySQL initialization failed${suffix}`));
        }
      });
    });
  },

  async createMySQLConfig(configPath, dataDir, port, version = '8.4', initFile = null) {
    const isWindows = process.platform === 'win32';
    const mysqlPath = this.getMySQLPath(version);

    const initFileLine = initFile ? `init-file=${this.quoteConfigPath(initFile)}\n` : '';

    const settings = this.configStore?.get('settings', {}) || {};
    const timezone = settings.serverTimezone || 'UTC';
    const timezoneOffset = this.getTimezoneOffset(timezone);
    const isProd = settings.deploymentMode === 'production';

    // Production MySQL tuning overrides
    const prodConfig = isProd ? [
      `# Production mode optimizations`,
      `skip-name-resolve=${PRODUCTION_MYSQL['skip-name-resolve']}`,
      `max_connections=${PRODUCTION_MYSQL['max_connections']}`,
      `innodb_buffer_pool_size=${PRODUCTION_MYSQL['innodb_buffer_pool_size']}`,
      `innodb_flush_log_at_trx_commit=${PRODUCTION_MYSQL['innodb_flush_log_at_trx_commit']}`,
      `slow_query_log=${PRODUCTION_MYSQL['slow_query_log']}`,
      `long_query_time=${PRODUCTION_MYSQL['long_query_time']}`,
    ].join('\n') + '\n' : '';

    let config;
    if (isWindows) {
      const tuningConfig = getMySqlWindowsTuningConfig(version);
      config = `[mysqld]
    basedir=${this.quoteConfigPath(mysqlPath)}
    datadir=${this.quoteConfigPath(dataDir)}
port=${port}
bind-address=127.0.0.1
enable-named-pipe=ON
socket=MYSQL_${version.replace(/\./g, '')}
    pid-file=${this.quoteConfigPath(path.join(dataDir, 'mysql.pid'))}
    log-error=${this.quoteConfigPath(path.join(dataDir, 'error.log'))}
default-time-zone='${timezoneOffset}'
${initFileLine}${tuningConfig}
${prodConfig}
[client]
port=${port}
`;
    } else {
      config = `[mysqld]
    datadir=${this.quoteConfigPath(dataDir)}
port=${port}
bind-address=127.0.0.1
    socket=${this.quoteConfigPath(path.join(dataDir, 'mysql.sock'))}
    pid-file=${this.quoteConfigPath(path.join(dataDir, 'mysql.pid'))}
    log-error=${this.quoteConfigPath(path.join(dataDir, 'error.log'))}
default-time-zone='${timezoneOffset}'
${initFileLine}${prodConfig}
[client]
port=${port}
    socket=${this.quoteConfigPath(path.join(dataDir, 'mysql.sock'))}
`;
    }

    await fs.writeFile(configPath, config);
  },

  async createMySQLConfigWithSkipGrant(configPath, dataDir, port, version = '8.4', initFile = null) {
    const mysqlPath = this.getMySQLPath(version);
    const isWindows = process.platform === 'win32';

    const initFileLine = initFile ? `init-file=${this.quoteConfigPath(initFile)}\n` : '';

    let config;
    if (isWindows) {
      const tuningConfig = getMySqlWindowsTuningConfig(version);
      config = `[mysqld]
    basedir=${this.quoteConfigPath(mysqlPath)}
    datadir=${this.quoteConfigPath(dataDir)}
port=${port}
bind-address=127.0.0.1
enable-named-pipe=ON
socket=MYSQL_${version.replace(/\./g, '')}_SKIP
    pid-file=${this.quoteConfigPath(path.join(dataDir, 'mysql_skip.pid'))}
    log-error=${this.quoteConfigPath(path.join(dataDir, 'error_skip.log'))}
skip-grant-tables
${initFileLine}${tuningConfig}

[client]
port=${port}
`;
    } else {
      config = `[mysqld]
    datadir=${this.quoteConfigPath(dataDir)}
port=${port}
bind-address=127.0.0.1
    socket=${this.quoteConfigPath(path.join(dataDir, 'mysql_skip.sock'))}
    pid-file=${this.quoteConfigPath(path.join(dataDir, 'mysql_skip.pid'))}
    log-error=${this.quoteConfigPath(path.join(dataDir, 'error_skip.log'))}
skip-grant-tables
${initFileLine}
[client]
port=${port}
    socket=${this.quoteConfigPath(path.join(dataDir, 'mysql_skip.sock'))}
`;
    }

    await fs.ensureDir(path.dirname(configPath));
    await fs.writeFile(configPath, config);
  },

  async syncCredentialsToAllVersions(newUser, newPassword, oldPassword = '') {
    const results = { mysql: [], mariadb: [] };

    this.managers.log?.systemInfo(`Database credentials changed: user=${newUser}, password=${newPassword ? 'set' : 'empty'}`);

    if (this.managers.database?.dbConfig) {
      this.managers.database.dbConfig.user = newUser;
      this.managers.database.dbConfig.password = newPassword;
    }

    const runningMySql = this.runningVersions.get('mysql');
    const mysqlVersionsToRestart = runningMySql ? Array.from(runningMySql.keys()) : [];
    if (mysqlVersionsToRestart.length === 0) {
      const mysqlStatus = this.serviceStatus.get('mysql');
      if (mysqlStatus?.status === 'running' && mysqlStatus.version) {
        mysqlVersionsToRestart.push(mysqlStatus.version);
      }
    }

    for (const version of mysqlVersionsToRestart) {
      try {
        this.managers.log?.systemInfo(`Restarting MySQL ${version} to apply new credentials...`);
        const stopResult = await this.stopService('mysql', version);
        if (stopResult && stopResult.success === false) {
          throw new Error(stopResult.error || `Failed to stop MySQL ${version}`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        const startResult = await this.startService('mysql', version, { allowAdoptExisting: false });
        if (startResult && startResult.success === false) {
          throw new Error(startResult.error || `Failed to start MySQL ${version}`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        results.mysql.push({ version, success: true });
      } catch (error) {
        this.managers.log?.systemError(`Failed to restart MySQL ${version}`, { error: error.message });
        results.mysql.push({ version, success: false, error: error.message });
      }
    }

    const runningMariaDB = this.runningVersions.get('mariadb');
    const mariadbVersionsToRestart = runningMariaDB ? Array.from(runningMariaDB.keys()) : [];
    if (mariadbVersionsToRestart.length === 0) {
      const mariaStatus = this.serviceStatus.get('mariadb');
      if (mariaStatus?.status === 'running' && mariaStatus.version) {
        mariadbVersionsToRestart.push(mariaStatus.version);
      }
    }

    for (const version of mariadbVersionsToRestart) {
      try {
        this.managers.log?.systemInfo(`Restarting MariaDB ${version} to apply new credentials...`);
        const stopResult = await this.stopService('mariadb', version);
        if (stopResult && stopResult.success === false) {
          throw new Error(stopResult.error || `Failed to stop MariaDB ${version}`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        const startResult = await this.startService('mariadb', version);
        if (startResult && startResult.success === false) {
          throw new Error(startResult.error || `Failed to start MariaDB ${version}`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        results.mariadb.push({ version, success: true });
      } catch (error) {
        this.managers.log?.systemError(`Failed to restart MariaDB ${version}`, { error: error.message });
        results.mariadb.push({ version, success: false, error: error.message });
      }
    }

    const failed = [...results.mysql, ...results.mariadb].filter((entry) => !entry.success);
    return {
      ...results,
      success: failed.length === 0,
      error: failed.length > 0
        ? failed.map((entry) => `${entry.version}: ${entry.error || 'Failed to restart'}`).join('; ')
        : null,
    };
  },

  async updateMySQLCredentials(clientPath, port, newUser, newPassword, currentPassword) {
    const escapedUser = this.escapeMySqlStringLiteral(newUser);
    const escapedPassword = this.escapeMySqlStringLiteral(newPassword);
    const queries = [
      `ALTER USER '${escapedUser}'@'localhost' IDENTIFIED BY '${escapedPassword}'`,
      `ALTER USER '${escapedUser}'@'127.0.0.1' IDENTIFIED BY '${escapedPassword}'`,
      `FLUSH PRIVILEGES`,
    ];

    for (const query of queries) {
      await this.runMySQLQuery(clientPath, port, newUser, currentPassword, query);
    }
  },

  async createMySQLCredentialResetInitFile(user, password) {
    const dataPath = this.getDataPath();
    const initFile = path.join(dataPath, 'mysql_credential_reset.sql');

    const escapedUser = this.escapeMySqlStringLiteral(user);
    const escapedPassword = this.escapeMySqlStringLiteral(password);
    const sql = `
-- Reset credentials
ALTER USER '${escapedUser}'@'localhost' IDENTIFIED BY '${escapedPassword}';
ALTER USER '${escapedUser}'@'127.0.0.1' IDENTIFIED BY '${escapedPassword}';
FLUSH PRIVILEGES;
`;

    await fs.writeFile(initFile, sql);
    return initFile;
  },

  async createCredentialsInitFile(serviceName, version) {
    const dataPath = this.getDataPath();
    const initFile = path.join(dataPath, serviceName, version, 'credentials_init.sql');

    const settings = this.configStore?.get('settings', {}) || {};
    const dbUser = settings.dbUser || 'root';
    const dbPassword = settings.dbPassword || '';

    await fs.ensureDir(path.dirname(initFile));

    const escapedUser = this.escapeMySqlStringLiteral(dbUser);
    const escapedPassword = this.escapeMySqlStringLiteral(dbPassword);

    const sqlLines = [
      '-- Auto-generated credentials from DevBox Pro ConfigStore',
      '-- This file runs on every startup to ensure credentials match settings',
      '',
      "-- Create users if they don't exist (fresh install case)",
      `CREATE USER IF NOT EXISTS '${escapedUser}'@'localhost' IDENTIFIED BY '${escapedPassword}';`,
      `CREATE USER IF NOT EXISTS '${escapedUser}'@'127.0.0.1' IDENTIFIED BY '${escapedPassword}';`,
      `CREATE USER IF NOT EXISTS '${escapedUser}'@'%' IDENTIFIED BY '${escapedPassword}';`,
      '',
      '-- Update password for existing users (handles password change case)',
      `ALTER USER '${escapedUser}'@'localhost' IDENTIFIED BY '${escapedPassword}';`,
      `ALTER USER '${escapedUser}'@'127.0.0.1' IDENTIFIED BY '${escapedPassword}';`,
      `ALTER USER '${escapedUser}'@'%' IDENTIFIED BY '${escapedPassword}';`,
      '',
      '-- Grant all privileges',
      `GRANT ALL PRIVILEGES ON *.* TO '${escapedUser}'@'localhost' WITH GRANT OPTION;`,
      `GRANT ALL PRIVILEGES ON *.* TO '${escapedUser}'@'127.0.0.1' WITH GRANT OPTION;`,
      `GRANT ALL PRIVILEGES ON *.* TO '${escapedUser}'@'%' WITH GRANT OPTION;`,
      '',
      'FLUSH PRIVILEGES;',
      ''
    ];
    const sql = sqlLines.join('\n');

    await fs.writeFile(initFile, sql, 'utf8');
    return initFile;
  },

  async runMySQLQuery(clientPath, port, user, password, query) {
    return new Promise((resolve, reject) => {
      const args = [
        `-h127.0.0.1`,
        `-P${port}`,
        `-u${user}`,
        '-N',
        '-B',
        '-e',
        query,
      ];

      if (password) {
        args.splice(3, 0, `-p${password}`);
      }

      const proc = spawn(clientPath, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let stderr = '';
      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          if (stderr.includes('ERROR')) {
            reject(new Error(stderr));
          } else {
            resolve();
          }
        }
      });

      proc.on('error', reject);
    });
  },

  /**
   * Convert IANA timezone name to UTC offset string for MySQL compatibility.
   */
  getTimezoneOffset(timezone) {
    const knownOffsets = {
      'UTC': '+00:00',
      'Asia/Manila': '+08:00',
      'Asia/Singapore': '+08:00',
      'Asia/Shanghai': '+08:00',
      'Asia/Hong_Kong': '+08:00',
      'Asia/Tokyo': '+09:00',
      'Asia/Seoul': '+09:00',
      'Asia/Dubai': '+04:00',
      'Asia/Kolkata': '+05:30',
      'Asia/Jakarta': '+07:00',
      'America/New_York': '-05:00',
      'America/Chicago': '-06:00',
      'America/Denver': '-07:00',
      'America/Los_Angeles': '-08:00',
      'America/Sao_Paulo': '-03:00',
      'Europe/London': '+00:00',
      'Europe/Paris': '+01:00',
      'Europe/Berlin': '+01:00',
      'Europe/Moscow': '+03:00',
      'Australia/Sydney': '+10:00',
      'Australia/Melbourne': '+10:00',
      'Pacific/Auckland': '+12:00',
    };

    if (knownOffsets[timezone]) {
      return knownOffsets[timezone];
    }

    try {
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        timeZoneName: 'shortOffset',
      });

      const parts = formatter.formatToParts(now);
      const tzPart = parts.find(p => p.type === 'timeZoneName');

      if (tzPart && tzPart.value) {
        const match = tzPart.value.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
        if (match) {
          const sign = match[1];
          const hours = match[2].padStart(2, '0');
          const minutes = match[3] || '00';
          return `${sign}${hours}:${minutes}`;
        }
      }
    } catch (e) {
      this.managers?.log?.systemWarn(`Invalid timezone: ${timezone}, falling back to UTC`);
    }

    return '+00:00';
  },
};
