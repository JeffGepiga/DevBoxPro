const path = require('path');
const fs = require('fs-extra');

const SITECUSTOMIZE_MARKER = '# DevBox Pro: ensure cwd and PYTHONPATH are on sys.path';
const SITECUSTOMIZE_CONTENT = `${SITECUSTOMIZE_MARKER}
import os
import sys

_cwd = os.getcwd()
if _cwd and _cwd not in sys.path:
    sys.path.insert(0, _cwd)

_pypath = os.environ.get('PYTHONPATH', '')
for _entry in reversed(_pypath.split(os.pathsep)):
    if _entry and _entry not in sys.path:
        sys.path.insert(0, _entry)
`;

/**
 * Windows embeddable Python ships with a `python3XX._pth` file that:
 * 1. Comments out `#import site` (preventing `Lib/site-packages` and `pip` from loading)
 * 2. Isolates `sys.path` so the current working directory and `PYTHONPATH` are NOT added
 *    (breaking `python manage.py runserver`, `uvicorn main:app`, and local module imports).
 *
 * This helper uncomments `import site` and installs `Lib/site-packages/sitecustomize.py`
 * so both `pip` and local project imports work out of the box.
 */
async function ensureWindowsPythonEnvironment(pythonDir, pythonVersion = '') {
  if (process.platform !== 'win32' || !pythonDir) {
    return;
  }

  try {
    const majorMinor = String(pythonVersion || '').replace(/\./g, '');
    const candidates = [];
    if (majorMinor) {
      candidates.push(path.join(pythonDir, `python${majorMinor}._pth`));
    }

    if (await fs.pathExists(pythonDir)) {
      const entries = await fs.readdir(pythonDir);
      for (const entry of entries) {
        if (/^python\d+\._pth$/i.test(entry)) {
          const full = path.join(pythonDir, entry);
          if (!candidates.includes(full)) {
            candidates.push(full);
          }
        }
      }
    }

    for (const pthFile of candidates) {
      if (await fs.pathExists(pthFile)) {
        const content = await fs.readFile(pthFile, 'utf8');
        if (/^#\s*import\s+site\b/m.test(content)) {
          const updated = content.replace(/^#\s*import\s+site\b/m, 'import site');
          await fs.writeFile(pthFile, updated, 'utf8');
        }
      }
    }

    const sitePackagesDir = path.join(pythonDir, 'Lib', 'site-packages');
    await fs.ensureDir(sitePackagesDir);
    const siteCustomizePath = path.join(sitePackagesDir, 'sitecustomize.py');
    const existing = (await fs.pathExists(siteCustomizePath))
      ? await fs.readFile(siteCustomizePath, 'utf8')
      : '';

    if (!existing.includes(SITECUSTOMIZE_MARKER)) {
      const nextContent = existing
        ? `${existing.trimEnd()}\n\n${SITECUSTOMIZE_CONTENT}`
        : SITECUSTOMIZE_CONTENT;
      await fs.writeFile(siteCustomizePath, nextContent, 'utf8');
    }
  } catch {
    // Non-fatal; caller will surface any remaining runtime error
  }
}

module.exports = {
  SITECUSTOMIZE_MARKER,
  ensureWindowsPythonEnvironment,
};
