import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

require('../../helpers/mockElectronCjs');

const { buildSplashHtml, createSplashWindow, closeSplashWindow } = require('../../../src/main/utils/SplashWindow');

describe('utils/SplashWindow', () => {
  const originalPlaywrightEnv = process.env.PLAYWRIGHT_TEST;

  beforeEach(() => {
    delete process.env.PLAYWRIGHT_TEST;
  });

  afterEach(() => {
    if (originalPlaywrightEnv === undefined) {
      delete process.env.PLAYWRIGHT_TEST;
    } else {
      process.env.PLAYWRIGHT_TEST = originalPlaywrightEnv;
    }
  });

  it('builds splash HTML with title, spinner, and optional icon', () => {
    const html = buildSplashHtml({ iconDataUrl: 'data:image/png;base64,AAAA', isDark: true });
    expect(html).toContain('DevBox Pro');
    expect(html).toContain('Starting DevBox Pro...');
    expect(html).toContain('data:image/png;base64,AAAA');
    expect(html).toContain('class="spinner"');
  });

  it('skips creating splash window during Playwright E2E tests', () => {
    process.env.PLAYWRIGHT_TEST = 'true';
    expect(createSplashWindow()).toBeNull();
  });

  it('closes an active splash window safely', () => {
    const mockWin = {
      isDestroyed: vi.fn(() => false),
      destroy: vi.fn(),
      close: vi.fn(),
    };
    closeSplashWindow(mockWin);
    expect(mockWin.destroy).toHaveBeenCalledTimes(1);

    const destroyedWin = {
      isDestroyed: vi.fn(() => true),
      destroy: vi.fn(),
      close: vi.fn(),
    };
    closeSplashWindow(destroyedWin);
    expect(destroyedWin.destroy).not.toHaveBeenCalled();
    expect(destroyedWin.close).not.toHaveBeenCalled();
  });
});
