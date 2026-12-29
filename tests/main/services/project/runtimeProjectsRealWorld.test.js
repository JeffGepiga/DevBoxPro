import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

require('../../../helpers/mockElectronCjs');

const os = require('os');
const path = require('path');
const fs = require('fs-extra');

const catalogMixin = require('../../../../src/main/services/project/catalog');
const createMixin = require('../../../../src/main/services/project/installation/create');
const runtimeFrameworkMixin = require('../../../../src/main/services/project/installation/runtimeFramework');
const lifecycleMixin = require('../../../../src/main/services/project/lifecycle');
const vhostOrchestrationMixin = require('../../../../src/main/services/project/vhostOrchestration');
const vhostApacheMixin = require('../../../../src/main/services/project/vhostApache');
const helpersMixin = require('../../../../src/main/services/project/helpers');
const serviceDepsMixin = require('../../../../src/main/services/project/serviceDeps');
const supervisorHelpers = require('../../../../src/main/services/supervisor/helpers');

describe('Python (Django/FastAPI/Flask), Go & Rust projects — real-world scenarios', () => {
  let tempRoot;
  let resourcePath;
  let platform;
  let exe;

  beforeEach(async () => {
    vi.restoreAllMocks();
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'devboxpro-runtime-projects-'));
    resourcePath = path.join(tempRoot, 'resources');
    platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
    exe = process.platform === 'win32' ? '.exe' : '';
    await fs.ensureDir(resourcePath);
  });

  afterEach(async () => {
    await fs.remove(tempRoot).catch(() => {});
  });

  async function installFakeRuntime(type, version) {
    if (type === 'python') {
      const pyPath = path.join(resourcePath, 'python', version, platform, platform === 'win' ? 'python.exe' : path.join('bin', 'python3'));
      await fs.ensureDir(path.dirname(pyPath));
      await fs.writeFile(pyPath, 'fake-python');
    } else if (type === 'go') {
      const goPath = path.join(resourcePath, 'go', version, platform, 'bin', `go${exe}`);
      const gofmtPath = path.join(resourcePath, 'go', version, platform, 'bin', `gofmt${exe}`);
      await fs.ensureDir(path.dirname(goPath));
      await fs.writeFile(goPath, 'fake-go');
      await fs.writeFile(gofmtPath, 'fake-gofmt');
    } else if (type === 'rust') {
      const binDir = path.join(resourcePath, 'rust', version, platform, 'bin');
      await fs.ensureDir(binDir);
      await fs.writeFile(path.join(binDir, `rustc${exe}`), 'fake-rustc');
      await fs.writeFile(path.join(binDir, `cargo${exe}`), 'fake-cargo');
    } else if (type === 'nginx') {
      await fs.ensureDir(path.join(resourcePath, 'nginx', version, platform));
    }
  }

  function makeProjectManagerContext(projects = []) {
    const store = {
      settings: { defaultTld: 'test', portRangeStart: 8000, webServer: 'nginx' },
      projects: [...projects],
    };

    return {
      configStore: {
        get: vi.fn((key, def) => (key in store ? store[key] : def)),
        set: vi.fn((key, val) => { store[key] = val; }),
      },
      getResourcesPath: () => resourcePath,
      getDataPath: () => path.join(tempRoot, 'data'),
      getDefaultWebServerVersion: () => '1.28',
      getEffectiveWebServerVersion: () => '1.28',
      findProjectByPath: (list, p) => list.find((item) => item.path === p),
      findProjectByName: (list, n) => list.find((item) => item.name === n),
      assertProjectDomainsAvailable: vi.fn(),
      getDefaultEnvironment: vi.fn(() => ({})),
      compatibilityManager: { checkCompatibility: vi.fn(() => ({ warnings: [] })) },
      createVirtualHost: vi.fn().mockResolvedValue(undefined),
      updateHostsFile: vi.fn().mockResolvedValue({ success: true }),
      ensureCliInstalled: vi.fn().mockResolvedValue(undefined),
      runInstallation: vi.fn().mockResolvedValue(undefined),
      managers: {
        log: { systemWarn: vi.fn(), systemError: vi.fn(), systemInfo: vi.fn(), project: vi.fn() },
        ssl: { waitForReady: vi.fn().mockResolvedValue(undefined), createCertificate: vi.fn().mockResolvedValue(undefined) },
        service: { reloadNginx: vi.fn().mockResolvedValue(undefined), reloadApache: vi.fn().mockResolvedValue(undefined) },
      },
      ...catalogMixin,
      ...createMixin,
      ...runtimeFrameworkMixin,
      ...lifecycleMixin,
    };
  }

  describe('Auto-detecting project types on disk', () => {
    it('detects Django (manage.py), Python (pyproject.toml / requirements.txt), Go (go.mod), and Rust (Cargo.toml)', async () => {
      const ctx = makeProjectManagerContext();

      const djangoDir = path.join(tempRoot, 'my-django');
      const goDir = path.join(tempRoot, 'my-go-api');
      const rustDir = path.join(tempRoot, 'my-rust-svc');
      const fastapiDir = path.join(tempRoot, 'my-fastapi');
      await fs.ensureDir(djangoDir);
      await fs.ensureDir(goDir);
      await fs.ensureDir(rustDir);
      await fs.ensureDir(fastapiDir);

      await fs.writeFile(path.join(djangoDir, 'manage.py'), '#!/usr/bin/env python\n');
      await fs.writeFile(path.join(goDir, 'go.mod'), 'module example.com/app\n');
      await fs.writeFile(path.join(rustDir, 'Cargo.toml'), '[package]\nname = "svc"\n');
      await fs.writeFile(path.join(fastapiDir, 'pyproject.toml'), '[project]\nname = "api"\n');

      expect(await ctx.detectProjectType(djangoDir)).toBe('python');
      expect(await ctx.detectProjectType(fastapiDir)).toBe('python');
      expect(await ctx.detectProjectType(goDir)).toBe('go');
      expect(await ctx.detectProjectType(rustDir)).toBe('rust');
    });
  });

  describe('Creating Python (Django), Go, and Rust projects without PHP installed', () => {
    it('creates a Django project with Python 3.13, assigns appPort 8000, and registers python-app supervisor process', async () => {
      await installFakeRuntime('python', '3.13');
      await installFakeRuntime('nginx', '1.28');
      const ctx = makeProjectManagerContext();

      const project = await ctx.createProject({
        name: 'Shop Django',
        path: path.join(tempRoot, 'shop-django'),
        type: 'python',
        pythonFramework: 'django',
        installFresh: false,
        services: { python: true, pythonVersion: '3.13' },
      });

      expect(project.type).toBe('python');
      expect(project.services.python).toBe(true);
      expect(project.services.pythonVersion).toBe('3.13');
      expect(project.appPort).toBe(8000);
      expect(project.pythonStartCommand).toBe('python manage.py runserver 127.0.0.1:8000');
      expect(project.supervisor.processes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'python-app',
            command: 'python manage.py runserver 127.0.0.1:8000',
            environment: expect.objectContaining({ PORT: '8000', PYTHONUNBUFFERED: '1' }),
          }),
        ])
      );

      // Creating a second Django project when port 8000 is taken must sync the auto-incremented port into pythonStartCommand
      const secondProject = await ctx.createProject({
        name: 'Second Django',
        path: path.join(tempRoot, 'second-django'),
        type: 'python',
        pythonFramework: 'django',
        appPort: 8000,
        pythonStartCommand: 'python manage.py runserver 127.0.0.1:8000',
        installFresh: false,
        services: { python: true, pythonVersion: '3.13' },
      });
      expect(secondProject.appPort).toBe(8001);
      expect(secondProject.pythonStartCommand).toBe('python manage.py runserver 127.0.0.1:8001');
      expect(secondProject.supervisor.processes[0].command).toBe('python manage.py runserver 127.0.0.1:8001');
    });

    it('creates Go and Rust projects with unique auto-incremented appPorts and blocks if runtime binary is missing', async () => {
      await installFakeRuntime('go', '1.27');
      await installFakeRuntime('nginx', '1.28');
      const ctx = makeProjectManagerContext();

      // Missing Rust binary throws clear error
      await expect(ctx.createProject({
        name: 'Rust API',
        path: path.join(tempRoot, 'rust-api'),
        type: 'rust',
        services: { rust: true, rustVersion: '1.101' },
      })).rejects.toThrow(/Rust 1\.101 is not installed/i);

      // Go succeeds on port 8080
      const goProject = await ctx.createProject({
        name: 'Go API',
        path: path.join(tempRoot, 'go-api'),
        type: 'go',
        goFramework: 'gin',
        installFresh: false,
        services: { go: true, goVersion: '1.27' },
      });
      expect(goProject.appPort).toBe(8080);
      expect(goProject.supervisor.processes[0].name).toBe('go-app');

      // Install Rust and create Rust project -> gets port 8081 (no collision with Go's 8080!)
      await installFakeRuntime('rust', '1.101');
      const rustProject = await ctx.createProject({
        name: 'Rust API',
        path: path.join(tempRoot, 'rust-api'),
        type: 'rust',
        rustFramework: 'axum',
        installFresh: false,
        services: { rust: true, rustVersion: '1.101' },
      });
      expect(rustProject.appPort).toBe(8081);
      expect(rustProject.supervisor.processes[0].name).toBe('rust-app');
      expect(rustProject.supervisor.processes[0].command).toBe('cargo run');
    });
  });

  describe('Scaffolding starter files for Python, Go, and Rust', () => {
    it('scaffolds FastAPI, Flask, Go (net/http), and Rust (Axum) starter files cleanly', async () => {
      const ctx = makeProjectManagerContext();

      const fastapiPath = path.join(tempRoot, 'scaf-fastapi');
      await ctx.installPythonFramework({
        name: 'FastAPI Demo',
        path: fastapiPath,
        pythonFramework: 'fastapi',
        appPort: 8001,
        services: { pythonVersion: '3.13' },
      });
      expect(await fs.pathExists(path.join(fastapiPath, 'main.py'))).toBe(true);
      expect(await fs.readFile(path.join(fastapiPath, 'requirements.txt'), 'utf8')).toContain('uvicorn');

      const goPath = path.join(tempRoot, 'scaf-go');
      await ctx.installGoFramework({
        name: 'Go Service',
        path: goPath,
        goFramework: 'nethttp',
        appPort: 8080,
        services: { goVersion: '1.27' },
      });
      expect(await fs.pathExists(path.join(goPath, 'main.go'))).toBe(true);
      expect(await fs.pathExists(path.join(goPath, 'go.mod'))).toBe(true);

      const rustPath = path.join(tempRoot, 'scaf-rust');
      await ctx.installRustFramework({
        name: 'Rust Axum',
        path: rustPath,
        rustFramework: 'axum',
        appPort: 8082,
        services: { rustVersion: '1.101' },
      });
      expect(await fs.readFile(path.join(rustPath, 'Cargo.toml'), 'utf8')).toContain('axum = "0.8"');
      expect(await fs.readFile(path.join(rustPath, 'src', 'main.rs'), 'utf8')).toContain('axum::serve');
    });

    it('scaffolds Django, patches ALLOWED_HOSTS, and avoids reserved Python module names', async () => {
      const { EventEmitter } = require('events');
      const childProcess = require('child_process');
      await installFakeRuntime('python', '3.13');
      const pthFile = path.join(resourcePath, 'python', '3.13', platform, 'python313._pth');
      if (process.platform === 'win32') {
        await fs.writeFile(pthFile, 'python313.zip\n.\n\n# Uncomment to run site.main() automatically\n#import site\n', 'utf8');
      }

      const djangoPath = path.join(tempRoot, 'scaf-django');
      const spawnCalls = [];
      const spawnSpy = vi.spyOn(childProcess, 'spawn').mockImplementation((cmd, args, opts) => {
        spawnCalls.push({ cmd, args, opts });
        const proc = new EventEmitter();
        proc.stdout = new EventEmitter();
        proc.stderr = new EventEmitter();
        setTimeout(async () => {
          if (args.includes('startproject')) {
            const pkgName = args[3];
            const settingsFile = path.join(opts.cwd, pkgName, 'settings.py');
            await fs.ensureDir(path.dirname(settingsFile));
            await fs.writeFile(settingsFile, "DEBUG = True\nALLOWED_HOSTS = []\n", 'utf8');
          }
          proc.emit('close', 0);
        }, 0);
        return proc;
      });

      vi.resetModules();
      const freshRuntimeFramework = require('../../../../src/main/services/project/installation/runtimeFramework');
      const ctx = {
        ...makeProjectManagerContext(),
        ...freshRuntimeFramework,
      };

      await ctx.installPythonFramework({
        name: 'Django',
        domain: 'django.test',
        path: djangoPath,
        pythonFramework: 'django',
        appPort: 8000,
        services: { pythonVersion: '3.13' },
      });

      expect(spawnSpy).toHaveBeenCalledTimes(2);
      expect(spawnCalls[0].args).toEqual(['-m', 'pip', 'install', 'django']);
      expect(spawnCalls[1].args).toEqual(['-m', 'django', 'startproject', 'django_project', '.']);

      const settingsContent = await fs.readFile(path.join(djangoPath, 'django_project', 'settings.py'), 'utf8');
      expect(settingsContent).toContain("ALLOWED_HOSTS = ['localhost', '127.0.0.1', 'django.test']");
      expect(await fs.readFile(path.join(djangoPath, 'requirements.txt'), 'utf8')).toContain('Django>=5.0');
      if (process.platform === 'win32') {
        const updatedPth = await fs.readFile(pthFile, 'utf8');
        expect(updatedPth).toMatch(/^import site$/m);
        expect(updatedPth).not.toMatch(/^#import site$/m);
        const siteCustomize = await fs.readFile(
          path.join(resourcePath, 'python', '3.13', platform, 'Lib', 'site-packages', 'sitecustomize.py'),
          'utf8'
        );
        expect(siteCustomize).toContain('os.getcwd()');
      }
    });

    it('fails cleanly when pip install django fails (e.g., network/DNS error or missing pip)', async () => {
      const { EventEmitter } = require('events');
      const childProcess = require('child_process');
      await installFakeRuntime('python', '3.13');
      const pthFile = path.join(resourcePath, 'python', '3.13', platform, 'python313._pth');
      if (process.platform === 'win32') {
        await fs.writeFile(pthFile, 'python313.zip\n.\n\n# Uncomment to run site.main() automatically\n#import site\n', 'utf8');
      }

      const djangoPath = path.join(tempRoot, 'scaf-django-fail');
      const spawnSpy = vi.spyOn(childProcess, 'spawn').mockImplementation(() => {
        const proc = new EventEmitter();
        proc.stdout = new EventEmitter();
        proc.stderr = new EventEmitter();
        setTimeout(() => {
          proc.stderr.emit('data', Buffer.from('ERROR: Could not find a version that satisfies the requirement django (DNS resolution failed)\n'));
          proc.emit('close', 1);
        }, 0);
        return proc;
      });

      vi.resetModules();
      const freshRuntimeFramework = require('../../../../src/main/services/project/installation/runtimeFramework');
      const ctx = {
        ...makeProjectManagerContext(),
        ...freshRuntimeFramework,
      };

      await expect(ctx.installPythonFramework({
        name: 'My Django',
        domain: 'my-django.test',
        path: djangoPath,
        pythonFramework: 'django',
        appPort: 8000,
        services: { pythonVersion: '3.13' },
      })).rejects.toThrow(/DNS resolution failed/i);

      expect(spawnSpy).toHaveBeenCalledTimes(1);
      expect(await fs.pathExists(path.join(djangoPath, 'requirements.txt'))).toBe(false);
    });
  });

  describe('Binary validation, VHost reverse proxying, and Supervisor command resolution', () => {
    it('validates Python/Go/Rust binaries without requiring PHP and routes them to proxy vhosts', async () => {
      await installFakeRuntime('python', '3.13');
      await installFakeRuntime('go', '1.27');
      await installFakeRuntime('rust', '1.101');
      await installFakeRuntime('nginx', '1.28');

      const ctx = makeProjectManagerContext();
      expect(await ctx.validateProjectBinaries({ type: 'python', webServer: 'nginx', services: { pythonVersion: '3.13' } })).toEqual([]);
      expect(await ctx.validateProjectBinaries({ type: 'go', webServer: 'nginx', services: { goVersion: '1.27' } })).toEqual([]);
      expect(await ctx.validateProjectBinaries({ type: 'rust', webServer: 'nginx', services: { rustVersion: '1.101' } })).toEqual([]);

      // VHost orchestration uses proxy vhosts with appPort
      const vhostCtx = {
        ...ctx,
        ...vhostOrchestrationMixin,
        createProxyNginxVhost: vi.fn().mockResolvedValue(undefined),
        createNginxVhost: vi.fn().mockResolvedValue(undefined),
        syncProjectLocalProxy: vi.fn().mockResolvedValue(false),
      };

      await vhostCtx.createVirtualHost({ id: 'p1', type: 'python', webServer: 'nginx', appPort: 8000 });
      await vhostCtx.createVirtualHost({ id: 'p2', type: 'go', webServer: 'nginx', appPort: 8080 });
      await vhostCtx.createVirtualHost({ id: 'p3', type: 'rust', webServer: 'nginx', appPort: 8081 });

      expect(vhostCtx.createProxyNginxVhost).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }), 8000, null);
      expect(vhostCtx.createProxyNginxVhost).toHaveBeenCalledWith(expect.objectContaining({ id: 'p2' }), 8080, null);
      expect(vhostCtx.createProxyNginxVhost).toHaveBeenCalledWith(expect.objectContaining({ id: 'p3' }), 8081, null);
      expect(vhostCtx.createNginxVhost).not.toHaveBeenCalled();
    });

    it('resolves go and cargo commands in Supervisor with GOROOT and CARGO_HOME', async () => {
      await installFakeRuntime('go', '1.27');
      await installFakeRuntime('rust', '1.101');

      const supCtx = {
        resourcePath,
        configStore: { get: vi.fn(() => ({})) },
        ...supervisorHelpers,
      };

      const goResolved = await supCtx.resolveProcessCommand(
        { type: 'go', services: { goVersion: '1.27' } },
        { name: 'go-app', command: 'go run .' }
      );
      expect(goResolved.command).toBe(path.join(resourcePath, 'go', '1.27', platform, 'bin', `go${exe}`));
      expect(goResolved.args).toEqual(['run', '.']);
      expect(goResolved.env.GOROOT).toBe(path.join(resourcePath, 'go', '1.27', platform));

      const rustResolved = await supCtx.resolveProcessCommand(
        { type: 'rust', services: { rustVersion: '1.101' } },
        { name: 'rust-app', command: 'cargo run --release' }
      );
      expect(rustResolved.command).toBe(path.join(resourcePath, 'rust', '1.101', platform, 'bin', `cargo${exe}`));
      expect(rustResolved.args).toEqual(['run', '--release']);
      expect(rustResolved.env.CARGO_HOME).toBe(path.join(resourcePath, 'rust', '1.101', platform, 'cargo-home'));
    });

    it('supports optional Direct localhost mode (webServer="none") with no Nginx/Apache, no SSL, and no hosts UAC call', async () => {
      await installFakeRuntime('go', '1.27');
      // Deliberately do NOT install Nginx or Apache
      const ctx = {
        ...helpersMixin,
        ...serviceDepsMixin,
        ...vhostOrchestrationMixin,
        ...makeProjectManagerContext(),
      };

      const project = await ctx.createProject({
        name: 'Go Direct',
        path: path.join(tempRoot, 'go-direct'),
        type: 'go',
        webServer: 'none',
        installFresh: false,
        services: { go: true, goVersion: '1.27' },
      });

      expect(project.webServer).toBe('none');
      expect(project.ssl).toBe(false);
      expect(project.domain).toBe('localhost:8080');
      expect(project.domains).toEqual([]);
      expect(ctx.updateHostsFile).not.toHaveBeenCalled();
      expect(ctx.managers.ssl.createCertificate).not.toHaveBeenCalled();
      expect(ctx.getProjectUrl(project)).toBe('http://localhost:8080');
      expect(ctx.getProjectServiceDependencies(project)).toEqual([]);
      expect(await ctx.validateProjectBinaries(project)).toEqual([]);
    });

    it('proxies Go/Rust through Apache on standard front-door port 80 to internal 127.0.0.1:<appPort>', async () => {
      const ctx = {
        ...makeProjectManagerContext(),
        ...helpersMixin,
        ...vhostApacheMixin,
        ensureProjectSslCertificates: vi.fn().mockResolvedValue(false),
      };
      ctx.managers.service.getServicePorts = vi.fn(() => ({ httpPort: 80, sslPort: 443 }));

      const result = await ctx.createProxyApacheVhost(
        { id: 'go-apache', name: 'Go Apache', domain: 'goapache.test', domains: ['goapache.test'], webServer: 'apache', ssl: false, appPort: 8080 },
        8080,
        '2.4'
      );

      expect(result.finalHttpPort).toBe(80);
      const conf = await fs.readFile(result.configPath, 'utf8');
      expect(conf).toContain('<VirtualHost *:80>');
      expect(conf).toContain('ProxyPass / http://127.0.0.1:8080/ retry=0');
    });
  });
});
