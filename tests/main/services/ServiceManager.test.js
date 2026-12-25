/**
 * Tests for src/main/services/ServiceManager.js
 *
 * Phase 3.10 – Tests for service execution, multi-version tracking,
 * port mapping, process lifecycle, and orchestration (start/stop all).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import path from 'path';
import { EventEmitter } from 'events';
import * as childProcess from 'child_process';
import * as portUtils from '../../../src/main/utils/PortUtils';

vi.mock('child_process', () => {
    const stdout = { on: vi.fn() };
    const stderr = { on: vi.fn() };
    const mockProcess = {
        pid: 1234,
        stdout,
        stderr,
        kill: vi.fn(),
        killed: false,
        on: vi.fn((event, cb) => {
            // we won't auto-trigger exit/close so processes appear "running"
        }),
        once: vi.fn((event, cb) => {
            // tests can override spawn to provide an EventEmitter when needed
        }),
        unref: vi.fn()
    };
    return {
        spawn: vi.fn(() => mockProcess),
        exec: vi.fn((cmd, cb) => cb(null, { stdout: '', stderr: '' })),
        execFile: vi.fn((file, args, cb) => cb(null, { stdout: '', stderr: '' })),
        execSync: vi.fn(() => 'Syntax OK')
    };
});

const mockTreeKill = vi.fn((_pid, _signal, cb) => cb && cb());
require('module')._cache[require.resolve('tree-kill')] = {
    id: require.resolve('tree-kill'),
    filename: require.resolve('tree-kill'),
    loaded: true,
    exports: mockTreeKill
};

const fs = require('fs-extra');
vi.mock('fs-extra', () => ({
    ensureDir: vi.fn().mockResolvedValue(),
    ensureDirSync: vi.fn(),
    emptyDir: vi.fn().mockResolvedValue(),
    readdir: vi.fn().mockResolvedValue([]),
    pathExists: vi.fn().mockResolvedValue(true),
    pathExistsSync: vi.fn().mockReturnValue(true),
    readFile: vi.fn().mockResolvedValue('user=root\npassword=root'),
    readFileSync: vi.fn().mockReturnValue(''),
    writeFile: vi.fn().mockResolvedValue(),
    writeFileSync: vi.fn(),
    copy: vi.fn().mockResolvedValue(),
    move: vi.fn().mockResolvedValue(),
    remove: vi.fn().mockResolvedValue()
}));

vi.mock('../../../src/main/utils/PortUtils', () => ({
    isPortAvailable: vi.fn().mockResolvedValue(true),
    findAvailablePort: vi.fn().mockResolvedValue(9999),
    getProcessOnPort: vi.fn().mockResolvedValue(null),
}));

vi.mock('../../../src/main/utils/SpawnUtils', () => ({
    spawnSyncSafe: vi.fn(() => ({ status: 0, stdout: '', stderr: '' })),
    killProcessesByPath: vi.fn().mockResolvedValue(),
    isProcessRunning: vi.fn().mockReturnValue(false),
    waitForProcessesByPathExit: vi.fn().mockResolvedValue(),
    killProcessByName: vi.fn().mockResolvedValue(),
    killProcessByPid: vi.fn().mockResolvedValue(),
    getProcessPidsByPath: vi.fn().mockReturnValue([]),
}));

require('../../helpers/mockElectronCjs');
const { ServiceManager } = require('../../../src/main/services/ServiceManager');

function makeConfigStore() {
    let store = {
        'services.mysql.version': '8.4',
        'services.mysql.port': 3306,
        'services.nginx.version': '1.28',
        'services.nginx.port': 80,
    };
    return {
        get: vi.fn((key, def) => key in store ? store[key] : def),
        set: vi.fn((key, val) => { store[key] = val; }),
        _getStore: () => store,
    };
}

describe('ServiceManager', () => {
    let mgr, configStore, managers;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(fs, 'pathExists').mockResolvedValue(true);
        portUtils.isPortAvailable.mockResolvedValue(true);
        portUtils.findAvailablePort.mockResolvedValue(9999);
        portUtils.getProcessOnPort.mockResolvedValue(null);
        vi.spyOn(require('../../../src/main/utils/SpawnUtils'), 'getProcessDetailsByPid').mockResolvedValue(null);
        configStore = makeConfigStore();

        // Mock sub-managers that ServiceManager needs
        managers = {
            phpManager: {
                getAvailableVersions: vi.fn().mockReturnValue(['8.3', '8.2']),
                getDefaultVersion: vi.fn().mockReturnValue('8.3'),
                getPhpBinaryPath: vi.fn().mockReturnValue('/path/to/php')
            },
            project: {
                regenerateAllNginxVhosts: vi.fn().mockResolvedValue(),
                regenerateAllApacheVhosts: vi.fn().mockResolvedValue(),
                runningProjects: new Map(),
            },
            log: {
                systemInfo: vi.fn(),
                systemWarn: vi.fn(),
                systemError: vi.fn(),
                service: vi.fn()
            }
        };

        mgr = new ServiceManager('/resources', configStore, managers);

        // Manually initialize Maps that constructor leaves empty but initialize() fills
        const services = ['nginx', 'apache', 'mysql', 'mariadb', 'redis', 'mailpit', 'phpmyadmin'];
        for (const s of services) {
            mgr.serviceStatus.set(s, { status: 'stopped' });
            mgr.runningVersions.set(s, new Map());
        }

        // We override some complex internal methods for testing orchestration
        vi.spyOn(mgr, 'startMySQL').mockResolvedValue(true);
        vi.spyOn(mgr, 'startMariaDB').mockResolvedValue(true);
        vi.spyOn(mgr, 'startRedis').mockResolvedValue(true);
        vi.spyOn(mgr, 'startNginx').mockResolvedValue(true);
        vi.spyOn(mgr, 'startMailpit').mockResolvedValue(true);
        vi.spyOn(mgr, 'startPhpMyAdmin').mockResolvedValue(true);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    // ═══════════════════════════════════════════════════════════════════
    // Core Methods
    // ═══════════════════════════════════════════════════════════════════

    describe('getProcessKey', () => {
        it('creates a composite key for service state tracking', () => {
            expect(mgr.getProcessKey('mysql', '8.4')).toBe('mysql-8.4');
            expect(mgr.getProcessKey('redis', '7.4')).toBe('redis-7.4');
            // When no version is provided, it uses default string logic
            expect(mgr.getProcessKey('mailpit', null)).toBe('mailpit');
        });

        it('keeps a bounded process output snippet for system-log diagnostics', () => {
            const first = mgr.appendProcessOutputSnippet('', 'first line');
            const second = mgr.appendProcessOutputSnippet(first, 'second line', 30);
            const third = mgr.appendProcessOutputSnippet(second, 'third line that is longer', 30);

            expect(first).toBe('first line');
            expect(second).toContain('first line');
            expect(second).toContain('second line');
            expect(third.length).toBeLessThanOrEqual(30);
            expect(third).toContain('third line');
        });
    });

    describe('startService', () => {
        it('calls the corresponding specific start method for MySQL', async () => {
            await mgr.startService('mysql', '8.4');
            expect(mgr.startMySQL).toHaveBeenCalledWith('8.4');
        });

        it('retries once when MySQL startup times out', async () => {
            mgr.startMySQL
                .mockRejectedValueOnce(new Error('MySQL failed to start within 60000ms'))
                .mockResolvedValueOnce(true);
            const cleanupSpy = vi.spyOn(mgr, 'cleanupFailedStart').mockResolvedValue();

            const result = await mgr.startService('mysql', '8.4');

            expect(mgr.startMySQL).toHaveBeenCalledTimes(2);
            expect(cleanupSpy).toHaveBeenCalledWith('mysql', '8.4');
            expect(result).toEqual({
                success: true,
                service: 'mysql',
                version: '8.4',
                status: 'running',
            });
        });

        it('retries once when MySQL exits early with an abort startup error', async () => {
            mgr.startMySQL
                .mockRejectedValueOnce(new Error('MySQL exited before becoming ready: 2026-06-05T06:14:11.841061Z 0 [ERROR] [MY-010119] [Server] Aborting | exit code 1'))
                .mockResolvedValueOnce(true);
            const cleanupSpy = vi.spyOn(mgr, 'cleanupFailedStart').mockResolvedValue();

            const result = await mgr.startService('mysql', '8.4');

            expect(mgr.startMySQL).toHaveBeenCalledTimes(2);
            expect(cleanupSpy).toHaveBeenCalledWith('mysql', '8.4');
            expect(result).toEqual({
                success: true,
                service: 'mysql',
                version: '8.4',
                status: 'running',
            });
        });

        it('retries once when MariaDB exits early before becoming ready', async () => {
            mgr.startMariaDB
                .mockRejectedValueOnce(new Error('MariaDB exited before becoming ready: 2026-06-05 06:45:11 0 [ERROR] Aborting | exit code 1'))
                .mockResolvedValueOnce(true);
            const cleanupSpy = vi.spyOn(mgr, 'cleanupFailedStart').mockResolvedValue();

            const result = await mgr.startService('mariadb', '11.4');

            expect(mgr.startMariaDB).toHaveBeenCalledTimes(2);
            expect(cleanupSpy).toHaveBeenCalledWith('mariadb', '11.4');
            expect(result).toEqual({
                success: true,
                service: 'mariadb',
                version: '11.4',
                status: 'running',
            });
        });

        it('does not retry non-timeout startup failures', async () => {
            mgr.startRedis.mockRejectedValueOnce(new Error('redis config invalid'));
            const cleanupSpy = vi.spyOn(mgr, 'cleanupFailedStart').mockResolvedValue();

            await expect(mgr.startService('redis', '7.4')).rejects.toThrow('redis config invalid');

            expect(mgr.startRedis).toHaveBeenCalledTimes(1);
            expect(cleanupSpy).not.toHaveBeenCalled();
        });

        it('dispatches to Nginx', async () => {
            await mgr.startService('nginx', '1.26');
            expect(mgr.startNginx).toHaveBeenCalledWith('1.26');
        });

        it('serializes concurrent Apache and Nginx starts', async () => {
            let resolveNginxStart;
            mgr.startNginx.mockImplementation(() => new Promise((resolve) => {
                resolveNginxStart = resolve;
            }));
            const startApacheSpy = vi.spyOn(mgr, 'startApache').mockResolvedValue(true);

            const nginxStart = mgr.startService('nginx', '1.28');
            await Promise.resolve();

            const apacheStart = mgr.startService('apache', '2.4');
            await Promise.resolve();

            expect(mgr.startNginx).toHaveBeenCalledWith('1.28');
            expect(startApacheSpy).not.toHaveBeenCalled();

            resolveNginxStart(true);

            await nginxStart;
            await apacheStart;

            expect(startApacheSpy).toHaveBeenCalledWith('2.4');
        });

        it('throws an error for unknown service', async () => {
            await expect(mgr.startService('unknownservice')).rejects.toThrow('Unknown service');
        });

        it('rehydrates already-running managed database services during initialize', async () => {
            const checkPortOpenSpy = vi.spyOn(mgr, 'checkPortOpen').mockImplementation(async (port) => port === 3306);
            const managedSpy = vi.spyOn(mgr, 'isManagedServiceListeningOnPort').mockResolvedValue(true);

            await mgr.initialize();

            expect(mgr.serviceStatus.get('mysql')).toEqual(expect.objectContaining({
                status: 'running',
                version: '8.4',
                port: 3306,
            }));
            expect(mgr.runningVersions.get('mysql').get('8.4')).toEqual(expect.objectContaining({
                port: 3306,
            }));

            checkPortOpenSpy.mockRestore();
            managedSpy.mockRestore();
        });

        it('does not falsely rehydrate external/WSL listeners on port 3306 or 11211 as DevBox services', async () => {
            const checkPortOpenSpy = vi.spyOn(mgr, 'checkPortOpen').mockImplementation(async (port) => port === 3306 || port === 11211);
            const managedSpy = vi.spyOn(mgr, 'isManagedServiceListeningOnPort').mockResolvedValue(false);

            await mgr.initialize();

            expect(mgr.serviceStatus.get('mysql').status).toBe('stopped');
            expect(mgr.runningVersions.get('mysql').size).toBe(0);
            expect(mgr.serviceStatus.get('memcached').status).toBe('stopped');
            expect(mgr.runningVersions.get('memcached').size).toBe(0);

            checkPortOpenSpy.mockRestore();
            managedSpy.mockRestore();
        });

        it('rehydrates already-running managed MariaDB services during initialize', async () => {
            const checkPortOpenSpy = vi.spyOn(mgr, 'checkPortOpen').mockImplementation(async (port) => port === 3310);
            const managedSpy = vi.spyOn(mgr, 'isManagedServiceListeningOnPort').mockResolvedValue(true);

            await mgr.initialize();

            expect(mgr.serviceStatus.get('mariadb')).toEqual(expect.objectContaining({
                status: 'running',
                version: '11.4',
                port: 3310,
            }));
            expect(mgr.runningVersions.get('mariadb').get('11.4')).toEqual(expect.objectContaining({
                port: 3310,
            }));

            checkPortOpenSpy.mockRestore();
            managedSpy.mockRestore();
        });

        it('does not start a second copy of a rehydrated versioned service', async () => {
            mgr.runningVersions.get('mysql').set('8.4', { port: 3306, startedAt: new Date() });
            mgr.serviceStatus.set('mysql', { status: 'running', version: '8.4', port: 3306 });

            await expect(mgr.startService('mysql', '8.4')).resolves.toEqual({
                success: true,
                service: 'mysql',
                version: '8.4',
                status: 'running',
            });

            expect(mgr.startMySQL).not.toHaveBeenCalled();
        });

        it('does not start a second copy of a rehydrated MariaDB version', async () => {
            mgr.runningVersions.get('mariadb').set('11.4', { port: 3310, startedAt: new Date() });
            mgr.serviceStatus.set('mariadb', { status: 'running', version: '11.4', port: 3310 });

            await expect(mgr.startService('mariadb', '11.4')).resolves.toEqual({
                success: true,
                service: 'mariadb',
                version: '11.4',
                status: 'running',
            });

            expect(mgr.startMariaDB).not.toHaveBeenCalled();
        });

        it('adopts an already-running MariaDB 11.4 listener when the child handle was lost', async () => {
            mgr.startMariaDB.mockRestore();
            vi.spyOn(fs, 'pathExists').mockResolvedValue(true);
            portUtils.isPortAvailable.mockResolvedValueOnce(false);
            portUtils.getProcessOnPort.mockResolvedValue({ pid: 6140, address: '127.0.0.1:3310' });
            vi.spyOn(mgr, 'checkPortOpen').mockResolvedValue(true);
            vi.spyOn(mgr, 'ensureWindowsRuntimeDlls').mockResolvedValue();

            vi.spyOn(require('../../../src/main/utils/SpawnUtils'), 'getProcessDetailsByPid').mockResolvedValue({
                pid: 6140,
                name: 'mariadbd.exe',
                executablePath: path.join(mgr.getMariaDBPath('11.4'), 'bin', 'mariadbd.exe'),
                commandLine: `${path.join(mgr.getMariaDBPath('11.4'), 'bin', 'mariadbd.exe')} --defaults-file=${path.join(mgr.getDataPath(), 'mariadb', '11.4', 'my.cnf')}`,
            });

            await mgr.startMariaDB('11.4');

            expect(mgr.serviceStatus.get('mariadb')).toEqual(expect.objectContaining({
                status: 'running',
                version: '11.4',
                port: 3310,
            }));
            expect(mgr.runningVersions.get('mariadb').get('11.4')).toEqual(expect.objectContaining({
                port: 3310,
            }));
        });

        it('clears tracked MariaDB state when the process exits before it becomes healthy', async () => {
            mgr.startMariaDB.mockRestore();
            vi.spyOn(fs, 'pathExists').mockResolvedValue(true);
            portUtils.isPortAvailable.mockResolvedValueOnce(true);
            vi.spyOn(mgr, 'ensureWindowsRuntimeDlls').mockResolvedValue();
            vi.spyOn(mgr, 'createCredentialsInitFile').mockResolvedValue(null);
            vi.spyOn(mgr, 'createMariaDBConfig').mockResolvedValue();
            vi.spyOn(mgr, 'waitForService').mockImplementation(() => new Promise(() => {}));

            const proc = new EventEmitter();
            proc.pid = 4321;
            proc.stdout = new EventEmitter();
            proc.stderr = new EventEmitter();

            vi.spyOn(require('child_process'), 'spawn').mockImplementationOnce(() => proc);

            const startPromise = mgr.startMariaDB('11.4');
            await Promise.resolve();
            proc.emit('exit', 1, null);

            const result = await Promise.race([
                startPromise.then(() => ({ state: 'resolved' })).catch((error) => ({ state: 'rejected', error })),
                new Promise((resolve) => setTimeout(() => resolve({ state: 'timeout' }), 250)),
            ]);

            expect(result.state).toBe('rejected');
            expect(mgr.processes.has('mariadb-11.4')).toBe(false);
            expect(mgr.runningVersions.get('mariadb').has('11.4')).toBe(false);
            expect(mgr.serviceStatus.get('mariadb')).toEqual(expect.objectContaining({
                status: 'error',
            }));
        });

        it('waits for MariaDB port release during a rapid stop-start race before spawning again', async () => {
            mgr.startMariaDB.mockRestore();
            vi.spyOn(fs, 'pathExists').mockResolvedValue(true);
            portUtils.isPortAvailable
                .mockResolvedValueOnce(false)
                .mockResolvedValueOnce(true);
            vi.spyOn(mgr, 'checkPortOpen').mockResolvedValue(false);
            vi.spyOn(mgr, 'ensureWindowsRuntimeDlls').mockResolvedValue();
            vi.spyOn(mgr, 'createCredentialsInitFile').mockResolvedValue(null);
            vi.spyOn(mgr, 'createMariaDBConfig').mockResolvedValue();
            vi.spyOn(mgr, 'waitForService').mockResolvedValue(true);

            const proc = new EventEmitter();
            proc.pid = 4321;
            proc.stdout = new EventEmitter();
            proc.stderr = new EventEmitter();

            childProcess.spawn.mockImplementationOnce(() => proc);

            await mgr.startMariaDB('11.4');

            expect(mgr.processes.has('mariadb-11.4')).toBe(true);
            expect(mgr.serviceStatus.get('mariadb')).toEqual(expect.objectContaining({
                status: 'running',
                version: '11.4',
                port: 3310,
            }));
            expect(mgr.runningVersions.get('mariadb').get('11.4')).toEqual(expect.objectContaining({
                port: 3310,
            }));
        });

        it('quotes file paths in generated nginx config', async () => {
            configStore.getDataPath = vi.fn(() => 'C:/DevBox Pro/data');
            mgr.getNginxPath = vi.fn(() => 'C:/DevBox Pro/resources-user/nginx/1.28/win');
            const writeFileSpy = vi.spyOn(require('fs-extra'), 'writeFile');

            await mgr.createNginxConfig('C:/DevBox Pro/data/nginx/1.28/nginx.conf', 'C:/DevBox Pro/data/nginx/1.28/logs', 80, 443, '1.28');

            expect(writeFileSpy).toHaveBeenCalled();
            const [, config] = writeFileSpy.mock.calls.at(-1);
            expect(config).toContain('include       "C:/DevBox Pro/resources-user/nginx/1.28/win/conf/mime.types";');
            expect(config).toContain('include "C:/DevBox Pro/data/nginx/1.28/sites/*.conf";');
            expect(config).toContain('root "C:/DevBox Pro/data/www";');
        });

        it('quotes file paths in generated MySQL config', async () => {
            mgr.getMySQLPath = vi.fn(() => 'C:/DevBox Pro/resources-user/mysql/8.4/win');
            configStore.get.mockImplementation((key, def) => {
                if (key === 'settings') return { serverTimezone: 'UTC' };
                return def;
            });
            fs.writeFile.mockResolvedValue();

            await mgr.createMySQLConfig(
                'C:/DevBox Pro/data/mysql/8.4/my.cnf',
                'C:/DevBox Pro/data/mysql/8.4/data',
                3306,
                '8.4',
                'C:/DevBox Pro/data/mysql/8.4/credentials_init.sql'
            );

            expect(fs.writeFile).toHaveBeenCalled();
            const [, config] = fs.writeFile.mock.calls.at(-1);
            expect(config).toContain('basedir="C:/DevBox Pro/resources-user/mysql/8.4/win"');
            expect(config).toContain('datadir="C:/DevBox Pro/data/mysql/8.4/data"');
            expect(config).toContain('init-file="C:/DevBox Pro/data/mysql/8.4/credentials_init.sql"');
            expect(config).toContain('pid-file="C:/DevBox Pro/data/mysql/8.4/data/mysql.pid"');
            expect(config).toContain('log-error="C:/DevBox Pro/data/mysql/8.4/data/error.log"');
        });

        it('escapes user and password literals in generated MySQL credentials init file', async () => {
            mgr.getDataPath = vi.fn(() => 'C:/DevBox Pro/data');
            configStore.get.mockImplementation((key, def) => {
                if (key === 'settings') return { dbUser: "adm'in", dbPassword: "pa'ss\\word" };
                return def;
            });
            const writeFileSpy = vi.spyOn(fs, 'writeFile').mockResolvedValue();

            await mgr.createCredentialsInitFile('mysql', '8.4');

            expect(writeFileSpy).toHaveBeenCalled();
            const [, sql] = writeFileSpy.mock.calls.at(-1);
            expect(sql).toContain("CREATE USER IF NOT EXISTS 'adm''in'@'localhost' IDENTIFIED BY 'pa''ss\\\\word';");
            expect(sql).toContain("ALTER USER 'adm''in'@'127.0.0.1' IDENTIFIED BY 'pa''ss\\\\word';");
        });

        it('uses MySQL 5.7-compatible tuning options in generated config', async () => {
            mgr.getMySQLPath = vi.fn(() => 'C:/DevBox Pro/resources-user/mysql/5.7/win');
            configStore.get.mockImplementation((key, def) => {
                if (key === 'settings') return { serverTimezone: 'UTC' };
                return def;
            });
            fs.writeFile.mockResolvedValue();

            await mgr.createMySQLConfig(
                'C:/DevBox Pro/data/mysql/5.7/my.cnf',
                'C:/DevBox Pro/data/mysql/5.7/data',
                3308,
                '5.7'
            );

            const [, config] = fs.writeFile.mock.calls.at(-1);
            expect(config).toContain('innodb_log_file_size=64M');
            expect(config).toContain('innodb_log_files_in_group=2');
            expect(config).not.toContain('innodb_redo_log_capacity');
        });

        it('fails early when MySQL share assets are missing during initialization', async () => {
            vi.spyOn(require('fs-extra'), 'pathExists').mockResolvedValue(false);

            await expect(
                mgr.initializeMySQLData(
                    'C:/DevBox Pro/resources-user/mysql/8.4/win',
                    'C:/DevBox Pro/data/mysql/8.4/data',
                    '8.4'
                )
            ).rejects.toThrow('missing share/messages_to_error_log.txt');
        });

        it('accepts MySQL 5.7 share assets during initialization', async () => {
            const pathExistsSpy = vi.spyOn(require('fs-extra'), 'pathExists').mockImplementation(async (targetPath) => {
                const normalized = String(targetPath).replace(/\\/g, '/');
                return normalized.endsWith('/share/errmsg-utf8.txt');
            });
            const emptyDirSpy = vi.spyOn(require('fs-extra'), 'emptyDir').mockResolvedValue();
            mgr.ensureWindowsRuntimeDlls = vi.fn().mockResolvedValue(undefined);

            await expect(
                mgr.initializeMySQLData(
                    'C:/DevBox Pro/resources-user/mysql/5.7/win',
                    'C:/DevBox Pro/data/mysql/5.7/data',
                    '5.7'
                )
            ).rejects.toThrow('MySQL initialization failed to launch');

            pathExistsSpy.mockRestore();
            emptyDirSpy.mockRestore();
        });

        it('adopts legacy MySQL data from the old userData path when current data is empty', async () => {
            const legacyDataDir = mgr.getLegacyMySQLDataDir('8.4');
            const currentDataDir = 'C:/DevBox Pro/data/mysql/8.4/data';
            const currentMysqlDir = path.join(currentDataDir, 'mysql');
            const legacyMysqlDir = path.join(legacyDataDir, 'mysql');
            const fsExtra = require('fs-extra');

            vi.spyOn(fsExtra, 'pathExists').mockImplementation(async (targetPath) => {
                if (targetPath === currentMysqlDir) return false;
                if (targetPath === legacyMysqlDir) return true;
                return true;
            });
            vi.spyOn(fsExtra, 'readdir').mockResolvedValue([]);
            vi.spyOn(fsExtra, 'copy').mockResolvedValue();

            const adopted = await mgr.maybeAdoptLegacyMySQLData('8.4', currentDataDir);

            expect(adopted).toBe(true);
            expect(fs.copy).toHaveBeenCalledWith(legacyDataDir, currentDataDir, {
                overwrite: false,
                errorOnExist: false,
            });
            expect(managers.log.systemInfo).toHaveBeenCalledWith(
                'Adopted legacy MySQL 8.4 data directory',
                expect.objectContaining({ from: legacyDataDir, to: currentDataDir })
            );
        });

        it('detects recoverable MySQL redo corruption from the error log', async () => {
            const fsExtra = require('fs-extra');

            vi.spyOn(fsExtra, 'pathExists').mockResolvedValue(true);
            vi.spyOn(fsExtra, 'readFile').mockResolvedValue([
                '2026-03-19T07:45:56.897977Z 1 [ERROR] [MY-013882] [InnoDB] Missing redo log file .\\#innodb_redo\\#ib_redo6 (with start_lsn = 19656704).',
                '2026-03-19T07:45:56.898594Z 1 [ERROR] [MY-012930] [InnoDB] Plugin initialization aborted with error Generic error.',
            ].join('\n'));

            await expect(mgr.hasRecoverableMySQLRedoCorruption('C:/DevBox Pro/data/mysql/8.4/data')).resolves.toBe(true);
        });

        it('detects recoverable MySQL data dictionary failures from the error log', async () => {
            const fsExtra = require('fs-extra');

            vi.spyOn(fsExtra, 'pathExists').mockResolvedValue(true);
            vi.spyOn(fsExtra, 'readFile').mockResolvedValue([
                '2026-06-05T06:25:40.590140Z 1 [ERROR] [MY-010022] [Server] Failed to populate DD tables.',
                '2026-06-05T06:25:40.606486Z 0 [ERROR] [MY-010020] [Server] Data Dictionary initialization failed.',
            ].join('\n'));

            await expect(mgr.hasRecoverableMySQLDataDictionaryFailure('C:/DevBox Pro/data/mysql/8.4/data')).resolves.toBe(true);
        });

        it('archives corrupt MySQL redo logs before retrying startup', async () => {
            const fsExtra = require('fs-extra');

            vi.spyOn(fsExtra, 'pathExists').mockResolvedValue(true);
            vi.spyOn(fsExtra, 'move').mockResolvedValue();

            const recovered = await mgr.recoverCorruptMySQLRedoLogs('8.4', 'C:/DevBox Pro/data/mysql/8.4/data');

            expect(recovered).toBe(true);
            const [sourcePath, backupPath, moveOptions] = fsExtra.move.mock.calls.at(-1);
            expect(sourcePath.replace(/\\/g, '/')).toBe('C:/DevBox Pro/data/mysql/8.4/data/#innodb_redo');
            expect(backupPath.replace(/\\/g, '/')).toContain('C:/DevBox Pro/data/mysql/8.4/data/#innodb_redo.corrupt-');
            expect(moveOptions).toEqual({ overwrite: false });
            const [, warningDetails] = managers.log.systemWarn.mock.calls.at(-1);
            expect(managers.log.systemWarn).toHaveBeenCalledWith(
                'Recovered corrupt MySQL 8.4 redo logs',
                expect.any(Object)
            );
            expect(warningDetails.redoDir.replace(/\\/g, '/')).toBe('C:/DevBox Pro/data/mysql/8.4/data/#innodb_redo');
        });

        it('reinitializes MySQL data dictionary when only system schemas are present', async () => {
            const fsExtra = require('fs-extra');

            vi.spyOn(fsExtra, 'readdir').mockResolvedValue([
                { name: 'mysql', isDirectory: () => true },
                { name: 'performance_schema', isDirectory: () => true },
                { name: 'sys', isDirectory: () => true },
                { name: '#innodb_redo', isDirectory: () => true },
            ]);
            vi.spyOn(fsExtra, 'move').mockResolvedValue();
            vi.spyOn(fsExtra, 'ensureDir').mockResolvedValue();
            vi.spyOn(mgr, 'initializeMySQLData').mockResolvedValue();

            const recovered = await mgr.recoverCorruptMySQLDataDictionary(
                '8.4',
                'C:/DevBox Pro/data/mysql/8.4/data',
                'C:/DevBox Pro/resources-user/mysql/8.4/win'
            );

            expect(recovered).toBe(true);
            const [sourcePath, backupPath, moveOptions] = fsExtra.move.mock.calls.at(-1);
            expect(sourcePath.replace(/\\/g, '/')).toBe('C:/DevBox Pro/data/mysql/8.4/data');
            expect(backupPath.replace(/\\/g, '/')).toContain('C:/DevBox Pro/data/mysql/8.4/data.dd-corrupt-');
            expect(moveOptions).toEqual({ overwrite: false });
            expect(mgr.initializeMySQLData).toHaveBeenCalledWith(
                'C:/DevBox Pro/resources-user/mysql/8.4/win',
                'C:/DevBox Pro/data/mysql/8.4/data',
                '8.4'
            );
        });

        it('skips automatic data dictionary recovery when user schemas are present', async () => {
            const fsExtra = require('fs-extra');

            vi.spyOn(fsExtra, 'readdir').mockResolvedValue([
                { name: 'mysql', isDirectory: () => true },
                { name: 'app_db', isDirectory: () => true },
            ]);
            const moveSpy = vi.spyOn(fsExtra, 'move').mockResolvedValue();
            const initializeSpy = vi.spyOn(mgr, 'initializeMySQLData').mockResolvedValue();

            const recovered = await mgr.recoverCorruptMySQLDataDictionary(
                '8.4',
                'C:/DevBox Pro/data/mysql/8.4/data',
                'C:/DevBox Pro/resources-user/mysql/8.4/win'
            );

            expect(recovered).toBe(false);
            expect(moveSpy).not.toHaveBeenCalled();
            expect(initializeSpy).not.toHaveBeenCalled();
        });

        it('fails fast when mysqld exits before becoming ready', async () => {
            const proc = new EventEmitter();
            proc.pid = 4321;
            proc.stdout = new EventEmitter();
            proc.stderr = new EventEmitter();

            vi.spyOn(require('child_process'), 'spawn').mockImplementationOnce(() => proc);

            mgr.startMySQL.mockRestore();
            mgr.getMySQLPath = vi.fn(() => 'C:/DevBox Pro/resources-user/mysql/8.4/win');
            mgr.getDataPath = vi.fn(() => 'C:/DevBox Pro/data');
            mgr.getLegacyMySQLDataDir = vi.fn(() => 'C:/DevBox Pro/legacy/mysql/8.4/data');
            mgr.ensureWindowsRuntimeDlls = vi.fn().mockResolvedValue(undefined);
            mgr.maybeAdoptLegacyMySQLData = vi.fn().mockResolvedValue(false);
            mgr.createCredentialsInitFile = vi.fn().mockResolvedValue('C:/DevBox Pro/data/mysql/8.4/credentials_init.sql');
            mgr.createMySQLConfig = vi.fn().mockResolvedValue(undefined);
            mgr.waitForService = vi.fn(() => new Promise(() => {}));
            mgr.getMySQLErrorLogTail = vi.fn().mockResolvedValue('2026-03-20T14:53:59.272391Z 0 [System] [MY-015016] [Server] MySQL Server - end.');
            mgr.hasRecoverableMySQLRedoCorruption = vi.fn().mockResolvedValue(false);
            mgr.logServiceStartupFailure = vi.fn();

            vi.spyOn(fs, 'pathExists').mockImplementation(async (targetPath) => {
                const normalized = String(targetPath).replace(/\\/g, '/');
                return normalized.endsWith('/bin/mysqld.exe') || normalized.endsWith('/data/mysql/8.4/data/mysql');
            });

            const startPromise = mgr.startMySQL('8.4');
            setTimeout(() => {
                proc.emit('exit', 0);
            }, 10);

            const result = await Promise.race([
                startPromise.then(() => ({ state: 'resolved' })).catch((error) => ({ state: 'rejected', error })),
                new Promise((resolve) => setTimeout(() => resolve({ state: 'timeout' }), 2000)),
            ]);

            expect(result.state).toBe('rejected');
            expect(mgr.getMySQLErrorLogTail).toHaveBeenCalled();
            expect(mgr.serviceStatus.get('mysql').status).toBe('error');
            expect(mgr.serviceStatus.get('mysql').error).toContain('MySQL Server - end.');
        });
    });

    describe('stopService', () => {
        it('kills the tracked process and tree using tree-kill', async () => {
            vi.useFakeTimers();

            // Manually inject a fake tracked process
            mgr.processes.set('mysql-8.4', { pid: 9999 });
            portUtils.isPortAvailable.mockResolvedValue(true);

            const stopPromise = mgr.stopService('mysql', '8.4');
            await vi.runAllTimersAsync();
            await stopPromise;

            expect(mockTreeKill).toHaveBeenCalled();
            expect(mockTreeKill.mock.calls[0][0]).toBe(9999); // PID
            expect(mgr.processes.has('mysql-8.4')).toBe(false);
        }, 10000);

        it('waits for the MySQL port to be released before reporting stop complete', async () => {
            vi.useFakeTimers();

            mgr.processes.set('mysql-8.4', { pid: 9999 });
            mgr.runningVersions.get('mysql').set('8.4', { port: 3306, startedAt: new Date() });
            mgr.serviceStatus.set('mysql', {
                name: 'MySQL',
                status: 'running',
                port: 3306,
                pid: 9999,
                startedAt: Date.now(),
                version: '8.4',
                versioned: true,
            });

            vi.mocked(portUtils.isPortAvailable)
                .mockResolvedValueOnce(false)
                .mockResolvedValueOnce(true);

            const stopPromise = mgr.stopService('mysql', '8.4');

            await vi.runAllTimersAsync();
            await stopPromise;

            expect(mockTreeKill).toHaveBeenCalledWith(9999, 'SIGTERM', expect.any(Function));
            expect(mgr.serviceStatus.get('mysql').status).toBe('stopped');
        }, 10000);

        it('does nothing if service is not running', async () => {
            vi.useFakeTimers();

            // Not tracked
            portUtils.isPortAvailable.mockResolvedValue(true);

            const stopPromise = mgr.stopService('mysql', '8.4');
            await vi.runAllTimersAsync();
            await stopPromise;

            expect(mockTreeKill).not.toHaveBeenCalled();
        }, 10000);
    });

    describe('syncCredentialsToAllVersions', () => {
        it('restarts running MySQL with allowAdoptExisting disabled and updates database dbConfig', async () => {
            vi.useFakeTimers();
            mgr.managers.database = { dbConfig: { user: 'root', password: 'old' } };
            mgr.runningVersions.get('mysql').set('8.4', { port: 3306, startedAt: new Date() });

            vi.spyOn(mgr, 'stopService').mockResolvedValue({ success: true, service: 'mysql', version: '8.4' });
            vi.spyOn(mgr, 'startService').mockResolvedValue({ success: true, service: 'mysql', version: '8.4', status: 'running' });

            const syncPromise = mgr.syncCredentialsToAllVersions('root', '', 'old');
            await vi.runAllTimersAsync();
            const result = await syncPromise;

            expect(result.success).toBe(true);
            expect(result.mysql).toEqual([{ version: '8.4', success: true }]);
            expect(mgr.managers.database.dbConfig).toEqual({ user: 'root', password: '' });
            expect(mgr.stopService).toHaveBeenCalledWith('mysql', '8.4');
            expect(mgr.startService).toHaveBeenCalledWith('mysql', '8.4', { allowAdoptExisting: false });
        });

        it('reports failure and does not call startService when stopService fails to release the database port', async () => {
            mgr.runningVersions.get('mysql').set('8.4', { port: 3306, startedAt: new Date() });

            vi.spyOn(mgr, 'stopService').mockResolvedValue({
                success: false,
                service: 'mysql',
                version: '8.4',
                error: 'Port 3306 is still in use',
            });
            vi.spyOn(mgr, 'startService').mockResolvedValue({ success: true });

            const result = await mgr.syncCredentialsToAllVersions('root', '', 'old');

            expect(result.success).toBe(false);
            expect(result.mysql).toEqual([
                { version: '8.4', success: false, error: 'Port 3306 is still in use' },
            ]);
            expect(result.error).toContain('Port 3306 is still in use');
            expect(mgr.startService).not.toHaveBeenCalled();
        });
    });

    describe('restartService', () => {
        it('stops and then starts the service', async () => {
            vi.spyOn(mgr, 'stopService').mockResolvedValue(true);
            vi.spyOn(mgr, 'startService').mockResolvedValue(true);

            // We mock the status to contain version 8.4 so restart knows what to restart
            mgr.serviceStatus.set('mysql', { status: 'running', version: '8.4' });

            await mgr.restartService('mysql');

            expect(mgr.stopService).toHaveBeenCalledWith('mysql', null);
            expect(mgr.startService).toHaveBeenCalledWith('mysql', null);
        });
    });

    describe('startAllServices', () => {
        it('starts web server, db server, and helper services from config', async () => {
            vi.spyOn(mgr, 'startService').mockResolvedValue(true);

            // Assume the user has configured nginx and mysql, plus mailpit and phpMyAdmin
            configStore.get.mockImplementation((key, def) => {
                if (key === 'services.webserver') return 'nginx';
                if (key === 'services.database') return 'mysql';
                return def;
            });

            await mgr.startAllServices();

            // Should start Nginx (webserver)
            expect(mgr.startService).toHaveBeenCalledWith('nginx');
            // Should start MySQL (database)
            expect(mgr.startService).toHaveBeenCalledWith('mysql');
            // Should start built-in helpers
            expect(mgr.startService).toHaveBeenCalledWith('mailpit');
            expect(mgr.startService).toHaveBeenCalledWith('phpmyadmin');
        });
    });

    describe('stopAllServices', () => {
        it('stops every active process in the tracker Map', async () => {
            vi.spyOn(mgr, 'stopService').mockResolvedValue(true);

            // Mock running processes natively
            mgr.processes.set('mysql-8.4', { pid: 100 });
            mgr.processes.set('nginx-1.28', { pid: 101 });
            mgr.processes.set('mailpit-null', { pid: 102 });

            await mgr.stopAllServices();

            // stopAllServices loops through all Object.keys(this.serviceConfigs)
            expect(mgr.stopService).toHaveBeenCalledWith('mysql');
            expect(mgr.stopService).toHaveBeenCalledWith('nginx');
            expect(mgr.stopService).toHaveBeenCalledWith('mailpit');
            // serviceConfigs now includes mysql, mariadb, redis, nginx, apache, mailpit, phpmyadmin,
            // postgresql, mongodb, memcached, minio = 11 services
            expect(mgr.stopService).toHaveBeenCalledTimes(11);
        }, 15000);
    });

    // ═══════════════════════════════════════════════════════════════════
    // State Querying
    // ═══════════════════════════════════════════════════════════════════

    describe('Status Tracking', () => {
        it('can retrieve getRunningVersions correctly', () => {
            mgr.runningVersions.get('mysql').set('8.4', { port: 3306, startedAt: Date.now() });
            mgr.runningVersions.get('mysql').set('5.7', { port: 3308, startedAt: Date.now() });

            const running = mgr.getRunningVersions('mysql');
            expect(running.has('8.4')).toBe(true);
            expect(running.has('5.7')).toBe(true);
            expect(running.get('8.4').port).toBe(3306);
        });

        it('isVersionRunning returns boolean true if tracked', () => {
            mgr.runningVersions.get('redis').set('7.4', { pid: 200 });
            expect(mgr.isVersionRunning('redis', '7.4')).toBe(true);
            expect(mgr.isVersionRunning('redis', '6.0')).toBe(false);
        });

        it('getAllRunningVersions maps across all service namespaces', () => {
            mgr.runningVersions.get('mysql').set('8.4', { port: 3306 });
            mgr.runningVersions.get('nginx').set('1.28', { port: 80 });

            const all = mgr.getAllRunningVersions();
            expect(all.has('mysql')).toBe(true);
            expect(all.get('mysql').has('8.4')).toBe(true);
            expect(all.has('nginx')).toBe(true);
            expect(all.get('nginx').has('1.28')).toBe(true);
        });
    });

    describe('createApacheConfig', () => {
        it('only includes extra Listen directives for running Apache projects', async () => {
            configStore.get.mockImplementation((key, def) => {
                if (key === 'projects') {
                    return [
                        { id: 'apache-running', webServer: 'apache', networkAccess: true, port: 8001 },
                        { id: 'apache-stopped', webServer: 'apache', networkAccess: true, port: 8003 },
                        { id: 'nginx-running', webServer: 'nginx', networkAccess: true, port: 8004 },
                    ];
                }

                return def;
            });

            managers.project = {
                networkPort80Owner: null,
                runningProjects: new Map([
                    ['apache-running', { startedAt: new Date() }],
                    ['nginx-running', { startedAt: new Date() }],
                ]),
            };

            const confPath = path.join(process.cwd(), 'test-results', 'service-manager-httpd.conf');

            await mgr.createApacheConfig('/apache', confPath, '/logs', 8084, 8446, [8005]);

            expect(fs.writeFile).toHaveBeenCalled();
            const [, config] = fs.writeFile.mock.calls.at(-1);

            expect(config).toContain('Listen 0.0.0.0:8084');
            expect(config).toContain('Listen 0.0.0.0:8446');
            expect(config).toContain('Listen 0.0.0.0:8001');
            expect(config).toContain('Listen 0.0.0.0:8005');
            expect(config).not.toContain('Listen 0.0.0.0:8003');
            expect(config).not.toContain('Listen 0.0.0.0:8004');
        });
    });

    describe('front-door vhost regeneration', () => {
        it('routes nginx regeneration through the project manager hook', async () => {
            managers.project.runningProjects = new Map([
                ['apache-project', { startedAt: new Date() }],
            ]);

            await mgr.regenerateWebServerVhosts('nginx', '1.28');

            expect(managers.project.regenerateAllNginxVhosts).toHaveBeenCalledWith(null, '1.28');
        });

        it('routes apache regeneration through the project manager hook', async () => {
            managers.project.runningProjects = new Map([
                ['nginx-project', { startedAt: new Date() }],
            ]);

            await mgr.regenerateWebServerVhosts('apache', '2.4');

            expect(managers.project.regenerateAllApacheVhosts).toHaveBeenCalledWith(null, '2.4');
        });
    });

});
