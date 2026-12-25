const fs = require('fs-extra');
const path = require('path');
const { spawn } = require('child_process');
const { isPortAvailable, findAvailablePort, getProcessOnPort } = require('../../utils/PortUtils');
const { SERVICE_VERSIONS } = require('../../../shared/serviceConfig');

async function waitForPortsReleased(httpPort, httpsPort, timeoutMs = 8000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    const httpAvailable = await isPortAvailable(httpPort);
    const httpsAvailable = await isPortAvailable(httpsPort);
    if (httpAvailable && httpsAvailable) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return await isPortAvailable(httpPort) && await isPortAvailable(httpsPort);
}

async function waitForPortReleased(port, timeoutMs = 8000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    if (await isPortAvailable(port)) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return await isPortAvailable(port);
}

const STARTUP_RECOVERY_SERVICES = [
  'mysql',
  'mariadb',
  'redis',
  'postgresql',
  'mongodb',
  'memcached',
  'mailpit',
  'minio',
];

const DEFAULT_SERVICE_VERSIONS = {
  mysql: '8.4',
  mariadb: '11.4',
  redis: '7.4',
  nginx: '1.28',
  apache: '2.4',
  postgresql: '17',
  mongodb: '8.0',
  memcached: '1.6',
  minio: 'latest',
};

module.exports = {
  async initialize() {
    // Set initial status for all services
    for (const [key, config] of Object.entries(this.serviceConfigs)) {
      this.serviceStatus.set(key, {
        name: config.name,
        status: 'stopped',
        port: config.defaultPort,
        pid: null,
        uptime: null,
        memory: 0,
        cpu: 0,
        version: null,
        versioned: config.versioned || false,
      });

      // Initialize running versions tracker
      if (config.versioned) {
        this.runningVersions.set(key, new Map()); // version -> { port, pid, startedAt }
      }
    }

    // Ensure data directories exist for versioned services
    const dataPath = this.getDataPath();

    // MySQL version directories
    for (const version of (SERVICE_VERSIONS.mysql || [])) {
      await fs.ensureDir(path.join(dataPath, 'mysql', version, 'data'));
    }

    // MariaDB version directories
    for (const version of (SERVICE_VERSIONS.mariadb || [])) {
      await fs.ensureDir(path.join(dataPath, 'mariadb', version, 'data'));
    }

    // Redis version directories
    for (const version of (SERVICE_VERSIONS.redis || [])) {
      await fs.ensureDir(path.join(dataPath, 'redis', version));
    }

    // Nginx and Apache config directories
    await fs.ensureDir(path.join(dataPath, 'nginx'));
    await fs.ensureDir(path.join(dataPath, 'apache'));
    await fs.ensureDir(path.join(dataPath, 'logs'));

    // PostgreSQL version directories
    for (const version of (SERVICE_VERSIONS.postgresql || [])) {
      await fs.ensureDir(path.join(dataPath, 'postgresql', version, 'data'));
    }

    // MongoDB version directories
    for (const version of (SERVICE_VERSIONS.mongodb || [])) {
      await fs.ensureDir(path.join(dataPath, 'mongodb', version, 'data'));
    }

    // Memcached version directories
    for (const version of (SERVICE_VERSIONS.memcached || [])) {
      await fs.ensureDir(path.join(dataPath, 'memcached', version));
    }

    // MinIO data directory
    await fs.ensureDir(path.join(dataPath, 'minio', 'data'));

    await this.rehydrateManagedServicesOnStartup();
  },

  async rehydrateManagedServicesOnStartup() {
    for (const serviceName of STARTUP_RECOVERY_SERVICES) {
      const config = this.serviceConfigs[serviceName];
      if (!config) {
        continue;
      }

      if (config.versioned) {
        const versions = SERVICE_VERSIONS[serviceName] || [];
        for (const version of versions) {
          await this.rehydrateManagedServiceState(serviceName, version);
        }
        continue;
      }

      await this.rehydrateManagedServiceState(serviceName);
    }
  },

  getManagedServiceProcessSpec(serviceName, version = null) {
    const resolvedVersion = version || DEFAULT_SERVICE_VERSIONS[serviceName] || null;
    const dataPath = this.getDataPath();

    switch (serviceName) {
      case 'mysql':
        return {
          processName: 'mysqld.exe',
          servicePath: this.getMySQLPath(resolvedVersion || '8.4'),
          dataDir: path.join(dataPath, 'mysql', resolvedVersion || '8.4'),
        };
      case 'mariadb':
        return {
          processName: 'mariadbd.exe',
          servicePath: this.getMariaDBPath(resolvedVersion || '11.4'),
          dataDir: path.join(dataPath, 'mariadb', resolvedVersion || '11.4'),
        };
      case 'redis':
        return {
          processName: 'redis-server.exe',
          servicePath: this.getRedisPath(resolvedVersion || '7.4'),
          dataDir: path.join(dataPath, 'redis', resolvedVersion || '7.4'),
        };
      case 'postgresql':
        return {
          processName: 'postgres.exe',
          servicePath: this.getPostgresqlPath(resolvedVersion || '17'),
          dataDir: path.join(dataPath, 'postgresql', resolvedVersion || '17'),
        };
      case 'mongodb':
        return {
          processName: 'mongod.exe',
          servicePath: this.getMongodbPath(resolvedVersion || '8.0'),
          dataDir: path.join(dataPath, 'mongodb', resolvedVersion || '8.0'),
        };
      case 'memcached':
        return {
          processName: 'memcached.exe',
          servicePath: this.getMemcachedPath(resolvedVersion || '1.6'),
          dataDir: path.join(dataPath, 'memcached', resolvedVersion || '1.6'),
        };
      case 'mailpit':
        return {
          processName: 'mailpit.exe',
          servicePath: this.getMailpitPath(),
          dataDir: null,
        };
      case 'minio':
        return {
          processName: 'minio.exe',
          servicePath: this.getMinioPath(),
          dataDir: path.join(dataPath, 'minio'),
        };
      default:
        return null;
    }
  },

  async isManagedServiceListeningOnPort(serviceName, version, port) {
    if (process.platform !== 'win32') {
      return true;
    }

    const spec = this.getManagedServiceProcessSpec(serviceName, version);
    if (!spec) {
      return true;
    }

    const { getProcessPidsByPath, getProcessDetailsByPid } = require('../../utils/SpawnUtils');
    const { processName, servicePath, dataDir } = spec;

    const managedPids = getProcessPidsByPath(processName, servicePath);
    if (!managedPids || managedPids.length === 0) {
      return false;
    }

    const owner = await getProcessOnPort(port);
    if (!owner?.pid) {
      return false;
    }

    if (managedPids.includes(owner.pid)) {
      return true;
    }

    const details = await getProcessDetailsByPid(owner.pid);
    if (!details) {
      return false;
    }

    const normalizedServicePath = path.normalize(servicePath).toLowerCase();
    const normalizedDataDir = dataDir ? path.normalize(dataDir).toLowerCase() : null;
    const normalizedExec = path.normalize(details.executablePath || '').toLowerCase();
    const normalizedCmd = String(details.commandLine || '').replace(/\//g, '\\').toLowerCase();

    return normalizedExec.startsWith(normalizedServicePath)
      || normalizedCmd.includes(normalizedServicePath)
      || (normalizedDataDir ? normalizedCmd.includes(normalizedDataDir) : false);
  },

  async rehydrateManagedServiceState(serviceName, version = null) {
    const config = this.serviceConfigs[serviceName];
    if (!config) {
      return false;
    }

    const status = this.serviceStatus.get(serviceName);
    const resolvedVersion = config.versioned
      ? (version || status?.version || DEFAULT_SERVICE_VERSIONS[serviceName])
      : null;

    if (config.versioned) {
      const trackedVersions = this.runningVersions.get(serviceName);
      if (trackedVersions?.has(resolvedVersion)) {
        return true;
      }
    } else if (status?.status === 'running') {
      return true;
    }

    const expectedPort = config.versioned
      ? this.getVersionPort(serviceName, resolvedVersion, config.defaultPort)
      : config.defaultPort;

    if (!await this.checkPortOpen(expectedPort)) {
      return false;
    }

    if (!await this.isManagedServiceListeningOnPort(serviceName, resolvedVersion, expectedPort)) {
      return false;
    }

    const recoveredAt = new Date();
    const currentStatus = this.serviceStatus.get(serviceName);
    if (currentStatus) {
      currentStatus.status = 'running';
      currentStatus.startedAt = recoveredAt;
      currentStatus.version = resolvedVersion;
      currentStatus.port = expectedPort;
      currentStatus.error = null;
    }

    if (config.versioned) {
      this.runningVersions.get(serviceName)?.set(resolvedVersion, {
        port: expectedPort,
        startedAt: recoveredAt,
      });
      config.actualPort = expectedPort;
    } else {
      config.actualPort = expectedPort;
    }

    this.managers.log?.systemInfo?.('Recovered managed service state after restart', {
      service: serviceName,
      version: resolvedVersion,
      port: expectedPort,
    });

    return true;
  },

  async startCoreServices() {
    const services = ['mysql', 'redis', 'mailpit', 'phpmyadmin'];
    const results = [];

    for (const service of services) {
      try {
        const result = await this.startService(service);
        results.push({ service, success: result.success, status: result.status });
      } catch (error) {
        this.managers.log?.systemError(`Error starting ${service}`, { error: error.message });
        results.push({ service, success: false, error: error.message });
      }
    }

    return results;
  },

  async startService(serviceName, version = null, startupOptions = {}) {
    if (process.env.PLAYWRIGHT_TEST === 'true') {
      const status = this.serviceStatus.get(serviceName);
      if (status) {
        status.status = 'running';
        status.startedAt = new Date();
        status.version = version || 'mock-version';
      }
      return { success: true, service: serviceName, version: version || 'mock-version', status: 'running' };
    }

    const config = this.serviceConfigs[serviceName];
    if (!config) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    // For versioned services, version is required (or use default)
    if (config.versioned && !version) {
      // Use first available version as default
      version = DEFAULT_SERVICE_VERSIONS[serviceName];
    }

    const existingStatus = this.serviceStatus.get(serviceName);
    if (config.versioned) {
      const trackedVersions = this.runningVersions.get(serviceName);
      if (trackedVersions?.has(version)) {
        return { success: true, service: serviceName, version, status: 'running' };
      }
    } else if (existingStatus?.status === 'running') {
      return { success: true, service: serviceName, version, status: 'running' };
    }

    const versionSuffix = version ? ` ${version}` : '';
    const startKey = this.getProcessKey(serviceName, version);
    const existingStart = this.pendingStarts.get(startKey);

    if (existingStart) {
      return existingStart;
    }

    const runStart = async (retryCount = 0) => {
      const status = this.serviceStatus.get(serviceName);
      if (status) {
        status.status = 'starting';
        status.error = null;
        status.version = version;
      }

      try {
        switch (serviceName) {
          case 'nginx':
            await this.startNginx(version);
            break;
          case 'apache':
            await this.startApache(version);
            break;
          case 'mysql':
            if (startupOptions && Object.keys(startupOptions).length > 0) {
              await this.startMySQL(version, startupOptions);
            } else {
              await this.startMySQL(version);
            }
            break;
          case 'mariadb':
            await this.startMariaDB(version);
            break;
          case 'redis':
            await this.startRedis(version);
            break;
          case 'mailpit':
            await this.startMailpit();
            break;
          case 'phpmyadmin':
            await this.startPhpMyAdmin();
            break;
          case 'postgresql':
            await this.startPostgreSQL(version);
            break;
          case 'mongodb':
            await this.startMongoDB(version);
            break;
          case 'memcached':
            await this.startMemcached(version);
            break;
          case 'minio':
            await this.startMinIO();
            break;
        }

        // Only update status to running if the service was actually started
        // (i.e., not if it returned early due to missing binary)
        if (status.status !== 'not_installed' && status.status !== 'error') {
          status.status = 'running';
          status.startedAt = new Date();
          status.version = version;
          this.emit('serviceStarted', serviceName, version);
        }

        return { success: status.status === 'running', service: serviceName, version, status: status.status };
      } catch (error) {
        const errorMessage = String(error?.message || '');
        const shouldRetryTimeout = errorMessage.includes('failed to start within');
        const exitedBeforeReady = /exited before becoming ready/i.test(errorMessage);
        const shouldRetryMysqlAbort = serviceName === 'mysql'
          && exitedBeforeReady
          && /\bAborting\b/i.test(errorMessage);
        const shouldRetryMariaDbEarlyExit = serviceName === 'mariadb'
          && exitedBeforeReady;
        const shouldRetryEarlyExit = shouldRetryMysqlAbort || shouldRetryMariaDbEarlyExit;

        // Auto-retry once for timeout failures or MySQL early-abort race conditions.
        if (retryCount === 0 && (shouldRetryTimeout || shouldRetryEarlyExit)) {
          if (shouldRetryEarlyExit) {
            this.managers.log?.systemWarn(`${config.name} startup exited early, retrying once after cleanup...`);
          } else {
            this.managers.log?.systemWarn(`${config.name} startup timed out, retrying...`);
          }

          // Clean up before retry
          await this.cleanupFailedStart(serviceName, version);

          if (shouldRetryEarlyExit) {
            // Short grace delay helps on fast stop/start cycles where file locks are still draining.
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }

          return runStart(1); // Recursive retry
        }

        this.managers.log?.systemError(`Failed to start ${config.name}${versionSuffix}`, { error: error.message });
        if (status) {
          status.status = 'error';
          status.error = error.message;
        }
        throw error;
      }
    };

    const startPromise = (serviceName === 'nginx' || serviceName === 'apache')
      ? this.runExclusiveWebServerStart(runStart)
      : runStart();

    const trackedPromise = startPromise.finally(() => {
      if (this.pendingStarts.get(startKey) === trackedPromise) {
        this.pendingStarts.delete(startKey);
      }
    });

    this.pendingStarts.set(startKey, trackedPromise);

    return trackedPromise;
  },

  async runExclusiveWebServerStart(startOperation) {
    const previous = this.webServerStartQueue;
    let releaseQueue;

    this.webServerStartQueue = new Promise((resolve) => {
      releaseQueue = resolve;
    });

    await previous;

    try {
      return await startOperation();
    } finally {
      releaseQueue();
    }
  },

  // Start a service with special options (like skip-grant-tables for credential reset)
  async startServiceWithOptions(serviceName, options = {}) {
    if (serviceName !== 'mysql' && serviceName !== 'mariadb') {
      throw new Error('startServiceWithOptions only supports mysql and mariadb');
    }

    const config = this.serviceConfigs[serviceName];
    const defaults = { mysql: '8.4', mariadb: '11.4' };
    const version = defaults[serviceName];

    if (options.skipGrantTables) {
      if (serviceName === 'mysql') {
        await this.startMySQLWithSkipGrant(version, options.initFile);
      } else {
        await this.startMariaDBWithSkipGrant(version, options.initFile);
      }

      const status = this.serviceStatus.get(serviceName);
      status.status = 'running';
      status.startedAt = new Date();
      status.version = version;

      return { success: true, service: serviceName, version };
    }

    // Otherwise use normal start
    return this.startService(serviceName, version);
  },

  async stopService(serviceName, version = null) {
    const config = this.serviceConfigs[serviceName];
    if (!config) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    // Get version from current status if not provided
    if (config.versioned && !version) {
      const status = this.serviceStatus.get(serviceName);
      version = status?.version;
    }

    const processKey = this.getProcessKey(serviceName, version);
    const versionSuffix = version ? ` ${version}` : '';
    const webServerProcessPath = serviceName === 'nginx'
      ? this.getNginxPath(version || '1.28')
      : serviceName === 'apache'
        ? this.getApachePath(version || '2.4')
        : null;
    const status = this.serviceStatus.get(serviceName);
    const trackedVersion = config.versioned && version
      ? this.runningVersions.get(serviceName)?.get(version)
      : null;
    const servicePort = trackedVersion?.port || status?.port || config.actualPort || config.defaultPort;

    const proc = this.processes.get(processKey);
    if (proc) {
      await this.killProcess(proc);
      this.processes.delete(processKey);
    }

    // Remove from running versions tracker
    if (config.versioned && version) {
      const versions = this.runningVersions.get(serviceName);
      if (versions) {
        versions.delete(version);
      }
    }

    // Check if other versions of this service are still running
    const remainingVersions = this.runningVersions.get(serviceName);
    const isLastVersion = !remainingVersions || remainingVersions.size === 0;
    const releasedStandardPorts = (serviceName === 'nginx' || serviceName === 'apache')
      && isLastVersion
      && this.standardPortOwner === serviceName
      && (!version || !this.standardPortOwnerVersion || this.standardPortOwnerVersion === version);

    // For Nginx on Windows, also try to stop gracefully and kill any remaining workers
    if (serviceName === 'nginx' && require('os').platform() === 'win32') {
      try {
        const nginxVersion = version || '1.28';
        const nginxPath = this.getNginxPath(nginxVersion);
        const nginxExe = path.join(nginxPath, 'nginx.exe');
        const dataPath = this.getDataPath();
        const confPath = path.join(dataPath, 'nginx', nginxVersion, 'nginx.conf');

        if (await fs.pathExists(nginxExe)) {
          const { isProcessRunning, killProcessesByPath, spawnSyncSafe, waitForProcessesByPathExit } = require('../../utils/SpawnUtils');

          const nginxRunning = isProcessRunning('nginx.exe');

          if (nginxRunning) {
            // Try graceful stop for this version's config
            try {
              spawnSyncSafe(nginxExe, ['-s', 'stop', '-c', confPath], {
                cwd: nginxPath,
                timeout: 5000,
              });
            } catch (e) {
              // Ignore errors - process may already be dead
            }

            // Only kill ALL nginx.exe processes if this is the last running version
            if (isLastVersion) {
              await killProcessesByPath('nginx.exe', nginxPath);
              await waitForProcessesByPathExit('nginx.exe', nginxPath, 8000);
            }
          }
        }
      } catch (error) {
        this.managers.log?.systemWarn('Error during Nginx cleanup', { error: error.message });
      }
    }

    // For Apache on Windows, kill any remaining DevBox httpd processes.
    // IMPORTANT: Use path-filtered kill to avoid killing external Apache
    // installations (XAMPP, WAMP, etc.) that may be running on port 80.
    if (serviceName === 'apache' && require('os').platform() === 'win32') {
      try {
        const { killProcessesByPath, isProcessRunning, waitForProcessesByPathExit } = require('../../utils/SpawnUtils');
        if (isLastVersion && isProcessRunning('httpd.exe')) {
          const apachePath = this.getApachePath(version || '2.4');
          await killProcessesByPath('httpd.exe', apachePath);
          await waitForProcessesByPathExit('httpd.exe', apachePath, 8000);
        }
      } catch (error) {
        this.managers.log?.systemWarn('Error during Apache cleanup', { error: error.message });
      }
    }

    // Wait a moment for ports to be released
    await new Promise(resolve => setTimeout(resolve, 500));

    if (serviceName === 'redis' && servicePort) {
      let released = (!proc && require('os').platform() === 'win32')
        ? await isPortAvailable(servicePort)
        : await waitForPortReleased(servicePort, 5000);

      if (!released && require('os').platform() === 'win32') {
        try {
          const { killProcessesByPath, waitForProcessesByPathExit } = require('../../utils/SpawnUtils');
          const redisPath = this.getRedisPath(version || '7.4');

          await killProcessesByPath('redis-server.exe', redisPath);
          await waitForProcessesByPathExit('redis-server.exe', redisPath, 8000);
          released = await waitForPortReleased(servicePort, 5000);
        } catch (error) {
          this.managers.log?.systemWarn('Error during Redis cleanup', {
            service: serviceName,
            version,
            error: error.message,
          });
        }
      }

      if (!released) {
        this.managers.log?.systemWarn('Redis port was not released before stopService completed', {
          service: serviceName,
          version,
          port: servicePort,
        });
      }
    }

    if ((serviceName === 'mysql' || serviceName === 'mariadb') && servicePort) {
      const cleanupDatabaseProcessOnWindows = async () => {
        if (require('os').platform() !== 'win32') {
          return;
        }
        try {
          const {
            killProcessesByPath,
            waitForProcessesByPathExit,
            getProcessDetailsByPid,
            killProcessByPid,
          } = require('../../utils/SpawnUtils');
          const processName = serviceName === 'mysql' ? 'mysqld.exe' : 'mariadbd.exe';
          const servicePath = serviceName === 'mysql'
            ? this.getMySQLPath(version || '8.4')
            : this.getMariaDBPath(version || '11.4');

          await killProcessesByPath(processName, servicePath);
          await waitForProcessesByPathExit(processName, servicePath, 8000);

          if (!await isPortAvailable(servicePort)) {
            const owner = await getProcessOnPort(servicePort);
            if (owner?.pid) {
              const details = await getProcessDetailsByPid(owner.pid);
              const normalizedServicePath = path.normalize(servicePath).toLowerCase();
              const normalizedDataDir = path.normalize(path.join(this.getDataPath(), serviceName, version || (serviceName === 'mysql' ? '8.4' : '11.4'))).toLowerCase();
              const normalizedExec = path.normalize(details?.executablePath || '').toLowerCase();
              const normalizedCmd = String(details?.commandLine || '').replace(/\//g, '\\').toLowerCase();
              const isManagedDbProcess = normalizedExec.startsWith(normalizedServicePath)
                || normalizedCmd.includes(normalizedServicePath)
                || normalizedCmd.includes(normalizedDataDir);

              if (isManagedDbProcess) {
                await killProcessByPid(owner.pid, true);
              }
            }
          }
        } catch (error) {
          this.managers.log?.systemWarn('Error during database service cleanup', {
            service: serviceName,
            version,
            error: error.message,
          });
        }
      };

      let released;
      if (!proc && require('os').platform() === 'win32') {
        released = await isPortAvailable(servicePort);
        if (!released) {
          await cleanupDatabaseProcessOnWindows();
          released = await waitForPortReleased(servicePort, 8000);
        }
      } else {
        released = await waitForPortReleased(servicePort, 8000);
        if (!released && require('os').platform() === 'win32') {
          await cleanupDatabaseProcessOnWindows();
          released = await waitForPortReleased(servicePort, 5000);
        }
      }

      if (!released) {
        this.managers.log?.systemWarn('Database port was not released before stopService completed', {
          service: serviceName,
          version,
          port: servicePort,
        });
        if (version) {
          this.runningVersions.get(serviceName)?.set(version, trackedVersion || { port: servicePort, startedAt: new Date() });
        }
        status.status = 'running';
        status.port = servicePort;
        if (version) {
          status.version = version;
        }
        return { success: false, service: serviceName, version, error: `Port ${servicePort} is still in use` };
      }
    }

    if (['memcached', 'postgresql', 'mongodb', 'mailpit', 'minio'].includes(serviceName) && servicePort && require('os').platform() === 'win32') {
      const spec = this.getManagedServiceProcessSpec(serviceName, version);
      if (spec) {
        let released = proc ? await waitForPortReleased(servicePort, 5000) : await isPortAvailable(servicePort);
        if (!released) {
          try {
            const { killProcessesByPath, waitForProcessesByPathExit } = require('../../utils/SpawnUtils');
            await killProcessesByPath(spec.processName, spec.servicePath);
            await waitForProcessesByPathExit(spec.processName, spec.servicePath, 5000);
          } catch (error) {
            this.managers.log?.systemWarn(`Error during ${serviceName} cleanup`, {
              service: serviceName,
              version,
              error: error.message,
            });
          }
        }
      }
    }

    if (releasedStandardPorts) {
      const standardHttpPort = this.webServerPorts?.standard?.http || 80;
      const standardHttpsPort = this.webServerPorts?.standard?.https || 443;
      let released = await waitForPortsReleased(standardHttpPort, standardHttpsPort, 8000);

      if (!released && require('os').platform() === 'win32' && webServerProcessPath) {
        try {
          const { killProcessesByPath, waitForProcessesByPathExit } = require('../../utils/SpawnUtils');
          const processName = serviceName === 'nginx' ? 'nginx.exe' : 'httpd.exe';

          await killProcessesByPath(processName, webServerProcessPath);
          await waitForProcessesByPathExit(processName, webServerProcessPath, 8000);
          released = await waitForPortsReleased(standardHttpPort, standardHttpsPort, 5000);
        } catch (error) {
          this.managers.log?.systemWarn('Error during final web server port cleanup', {
            service: serviceName,
            error: error.message,
          });
        }
      }

      if (!released) {
        this.managers.log?.systemWarn('Standard web server ports were not released before stopService completed', {
          service: serviceName,
          version,
          httpPort: standardHttpPort,
          httpsPort: standardHttpsPort,
        });
      }
    }

    // Release standard ports only if this version owned them
    if ((serviceName === 'nginx' || serviceName === 'apache') && this.standardPortOwner === serviceName) {
      if (!version || !this.standardPortOwnerVersion || this.standardPortOwnerVersion === version) {
        this.standardPortOwner = null;
        this.standardPortOwnerVersion = null;
      }
    }

    // Update actual port values based on remaining versions
    if (serviceName === 'nginx' || serviceName === 'apache') {
      if (isLastVersion) {
        delete config.actualHttpPort;
        delete config.actualSslPort;
      } else {
        // Update to first remaining version's ports
        const firstRemaining = remainingVersions.values().next().value;
        if (firstRemaining) {
          config.actualHttpPort = firstRemaining.port;
          config.actualSslPort = firstRemaining.sslPort;
        }
      }
    }

    if (isLastVersion) {
      status.status = 'stopped';
      status.pid = null;
      status.startedAt = null;
      status.version = null;
    } else {
      // Other versions still running - update status to reflect remaining version
      const firstEntry = remainingVersions.entries().next().value;
      if (firstEntry) {
        status.version = firstEntry[0];
        status.port = firstEntry[1].port;
        status.sslPort = firstEntry[1].sslPort;
      }
    }
    this.emit('serviceStopped', serviceName, version);

    return { success: true, service: serviceName, version };
  },

  async restartService(serviceName, version = null) {
    const config = this.serviceConfigs[serviceName];
    const status = this.serviceStatus.get(serviceName);
    const servicePort = status?.port || config?.actualPort || config?.defaultPort;

    await this.stopService(serviceName, version);

    // Wait for port release instead of a fixed delay — critical on slow devices
    // where the OS may take several seconds to release the port.
    if (servicePort) {
      const released = await waitForPortReleased(servicePort, 5000);
      if (!released) {
        this.managers.log?.systemWarn(`Port ${servicePort} not released after stopping ${serviceName}, proceeding anyway`);
        // Extra grace period as a last resort
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    } else {
      // No known port — fall back to a reasonable fixed delay
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    const result = this.startService(serviceName, version);
    return result;
  },

  /**
   * Generic cleanup after a failed service start.
   * Kills any orphan process, removes stale PID files, and waits for port release.
   */
  async cleanupFailedStart(serviceName, version = null) {
    const config = this.serviceConfigs[serviceName];
    const processKey = this.getProcessKey(serviceName, version);

    // Kill any tracked orphan process
    const proc = this.processes.get(processKey);
    if (proc) {
      await this.killProcess(proc);
      this.processes.delete(processKey);
    }

    // Remove from running versions tracker
    if (config?.versioned && version) {
      this.runningVersions.get(serviceName)?.delete(version);
    }

    // Clean stale PID files for database services
    try {
      const dataPath = this.getDataPath();
      const pidFiles = {
        mysql: version ? path.join(dataPath, 'mysql', version, 'data', 'mysql.pid') : null,
        mariadb: version ? path.join(dataPath, 'mariadb', version, 'data', 'mariadb.pid') : null,
      };

      const pidFile = pidFiles[serviceName];
      if (pidFile && await fs.pathExists(pidFile)) {
        this.managers.log?.systemInfo(`Removing stale PID file for ${serviceName}`, { pidFile });
        await fs.remove(pidFile);
      }
    } catch (error) {
      // PID cleanup is best-effort
    }

    // Wait for port release
    const status = this.serviceStatus.get(serviceName);
    const servicePort = status?.port || config?.actualPort || config?.defaultPort;
    if (servicePort) {
      await waitForPortReleased(servicePort, 5000);
    }

    // Reset status
    if (status) {
      status.status = 'stopped';
      status.error = null;
      status.startedAt = null;
      status.pid = null;
    }
  },

  async startAllServices() {
    const results = [];
    for (const serviceName of Object.keys(this.serviceConfigs)) {
      try {
        await this.startService(serviceName);
        results.push({ service: serviceName, success: true });
      } catch (error) {
        results.push({ service: serviceName, success: false, error: error.message });
      }
    }
    return results;
  },

  async stopAllServices() {
    const results = [];

    // First, stop all running projects
    if (this.managers.project) {
      try {
        await this.managers.project.stopAllProjects();
        this.managers.project.clearPendingServiceStops?.();
      } catch (error) {
        this.managers.log?.systemError('Error stopping projects', { error: error.message });
      }
    }

    // Stop all tracked processes first
    for (const [processKey, proc] of this.processes) {
      try {
        await this.killProcess(proc);
      } catch (error) {
        this.managers.log?.systemError(`Error stopping process ${processKey}`, { error: error.message });
      }
    }
    this.processes.clear();

    // Clear all running versions tracking
    for (const [serviceName, versions] of this.runningVersions) {
      versions.clear();
    }

    // Then stop all services (this also does cleanup)
    for (const serviceName of Object.keys(this.serviceConfigs)) {
      try {
        await this.stopService(serviceName);
        results.push({ service: serviceName, success: true });
      } catch (error) {
        results.push({ service: serviceName, success: false, error: error.message });
      }
    }

    // Force kill any remaining orphan processes on Windows
    if (process.platform === 'win32') {
      await this.forceKillOrphanProcesses();
    }

    // Reset service statuses
    for (const [serviceName, status] of this.serviceStatus) {
      status.status = 'stopped';
      status.pid = null;
      status.startedAt = null;
      status.version = null;
    }

    // Reset port ownership
    this.standardPortOwner = null;
    this.standardPortOwnerVersion = null;

    return results;
  },

  /**
   * Force kill any orphan processes that might be left behind
   * Only kills processes running from our resources directory
   */
  async forceKillOrphanProcesses() {
    const { killProcessByName, killProcessesByPath } = require('../../utils/SpawnUtils');

    // First try to kill known service processes by image name
    const processesToKill = [
      'nginx.exe',
      'httpd.exe',
      'mysqld.exe',
      'mariadbd.exe',
      'redis-server.exe',
      'mailpit.exe',
      'php-cgi.exe',
      'postgres.exe',
      'mongod.exe',
      'memcached.exe',
      'minio.exe',
    ];

    for (const processName of processesToKill) {
      try {
        await killProcessByName(processName, true);
      } catch (e) {
        // Ignore - no processes to kill or already dead
      }
    }

    // Kill PHP processes running from our resources path (for phpMyAdmin)
    try {
      await killProcessesByPath('php.exe', this.resourcePath);
    } catch (e) {
      // Ignore errors
    }
  },
};
