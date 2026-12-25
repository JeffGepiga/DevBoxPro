const path = require('path');
const fs = require('fs-extra');

/* eslint-disable no-control-regex */
const ANSI_OSC_REGEX = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const ANSI_CSI_REGEX = /(?:\x1b\[|\x9b)[0-?]*[ -/]*[@-~]/g;
const ANSI_ESC_REGEX = /\x1b[()][A-Za-z0-9]|\x1b[@-Z\\-_]/g;
const CONTROL_CHARS_REGEX = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
/* eslint-enable no-control-regex */

function sanitizeLogOutput(text = '') {
  return String(text)
    .replace(ANSI_OSC_REGEX, '')
    .replace(ANSI_CSI_REGEX, '')
    .replace(ANSI_ESC_REGEX, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(CONTROL_CHARS_REGEX, '');
}

module.exports = {
  sanitizeLogOutput,

  logOutput(projectId, processName, output, type) {
    const cleanOutput = sanitizeLogOutput(output);
    const timestamp = new Date().toISOString();

    if (this.logsPath) {
      const logFile = path.join(this.logsPath, `${projectId}-${processName}.log`);
      const prefix = type === 'stderr' ? '[ERR]' : '[OUT]';
      const formattedOutput = cleanOutput.split('\n')
        .filter((line) => line.trim())
        .map((line) => `[${timestamp}] ${prefix} ${line}`)
        .join('\n');

      if (formattedOutput) {
        fs.appendFileSync(logFile, formattedOutput + '\n');
      }
    }

    if (this.mainWindow && cleanOutput.trim()) {
      this.mainWindow.webContents.send('supervisor:output', {
        projectId,
        processName,
        output: cleanOutput,
        type,
        timestamp,
      });
    }
  },

  async getWorkerLogs(projectId, processName, lines = 200) {
    if (!this.logsPath) {
      return [];
    }

    const logFile = path.join(this.logsPath, `${projectId}-${processName}.log`);

    if (!await fs.pathExists(logFile)) {
      return [];
    }

    try {
      const content = await fs.readFile(logFile, 'utf8');
      const allLines = sanitizeLogOutput(content)
        .split('\n')
        .filter((line) => line.trim());
      return allLines.slice(-lines);
    } catch (error) {
      this.managers.log?.systemError('Error reading worker logs', { error: error.message });
      return [];
    }
  },

  async clearWorkerLogs(projectId, processName) {
    if (!this.logsPath) {
      return { success: false, error: 'Logs path not initialized' };
    }

    const logFile = path.join(this.logsPath, `${projectId}-${processName}.log`);

    try {
      if (await fs.pathExists(logFile)) {
        await fs.remove(logFile);
      }
      return { success: true };
    } catch (error) {
      this.managers.log?.systemError('Error clearing worker logs', { error: error.message });
      return { success: false, error: error.message };
    }
  },

  async getAllWorkerLogsForProject(projectId, lines = 100) {
    const project = this.getProject(projectId);
    if (!project || !project.supervisor?.processes) {
      return {};
    }

    const logs = {};
    for (const process of project.supervisor.processes) {
      logs[process.name] = await this.getWorkerLogs(projectId, process.name, lines);
    }
    return logs;
  },
};