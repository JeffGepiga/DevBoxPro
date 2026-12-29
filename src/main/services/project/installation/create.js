const path = require('path');
const fs = require('fs-extra');
const { v4: uuidv4 } = require('uuid');

module.exports = {
  async createProject(config, mainWindow = null) {
    const settings = this.configStore.get('settings', {});
    const existingProjects = this.configStore.get('projects', []);

    if (!config.path || typeof config.path !== 'string' || !config.path.trim()) {
      throw new Error('Project path is required. Please go back to the Details step and enter a valid project path.');
    }

    if (!config.name || !config.name.trim()) {
      throw new Error('Project name is required.');
    }

    const existingProject = this.findProjectByPath(existingProjects, config.path);
    if (existingProject) {
      if (existingProject.installing || existingProject.installError) {
        const filteredProjects = existingProjects.filter((project) => project.id !== existingProject.id);
        this.configStore.set('projects', filteredProjects);

        if (config.installFresh) {
          try {
            const projectDir = config.path;
            if (await fs.pathExists(projectDir)) {
              const files = await fs.readdir(projectDir);
              const hasVendor = files.includes('vendor');
              const hasArtisan = files.includes('artisan');
              const hasComposerJson = files.includes('composer.json');

              if (hasVendor || hasArtisan || hasComposerJson) {
                await fs.remove(projectDir);
              }
            }
          } catch (cleanupError) {
            this.managers.log?.systemWarn('Could not clean up partial installation', { error: cleanupError.message });
          }
        }
      } else {
        throw new Error(`A project already exists at this path: ${config.path}\n\nProject name: "${existingProject.name}"\n\nPlease choose a different location or delete the existing project first.`);
      }
    }

    const projectsAfterCleanup = this.configStore.get('projects', []);
    const sameNameProject = this.findProjectByName(projectsAfterCleanup, config.name);
    if (sameNameProject) {
      throw new Error(`A project with the name "${config.name}" already exists.\n\nPlease choose a different name.`);
    }

    const id = uuidv4();
    const projectType = config.type || (await this.detectProjectType(config.path));
    const resourcePath = this.getResourcesPath();
    const platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';

    const proxyProjectTypes = ['nodejs', 'python', 'go', 'rust'];
    const isProxyProject = proxyProjectTypes.includes(projectType);
    const isPlaywright = process.env.PLAYWRIGHT_TEST === 'true';

    if (!isProxyProject) {
      const phpVersion = config.phpVersion || '8.3';
      const phpDir = path.join(resourcePath, 'php', phpVersion, platform);
      const phpExe = platform === 'win' ? 'php.exe' : 'php';
      const phpCgiExe = platform === 'win' ? 'php-cgi.exe' : 'php-cgi';

      if (!isPlaywright && (!await fs.pathExists(path.join(phpDir, phpExe)) || !await fs.pathExists(path.join(phpDir, phpCgiExe)))) {
        throw new Error(`PHP ${phpVersion} is not installed. Please download it from the Binary Manager before creating a project.`);
      }
    } else if (!isPlaywright && projectType === 'python') {
      const pyVersion = config.services?.pythonVersion || '3.13';
      const pyExe = platform === 'win' ? 'python.exe' : path.join('bin', 'python3');
      if (!await fs.pathExists(path.join(resourcePath, 'python', pyVersion, platform, pyExe))) {
        throw new Error(`Python ${pyVersion} is not installed. Please download it from the Binary Manager before creating a project.`);
      }
    } else if (!isPlaywright && projectType === 'go') {
      const goVersion = config.services?.goVersion || '1.27';
      const goExe = platform === 'win' ? 'go.exe' : 'go';
      if (!await fs.pathExists(path.join(resourcePath, 'go', goVersion, platform, 'bin', goExe))) {
        throw new Error(`Go ${goVersion} is not installed. Please download it from the Binary Manager before creating a project.`);
      }
    } else if (!isPlaywright && projectType === 'rust') {
      const rustVersion = config.services?.rustVersion || '1.101';
      const rustcExe = platform === 'win' ? 'rustc.exe' : 'rustc';
      const cargoExe = platform === 'win' ? 'cargo.exe' : 'cargo';
      const rustBinDir = path.join(resourcePath, 'rust', rustVersion, platform, 'bin');
      if (!await fs.pathExists(path.join(rustBinDir, rustcExe)) || !await fs.pathExists(path.join(rustBinDir, cargoExe))) {
        throw new Error(`Rust ${rustVersion} is not installed. Please download it from the Binary Manager before creating a project.`);
      }
    }

    const currentProjects = this.configStore.get('projects', []);
    const usedPorts = currentProjects.map((project) => project.port);
    let port = settings.portRangeStart || 8000;
    while (usedPorts.includes(port)) {
      port++;
    }

    let sslPort = 443;
    const usedSslPorts = currentProjects.map((project) => project.sslPort).filter(Boolean);
    while (usedSslPorts.includes(sslPort)) {
      sslPort++;
    }

    let nodePort = config.nodePort || 3000;
    const requestedAppPort = config.appPort || (projectType === 'python' ? 8000 : projectType === 'go' || projectType === 'rust' ? 8080 : nodePort);
    let appPort = requestedAppPort;
    if (isProxyProject) {
      const usedAppPorts = currentProjects
        .map((project) => project.appPort || project.nodePort)
        .filter(Boolean);
      while (usedAppPorts.includes(appPort)) {
        appPort++;
      }
      if (projectType === 'nodejs') {
        nodePort = appPort;
      }
    }

    const webServer = (isProxyProject && config.webServer === 'none')
      ? 'none'
      : (config.webServer || settings.webServer || 'nginx');
    const isDirectServer = webServer === 'none';
    let defaultWebServerVersion = isDirectServer ? null : this.getDefaultWebServerVersion(webServer);
    const webServerDir = isDirectServer ? null : path.join(resourcePath, webServer);
    if (webServerDir && await fs.pathExists(webServerDir)) {
      const installedVersions = (await fs.readdir(webServerDir))
        .filter((version) => !version.includes('.'))
        .sort((left, right) => parseFloat(right) - parseFloat(left));
      if (installedVersions.length > 0) {
        defaultWebServerVersion = installedVersions[0];
      }
    }

    const defaultTld = this.configStore.get('settings.defaultTld', 'test');
    const domainName = isDirectServer
      ? `localhost:${appPort}`
      : (config.domain || `${config.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}.${defaultTld}`);
    const projectServices = {
      mysql: config.services?.mysql || false,
      mysqlVersion: config.services?.mysqlVersion || '8.4',
      mariadb: config.services?.mariadb || false,
      mariadbVersion: config.services?.mariadbVersion || '11.4',
      redis: config.services?.redis || false,
      redisVersion: config.services?.redisVersion || '7.4',
      queue: config.services?.queue || false,
      nodejs: projectType === 'nodejs' ? true : (config.services?.nodejs || false),
      nodejsVersion: config.services?.nodejsVersion || '20',
      postgresql: config.services?.postgresql || false,
      postgresqlVersion: config.services?.postgresqlVersion || '17',
      mongodb: config.services?.mongodb || false,
      mongodbVersion: config.services?.mongodbVersion || '8.0',
      python: projectType === 'python' ? true : (config.services?.python || false),
      pythonVersion: config.services?.pythonVersion || '3.13',
      go: projectType === 'go' ? true : (config.services?.go || false),
      goVersion: config.services?.goVersion || '1.27',
      rust: projectType === 'rust' ? true : (config.services?.rust || false),
      rustVersion: config.services?.rustVersion || '1.101',
      memcached: config.services?.memcached || false,
      memcachedVersion: config.services?.memcachedVersion || '1.6',
      minio: config.services?.minio || false,
    };

    const project = {
      id,
      name: config.name,
      path: config.path,
      type: projectType,
      phpVersion: config.phpVersion || '8.3',
      webServer,
      webServerVersion: isDirectServer ? null : (config.webServerVersion || defaultWebServerVersion),
      port,
      sslPort,
      domain: domainName,
      domains: isDirectServer ? [] : [domainName],
      ssl: isDirectServer ? false : (config.ssl !== false),
      autoStart: config.autoStart || false,
      deploymentMode: config.deploymentMode || 'global',
      services: projectServices,
      environment: this.getDefaultEnvironment(projectType, config.name, port, {
        services: projectServices,
        database: config.database,
        deploymentMode: config.deploymentMode,
      }),
      supervisor: {
        workers: config.supervisor?.workers || (config.deploymentMode === 'production' ? 2 : 1),
        processes: [],
      },
      nodePort: projectType === 'nodejs' ? nodePort : undefined,
      appPort: isProxyProject ? appPort : undefined,
      nodeStartCommand: projectType === 'nodejs' ? (config.nodeStartCommand || 'npm start') : undefined,
      nodeFramework: projectType === 'nodejs' ? (config.nodeFramework || '') : undefined,
      pythonFramework: projectType === 'python' ? (config.pythonFramework || 'django') : undefined,
      pythonStartCommand: projectType === 'python' ? (() => {
        if (!config.pythonStartCommand) {
          return (config.pythonFramework || 'django') === 'django'
            ? `python manage.py runserver 127.0.0.1:${appPort}`
            : (config.pythonFramework === 'fastapi'
              ? `python -m uvicorn main:app --host 127.0.0.1 --port ${appPort} --reload`
              : (config.pythonFramework === 'flask' ? 'python app.py' : 'python server.py'));
        }
        if (appPort !== requestedAppPort) {
          return config.pythonStartCommand
            .replace(new RegExp(`(runserver\\s+(?:127\\.0\\.0\\.1|0\\.0\\.0\\.0|localhost):)${requestedAppPort}\\b`), `$1${appPort}`)
            .replace(new RegExp(`(--port\\s+)${requestedAppPort}\\b`), `$1${appPort}`);
        }
        return config.pythonStartCommand;
      })() : undefined,
      goFramework: projectType === 'go' ? (config.goFramework || 'nethttp') : undefined,
      goStartCommand: projectType === 'go' ? (config.goStartCommand || 'go run .') : undefined,
      rustFramework: projectType === 'rust' ? (config.rustFramework || 'std') : undefined,
      rustStartCommand: projectType === 'rust' ? (config.rustStartCommand || 'cargo run') : undefined,
      createdAt: new Date().toISOString(),
      lastStarted: null,
      compatibilityWarningsAcknowledged: config.compatibilityWarningsAcknowledged || false,
    };

    if (!isDirectServer) {
      this.assertProjectDomainsAvailable(project);
    }

    const compatibilityConfig = {
      phpVersion: project.phpVersion,
      mysqlVersion: project.services.mysql ? project.services.mysqlVersion : null,
      mariadbVersion: project.services.mariadb ? project.services.mariadbVersion : null,
      redisVersion: project.services.redis ? project.services.redisVersion : null,
      nodejsVersion: project.services.nodejs ? project.services.nodejsVersion : null,
      type: project.type,
      installFresh: config.installFresh || false,
    };

    const compatibility = this.compatibilityManager.checkCompatibility(compatibilityConfig);
    project.compatibilityWarnings = compatibility.warnings || [];

    if (project.services.mysql || project.services.mariadb) {
      const dbName = this.sanitizeDatabaseName(config.name);
      project.environment.DB_DATABASE = dbName;

      try {
        let dbVersion = null;
        if (project.services.mariadb && this.managers.database) {
          await this.managers.database.setActiveDatabaseType('mariadb');
          dbVersion = project.services.mariadbVersion || '11.4';
        } else if (project.services.mysql && this.managers.database) {
          await this.managers.database.setActiveDatabaseType('mysql');
          dbVersion = project.services.mysqlVersion || '8.4';
        }

        await this.managers.database?.createDatabase(dbName, dbVersion);
      } catch (error) {
        this.managers.log?.systemWarn('Could not create database during project creation', { project: config.name, error: error.message });
      }
    }

    if (project.ssl) {
      try {
        // Wait for SSL manager to be fully initialized (CA key/cert loaded).
        // On slow devices, RSA key generation may still be in progress.
        await this.managers.ssl?.waitForReady?.();

        await this.managers.ssl?.createCertificate(project.domains);
      } catch (error) {
        // Retry once after a short delay — covers the case where CA init
        // is completing concurrently on a slow device.
        this.managers.log?.systemWarn('SSL certificate creation failed, retrying...', { project: config.name, error: error.message });
        try {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          await this.managers.ssl?.createCertificate(project.domains);
        } catch (retryError) {
          // Fall back to ssl:false so the vhost doesn't reference missing cert files
          this.managers.log?.systemWarn('SSL certificate creation failed after retry — disabling SSL for this project', { project: config.name, error: retryError.message });
          project.ssl = false;
        }
      }
    }

    if (!isDirectServer && !config.installFresh && config.projectSource !== 'clone') {
      try {
        await this.createVirtualHost(project);
      } catch (error) {
        this.managers.log?.systemWarn('Could not create virtual host', { project: config.name, error: error.message });
      }
    }

    if (!isDirectServer) {
      const hostsResult = await this.updateHostsFile(project);
      if (hostsResult?.success === false) {
        throw new Error(`Could not reserve ${project.domain} for local development. ${hostsResult.error}`);
      }
    }

    if (project.services.queue && project.type === 'laravel') {
      project.supervisor.processes.push({
        name: 'queue-worker',
        command: 'php artisan queue:work',
        autostart: true,
        autorestart: true,
        numprocs: project.supervisor.workers,
      });
    }

    if (project.type === 'nodejs') {
      const nodejsVersion = project.services?.nodejsVersion || '20';
      const nodeResourcePath = this.getResourcesPath();
      const nodePlatform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
      const nodeDir = path.join(nodeResourcePath, 'nodejs', nodejsVersion, nodePlatform);
      project.supervisor.processes.push({
        name: 'nodejs-app',
        command: project.nodeStartCommand || 'npm start',
        autostart: true,
        autorestart: true,
        numprocs: 1,
        environment: {
          PORT: String(project.nodePort || 3000),
          NODE_PATH: nodeDir,
        },
      });
    } else if (project.type === 'python') {
      project.supervisor.processes.push({
        name: 'python-app',
        command: project.pythonStartCommand || `python manage.py runserver 127.0.0.1:${project.appPort || 8000}`,
        autostart: true,
        autorestart: true,
        numprocs: 1,
        environment: {
          PORT: String(project.appPort || 8000),
          PYTHONUNBUFFERED: '1',
        },
      });
    } else if (project.type === 'go') {
      project.supervisor.processes.push({
        name: 'go-app',
        command: project.goStartCommand || 'go run .',
        autostart: true,
        autorestart: true,
        numprocs: 1,
        environment: {
          PORT: String(project.appPort || 8080),
        },
      });
    } else if (project.type === 'rust') {
      project.supervisor.processes.push({
        name: 'rust-app',
        command: project.rustStartCommand || 'cargo run',
        autostart: true,
        autorestart: true,
        numprocs: 1,
        environment: {
          PORT: String(project.appPort || 8080),
        },
      });
    }

    const shouldInstall = config.installFresh || config.projectSource === 'clone' || projectType === 'nodejs';
    if (shouldInstall) {
      project.installing = true;
      project.cloneConfig = config.projectSource === 'clone'
        ? {
            repositoryUrl: config.repositoryUrl,
            authType: config.authType || 'public',
            accessToken: config.accessToken,
          }
        : null;
    }

    const projectsToSave = this.configStore.get('projects', []);
    projectsToSave.push(project);
    this.configStore.set('projects', projectsToSave);

    await this.ensureCliInstalled();

    if (shouldInstall) {
      this.runInstallation(project, mainWindow).catch((error) => {
        this.managers.log?.systemError('Background installation failed', { project: project.name, error: error.message });
      });
    }

    return project;
  },

  updateProjectInStore(project) {
    const projects = this.configStore.get('projects', []);
    const index = projects.findIndex((entry) => entry.id === project.id);
    if (index !== -1) {
      projects[index] = project;
      this.configStore.set('projects', projects);
    }
  },
};