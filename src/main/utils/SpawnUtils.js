/**
 * Spawn utilities to replace exec/execSync for Electron production builds
 * Avoids CMD window flash and buffer size limits
 */
const path = require('path');
const { spawn, spawnSync } = require('child_process');

/**
 * Run a command synchronously using spawn (no CMD window flash)
 * @param {string} command - The command to run
 * @param {string[]} args - Command arguments
 * @param {object} options - Spawn options
 * @returns {object} - { stdout, stderr, status, error }
 */
function spawnSyncSafe(command, args = [], options = {}) {
    const defaultOptions = {
        windowsHide: true,
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 10000,
        ...options,
    };

    try {
        const result = spawnSync(command, args, defaultOptions);
        return {
            stdout: result.stdout ? result.stdout.toString() : '',
            stderr: result.stderr ? result.stderr.toString() : '',
            status: result.status,
            error: result.error,
        };
    } catch (error) {
        return {
            stdout: '',
            stderr: '',
            status: -1,
            error,
        };
    }
}

/**
 * Run a command asynchronously using spawn (no CMD window flash)
 * @param {string} command - The command to run
 * @param {string[]} args - Command arguments
 * @param {object} options - Spawn options
 * @returns {Promise<object>} - { stdout, stderr, code }
 */
function spawnAsync(command, args = [], options = {}) {
    return new Promise((resolve) => {
        const defaultOptions = {
            windowsHide: true,
            shell: false,
            stdio: ['pipe', 'pipe', 'pipe'],
            ...options,
        };

        const proc = spawn(command, args, defaultOptions);
        let stdout = '';
        let stderr = '';

        proc.stdout?.on('data', (data) => {
            stdout += data.toString();
            if (options.onStdout) options.onStdout(data.toString());
        });

        proc.stderr?.on('data', (data) => {
            stderr += data.toString();
            if (options.onStderr) options.onStderr(data.toString());
        });

        proc.on('error', (error) => {
            resolve({ stdout, stderr, code: -1, error });
        });

        proc.on('close', (code) => {
            resolve({ stdout, stderr, code });
        });

        // Timeout handling
        if (options.timeout) {
            setTimeout(() => {
                try {
                    proc.kill('SIGKILL');
                } catch (e) { }
                resolve({ stdout, stderr, code: -1, error: new Error('Timeout') });
            }, options.timeout);
        }
    });
}

/**
 * Create a sanitized environment object for spawned processes
 * Filters out sensitive environment variables that shouldn't be passed to child processes
 * @param {object} additionalEnv - Additional environment variables to include
 * @returns {object} - Sanitized environment object
 */
function getSanitizedEnv(additionalEnv = {}) {
    // Environment variables that should be filtered out for security
    const sensitivePatterns = [
        /^AWS_/, // AWS credentials
        /^AZURE_/, // Azure credentials
        /^GCP_/, // Google Cloud credentials
        /^GOOGLE_/, // Google credentials
        /SECRET/i, // Any secret
        /PASSWORD/i, // Passwords
        /TOKEN/i, // Tokens
        /KEY/i, // API keys (but allow PATH, PATHEXT, etc.)
        /CREDENTIAL/i, // Credentials
        /^NPM_TOKEN$/,
        /^GITHUB_TOKEN$/,
        /^GH_TOKEN$/,
    ];

    // Keys to always allow even if they match patterns
    const allowList = [
        'PATH',
        'PATHEXT',
        'HOMEDRIVE',
        'HOMEPATH',
        'USERPROFILE',
        'USERNAME',
        'TEMP',
        'TMP',
        'SYSTEMROOT',
        'WINDIR',
        'COMSPEC',
        'HOME',
        'USER',
        'SHELL',
        'TERM',
        'LANG',
        'LC_ALL',
        'NODE_ENV',
    ];

    const sanitized = {};

    for (const [key, value] of Object.entries(process.env)) {
        // Always allow whitelisted keys
        if (allowList.includes(key.toUpperCase())) {
            sanitized[key] = value;
            continue;
        }

        // Filter out sensitive variables
        const isSensitive = sensitivePatterns.some(pattern => pattern.test(key));
        if (!isSensitive) {
            sanitized[key] = value;
        }
    }

    // Add any additional environment variables
    return { ...sanitized, ...additionalEnv };
}

/**
 * Check if a command exists in PATH (replaces `where` / `which`)
 * @param {string} command - Command name to check
 * @returns {boolean} - True if command exists
 */
function commandExists(command) {
    const isWindows = process.platform === 'win32';

    if (isWindows) {
        const result = spawnSync('where.exe', [command], {
            windowsHide: true,
            shell: false,
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 5000,
        });
        return result.status === 0;
    } else {
        // On Unix, use 'which'
        const result = spawnSyncSafe('which', [command], {
            timeout: 5000,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        return result.status === 0;
    }
}

/**
 * Kill a process by name (Windows only)
 * @param {string} processName - Name of process to kill (e.g., 'nginx.exe')
 * @param {boolean} force - Use /F flag for force kill
 * @returns {Promise<void>}
 */
async function killProcessByName(processName, force = true) {
    if (process.platform !== 'win32') return;

    const args = force
        ? ['/F', '/IM', processName, '/T']
        : ['/IM', processName];

    await spawnAsync('taskkill.exe', args, {
        timeout: 5000,
        stdio: 'ignore',
    });
}

/**
 * Kill a process by PID
 * @param {number} pid - Process ID to kill
 * @param {boolean} force - Use /F flag for force kill
 * @returns {Promise<void>}
 */
async function killProcessByPid(pid, force = true) {
    if (process.platform !== 'win32') return;

    const args = force
        ? ['/F', '/PID', String(pid)]
        : ['/PID', String(pid)];

    await spawnAsync('taskkill.exe', args, {
        timeout: 5000,
        stdio: 'ignore',
    });
}

/**
 * Check if a process is running by name
 * @param {string} processName - Name of process to check
 * @returns {boolean}
 */
function isProcessRunning(processName) {
    if (process.platform !== 'win32') return false;

    const result = spawnSyncSafe('tasklist.exe', ['/FI', `IMAGENAME eq ${processName}`, '/NH'], {
        timeout: 5000,
    });

    return result.stdout.toLowerCase().includes(processName.toLowerCase());
}

/**
 * Get PIDs of processes matching criteria using PowerShell CIM (works on Windows 10 & 11+, where wmic.exe is removed)
 * @param {string} processName - Process name (e.g., 'php.exe')
 * @param {string} pathFilter - Filter by executable path or command line containing this path
 * @returns {number[]} - Array of PIDs
 */
function getProcessPidsByPath(processName, pathFilter) {
    if (process.platform !== 'win32' || !processName) return [];

    const normalizedName = String(processName).trim().toLowerCase();
    const normalizedPath = String(pathFilter || '').trim().replace(/\//g, '\\').replace(/\\+$/, '');
    const escapedName = normalizedName.replace(/'/g, "''");
    const escapedPath = normalizedPath.replace(/'/g, "''");

    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$targetName = '${escapedName}'
$targetPath = '${escapedPath}'
Get-CimInstance Win32_Process | Where-Object {
    $_.ProcessId -ne $PID -and $_.ProcessId -ne ${process.pid} -and
    $_.Name -and $_.Name.ToLowerInvariant() -eq $targetName -and (
        -not $targetPath -or
        ($_.ExecutablePath -and $_.ExecutablePath.Replace('/', '\\').IndexOf($targetPath, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) -or
        ($_.CommandLine -and $_.CommandLine.Replace('/', '\\').IndexOf($targetPath, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
    )
} | ForEach-Object { $_.ProcessId }
`.trim();

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    const result = spawnSyncSafe('powershell.exe', ['-NoProfile', '-EncodedCommand', encoded], {
        timeout: 8000,
    });

    if (result.status !== 0 || !result.stdout) return [];

    return result.stdout
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => /^\d+$/.test(line))
        .map(line => parseInt(line, 10));
}

async function getProcessDetailsByPid(pid) {
    if (process.platform !== 'win32' || !pid) {
        return null;
    }

    const script = [
        `$proc = Get-CimInstance Win32_Process -Filter \"ProcessId = ${pid}\"`,
        'if ($proc) {',
        '  [pscustomobject]@{',
        '    ProcessId = $proc.ProcessId',
        '    Name = $proc.Name',
        '    ExecutablePath = $proc.ExecutablePath',
        '    CommandLine = $proc.CommandLine',
        '  } | ConvertTo-Json -Compress',
        '}',
    ].join('; ');

    const result = await spawnAsync('powershell.exe', ['-NoProfile', '-Command', script], {
        timeout: 5000,
    });

    if (result.code !== 0 || !result.stdout?.trim()) {
        return null;
    }

    try {
        const parsed = JSON.parse(result.stdout.trim());
        return {
            pid: parsed.ProcessId,
            name: parsed.Name,
            executablePath: parsed.ExecutablePath,
            commandLine: parsed.CommandLine,
        };
    } catch {
        return null;
    }
}

/**
 * Kill processes by path filter
 * @param {string} processName - Process name
 * @param {string} pathFilter - Filter by command line containing this path
 * @returns {Promise<void>}
 */
async function killProcessesByPath(processName, pathFilter) {
    const pids = getProcessPidsByPath(processName, pathFilter);
    for (const pid of pids) {
        await killProcessByPid(pid, true);
    }
}

async function waitForProcessesByPathExit(processName, pathFilter, timeoutMs = 8000) {
    if (process.platform !== 'win32') return true;

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (getProcessPidsByPath(processName, pathFilter).length === 0) {
            return true;
        }

        await new Promise((resolve) => setTimeout(resolve, 100));
    }

    return false;
}

async function killProcessesInDirectory(dirPath) {
    if (process.platform !== 'win32' || !dirPath) return;

    const cleanPath = path.resolve(dirPath).replace(/[\/\\]+/g, '\\');
    const escaped = cleanPath.replace(/'/g, "''");

    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$target = '${escaped}'
Get-CimInstance Win32_Process | Where-Object {
    $_.ProcessId -ne $PID -and $_.ProcessId -ne ${process.pid} -and (
        ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($target, [System.StringComparison]::OrdinalIgnoreCase)) -or
        ($_.CommandLine -and $_.CommandLine -like ('*' + $target + '*'))
    )
} | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}
`.trim();

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    await spawnAsync('powershell.exe', ['-NoProfile', '-EncodedCommand', encoded], {
        timeout: 8000,
        stdio: 'ignore',
    });
}

module.exports = {
    spawnSyncSafe,
    spawnAsync,
    getSanitizedEnv,
    commandExists,
    killProcessByName,
    killProcessByPid,
    isProcessRunning,
    getProcessPidsByPath,
    getProcessDetailsByPid,
    killProcessesByPath,
    waitForProcessesByPathExit,
    killProcessesInDirectory,
};
