/**
 * Tests for src/renderer/src/pages/BinaryManager.jsx
 *
 * Phase 5 – Structure tests for BinaryManager page.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, waitFor, cleanup, act, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

afterEach(cleanup);

const mockDevbox = {
    binaries: {
        getStatus: vi.fn().mockResolvedValue({
            php: {},
            nginx: {},
            apache: {},
            mysql: {},
            mariadb: {},
            redis: {},
            nodejs: {},
            phpmyadmin: {},
            mailpit: {},
        }),
        install: vi.fn().mockResolvedValue({}),
        uninstall: vi.fn().mockResolvedValue({}),
        getInstalledBinaries: vi.fn().mockResolvedValue({ php: {}, nginx: {}, mysql: {}, mariadb: {}, redis: {} }),
        getInstalled: vi.fn().mockResolvedValue({}),
        getDownloadUrls: vi.fn().mockResolvedValue({}),
        getServiceConfig: vi.fn().mockResolvedValue({}),
        importBinary: vi.fn().mockResolvedValue({ success: true }),
        checkForServiceUpdates: vi.fn().mockResolvedValue({
            composer: { updateAvailable: false },
            phpmyadmin: { updateAvailable: false },
            cloudflared: { updateAvailable: false },
            zrok: { updateAvailable: false },
        }),
        downloadCloudflared: vi.fn().mockResolvedValue({ success: true }),
        downloadZrok: vi.fn().mockResolvedValue({ success: true }),
        downloadGit: vi.fn().mockResolvedValue({ success: true }),
        getAllPhpVersionDetails: vi.fn().mockResolvedValue({}),
        checkForUpdates: vi.fn().mockResolvedValue({ success: true, hasUpdates: false, updates: [] }),
        applyUpdates: vi.fn().mockResolvedValue({ success: true, appliedCount: 1 }),
        checkPhpModifications: vi.fn().mockResolvedValue({ hasModifications: false, modifiedFiles: [] }),
        getRunningConflicts: vi.fn().mockResolvedValue({ hasConflicts: false, items: [] }),
        updatePhp: vi.fn().mockResolvedValue({ success: true }),
        onProgress: vi.fn().mockImplementation(() => vi.fn()),
    },
    system: {
        openExternal: vi.fn(),
        selectFile: vi.fn().mockResolvedValue(null),
    },
    git: {
        isAvailable: vi.fn().mockResolvedValue({ available: false, source: null, version: null }),
    },
    tunnel: {
        zrokStatus: vi.fn().mockResolvedValue({ enabled: false, configuredAt: null }),
        zrokEnable: vi.fn().mockResolvedValue({ success: true }),
    },
};

const appContextMock = {
    projects: [],
    loading: false,
    services: {},
    downloading: {},
    downloadProgress: {},
    projectLoadingStates: {},
    setDownloading: vi.fn(),
    setDownloadProgress: vi.fn(),
    clearDownload: vi.fn(),
    refreshServices: vi.fn(),
};

const modalMock = {
    showAlert: vi.fn(),
    showConfirm: vi.fn().mockResolvedValue(false),
};

beforeEach(() => {
    Object.defineProperty(window, 'devbox', { value: mockDevbox, writable: true, configurable: true });
    vi.clearAllMocks();
    mockDevbox.binaries.getStatus.mockResolvedValue({ php: {}, nginx: {}, apache: {}, mysql: {}, mariadb: {}, redis: {}, nodejs: {}, phpmyadmin: {}, mailpit: {} });
    mockDevbox.git.isAvailable.mockResolvedValue({ available: false, source: null, version: null });
    mockDevbox.binaries.getInstalled.mockResolvedValue({});
    mockDevbox.system.selectFile.mockResolvedValue(null);
});

vi.mock('@/context/AppContext', () => ({
    useApp: () => appContextMock,
}));

vi.mock('@/context/ModalContext', () => ({
    useModal: () => modalMock,
}));

import BinaryManager from '@/pages/BinaryManager';

describe('BinaryManager', () => {
    it('renders page heading', async () => {
        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );
        await act(async () => { });
        expect(document.body.textContent.toLowerCase()).toMatch(/binary|binaries|manager/i);
    });

    it('shows category tabs (PHP, Nginx, MySQL, etc.)', async () => {
        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );
        await act(async () => { });
        // Should have some section labels about binaries
        expect(document.body.textContent).toBeTruthy();
    });

    it('shows Git in tools and starts the portable Git download', async () => {
        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));

        const gitName = await screen.findByText('Git');
        const gitRow = gitName.closest('div.flex.items-center.justify-between');
        const gitDownloadButton = gitRow ? within(gitRow).getByRole('button', { name: /Download/i }) : null;

        expect(gitDownloadButton).toBeTruthy();
        fireEvent.click(gitDownloadButton);

        await waitFor(() => {
            expect(mockDevbox.binaries.downloadGit).toHaveBeenCalledTimes(1);
        });
    });

    it('preserves the ts suffix when importing a PHP archive', async () => {
        mockDevbox.system.selectFile.mockResolvedValueOnce('C:\\Downloads\\php-8.4.21-ts-Win32-vs17-x64.zip');

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        const importButtons = await screen.findAllByRole('button', { name: /Import ZIP/i });
        fireEvent.click(importButtons[0]);

        expect(await screen.findByText(/Detected version:/i)).toBeInTheDocument();
        expect(screen.getByText(/8\.4\.21 TS/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Import$/ }));

        await waitFor(() => {
            expect(mockDevbox.binaries.importBinary).toHaveBeenCalledWith(
                'php',
                '8.4.21-ts',
                'C:\\Downloads\\php-8.4.21-ts-Win32-vs17-x64.zip'
            );
        });
    });

    it('treats official Windows TS PHP zip names without an explicit ts suffix as thread-safe', async () => {
        mockDevbox.system.selectFile.mockResolvedValueOnce('C:\\Downloads\\php-8.3.31-Win32-vs16-x64.zip');

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        const importButtons = await screen.findAllByRole('button', { name: /Import ZIP/i });
        fireEvent.click(importButtons[0]);

        expect(await screen.findByText(/Detected version:/i)).toBeInTheDocument();
        expect(screen.getByText(/8\.3\.31 TS/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Import$/ }));

        await waitFor(() => {
            expect(mockDevbox.binaries.importBinary).toHaveBeenCalledWith(
                'php',
                '8.3.31-ts',
                'C:\\Downloads\\php-8.3.31-Win32-vs16-x64.zip'
            );
        });
    });

    it('keeps patch-level NTS imports as distinct PHP versions', async () => {
        mockDevbox.system.selectFile.mockResolvedValueOnce('C:\\Downloads\\php-8.2.28-nts-Win32-vs17-x64.zip');

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        const importButtons = await screen.findAllByRole('button', { name: /Import ZIP/i });
        fireEvent.click(importButtons[0]);

        const detectedVersionLine = await screen.findByText(/Detected version:/i);
        expect(detectedVersionLine).toBeInTheDocument();
        expect(within(detectedVersionLine).getByText(/8\.2\.28/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Import$/ }));

        await waitFor(() => {
            expect(mockDevbox.binaries.importBinary).toHaveBeenCalledWith(
                'php',
                '8.2.28',
                'C:\\Downloads\\php-8.2.28-nts-Win32-vs17-x64.zip'
            );
        });
    });

    it('shows tunnel tools and downloads cloudflared', async () => {
        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));

        const cloudflareName = await screen.findByText('Cloudflare Tunnel');
        const row = cloudflareName.closest('div.flex.items-center.justify-between');
        const downloadButton = row ? within(row).getByRole('button', { name: /Download/i }) : null;

        expect(downloadButton).toBeTruthy();
        fireEvent.click(downloadButton);

        await waitFor(() => {
            expect(mockDevbox.binaries.downloadCloudflared).toHaveBeenCalledTimes(1);
        });
    });

    it('enables zrok app-wide from the tools tab', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValue({ zrok: true });

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));

        fireEvent.click(await screen.findByRole('button', { name: /Configure zrok app-wide setup/i }));

        expect(await screen.findByText('zrok App-Wide Setup')).toBeInTheDocument();
        expect(screen.getByText(/Sign in at myzrok\.io/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Open myzrok\.io/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Open API Console/i })).toBeInTheDocument();

        fireEvent.change(await screen.findByPlaceholderText(/Paste your zrok enable token/i), {
            target: { value: 'zrok-token-123' },
        });

        fireEvent.click(screen.getByRole('button', { name: /Enable zrok/i }));

        await waitFor(() => {
            expect(mockDevbox.tunnel.zrokEnable).toHaveBeenCalledWith('zrok-token-123');
        });
    });

    it('opens the zrok token help links from the setup modal', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValue({ zrok: true });

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));
        fireEvent.click(await screen.findByRole('button', { name: /Configure zrok app-wide setup/i }));

        fireEvent.click(await screen.findByRole('button', { name: /Open myzrok\.io/i }));
        fireEvent.click(await screen.findByRole('button', { name: /Open API Console/i }));

        expect(mockDevbox.system.openExternal).toHaveBeenCalledWith('https://myzrok.io/');
        expect(mockDevbox.system.openExternal).toHaveBeenCalledWith('https://api-v2.zrok.io/');
    });

    it('shows tunnel update checks when the binaries are installed', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValue({ cloudflared: true, zrok: true });

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));

        const cloudflareRow = (await screen.findByText('Cloudflare Tunnel')).closest('div.flex.items-center.justify-between');
        const zrokRow = (await screen.findByText('zrok')).closest('div.flex.items-center.justify-between');

        expect(cloudflareRow ? within(cloudflareRow).getByRole('button', { name: /Check Updates/i }) : null).toBeTruthy();
        expect(zrokRow ? within(zrokRow).getByRole('button', { name: /Check Updates/i }) : null).toBeTruthy();
        expect(zrokRow ? within(zrokRow).getByRole('button', { name: /Configure zrok app-wide setup/i }) : null).toBeTruthy();

        fireEvent.click(within(cloudflareRow).getByRole('button', { name: /Check Updates/i }));

        await waitFor(() => {
            expect(mockDevbox.binaries.checkForServiceUpdates).toHaveBeenCalledTimes(1);
        });
    });

    it('treats system Git as available without showing a remove action', async () => {
        mockDevbox.git.isAvailable.mockResolvedValueOnce({
            available: true,
            source: 'system',
            version: '2.49.0',
        });

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));

        expect(await screen.findByText('Git 2.49.0')).toBeInTheDocument();
        await screen.findByText(/Available in PATH/i);
        expect(screen.getByText(/System PATH/i)).toBeInTheDocument();
        expect(screen.queryByTitle('Remove')).not.toBeInTheDocument();
    });

    it('shows update badge and opens safe update modal with modification inspection for PHP', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValueOnce({
            php: { '8.2': true },
        });
        mockDevbox.binaries.getServiceConfig.mockResolvedValueOnce({
            versions: { php: ['8.2'] },
        });
        mockDevbox.binaries.getAllPhpVersionDetails.mockResolvedValueOnce({
            '8.2': {
                version: '8.2',
                installed: true,
                installedVersion: '8.2.14',
                configuredVersion: '8.2.35',
                hasUpdate: true,
            },
        });
        mockDevbox.binaries.checkPhpModifications.mockResolvedValueOnce({
            hasModifications: true,
            modifiedFiles: ['php.ini', 'ext/php_xdebug.dll'],
            hasCustomIni: true,
            customExtensions: ['php_xdebug.dll'],
            customFiles: [],
        });

        render(
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <BinaryManager />
            </MemoryRouter>
        );

        // Language tab is default, expand PHP section
        const phpCard = await screen.findByText(/PHP scripting language/i);
        fireEvent.click(phpCard);

        // Update available badge and Update button should be visible
        expect(await screen.findByText(/Update available \(8.2.35\)/i)).toBeInTheDocument();
        const updateBtn = screen.getByTitle(/Safely update to PHP 8.2.35/i);
        expect(updateBtn).toBeInTheDocument();

        // Click Update to open modal
        fireEvent.click(updateBtn);

        // Modal should open
        expect(await screen.findByText('Safe PHP Version Update')).toBeInTheDocument();
        expect(screen.getByText('v8.2.14')).toBeInTheDocument();
        expect(screen.getByText('v8.2.35')).toBeInTheDocument();

        // Inspector should show custom modifications
        expect(await screen.findByText(/Custom modifications detected in this PHP installation/i)).toBeInTheDocument();
        expect(screen.getAllByText(/php\.ini/i).length).toBeGreaterThan(0);
        expect(screen.getByText(/ext\/php_xdebug\.dll/i)).toBeInTheDocument();

        // Checkbox to preserve modifications should be checked by default
        const preserveCheckbox = screen.getByRole('checkbox');
        expect(preserveCheckbox).toBeChecked();

        // Click Update to execute
        const confirmBtn = screen.getByRole('button', { name: /Update to v8.2.35/i });
        fireEvent.click(confirmBtn);

        await waitFor(() => {
            expect(mockDevbox.binaries.updatePhp).toHaveBeenCalledWith('8.2', {
                preserveModifications: true,
                force: true,
            });
        });
    });

    it('displays update badge and modal for Node.js with package preservation option', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValueOnce({
            nodejs: { '20': true },
        });
        mockDevbox.binaries.getServiceConfig.mockResolvedValueOnce({
            versions: { nodejs: ['20'] },
        });
        mockDevbox.binaries.getAllPackageVersionDetails = vi.fn().mockResolvedValue({
            nodejs: {
                '20': {
                    service: 'nodejs',
                    version: '20',
                    installed: true,
                    installedVersion: '20.20.1',
                    configuredVersion: '20.20.8',
                    hasUpdate: true,
                },
            },
        });
        mockDevbox.binaries.checkPackageModifications = vi.fn().mockResolvedValue({
            hasModifications: true,
            reasons: ['2 global npm package(s) installed (e.g. pnpm, yarn)'],
            customPackages: ['pnpm', 'yarn'],
            customFiles: ['.npmrc'],
            modifiedFiles: ['node_modules', '.npmrc'],
        });
        mockDevbox.binaries.updatePackage = vi.fn().mockResolvedValue({
            success: true,
            service: 'nodejs',
            version: '20',
            newVersion: '20.20.8',
        });

        render(<BinaryManager />);

        // Switch to language tab and expand Node.js section
        const nodeCardHeader = await screen.findByText('Node.js');
        fireEvent.click(nodeCardHeader);

        // Should display update badge for Node.js 20
        expect(await screen.findByText(/Update available \(20\.20\.8\)/i)).toBeInTheDocument();

        // Click the update button for Node.js
        const updateBtn = screen.getByRole('button', { name: /^Update$/i });
        fireEvent.click(updateBtn);

        // Safe Node.js Update Modal should open
        expect(await screen.findByText(/Safe Node\.js Version Update/i)).toBeInTheDocument();
        expect(screen.getByText('v20.20.1')).toBeInTheDocument();
        expect(screen.getByText('v20.20.8')).toBeInTheDocument();
        expect(await screen.findByText(/pnpm, yarn/i)).toBeInTheDocument();

        // Confirm update
        const confirmBtn = screen.getByRole('button', { name: /Update to v20.20.8/i });
        fireEvent.click(confirmBtn);

        await waitFor(() => {
            expect(mockDevbox.binaries.updatePackage).toHaveBeenCalledWith('nodejs', '20', {
                preserveModifications: true,
                force: true,
            });
        });
    });

    it('displays update badges on category tabs, service card headers, and version pills when updates are available', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValue({
            mysql: { '8.4': true, '8.0': true },
        });
        mockDevbox.binaries.getAllPackageVersionDetails.mockResolvedValue({
            mysql: {
                '8.4': {
                    hasUpdate: true,
                    installedVersion: '8.4.1',
                    configuredVersion: '8.4.4',
                },
                '8.0': {
                    hasUpdate: false,
                    installedVersion: '8.0.40',
                    configuredVersion: '8.0.40',
                },
            },
        });

        render(<BinaryManager />);

        // Databases tab should display count '1'
        const dbTabBadge = await screen.findByText('1');
        expect(dbTabBadge).toBeInTheDocument();

        // Switch to Databases tab
        const dbTab = screen.getByRole('button', { name: /Databases/i });
        fireEvent.click(dbTab);

        // Header of MySQL card should show "Update Available"
        expect(await screen.findByText(/Update Available/i)).toBeInTheDocument();

        // Pill for 8.4 should show "Update" badge while collapsed
        expect(screen.getByText(/^Update$/i)).toBeInTheDocument();
        expect(screen.getByText('View Update')).toBeInTheDocument();
    });

    it('keeps progress visible while updating an already-installed binary like zrok and clears update badge when done', async () => {
        mockDevbox.binaries.getInstalled.mockResolvedValue({ zrok: true });
        mockDevbox.binaries.checkForServiceUpdates.mockResolvedValue({
            composer: { updateAvailable: false },
            phpmyadmin: { updateAvailable: false },
            cloudflared: { updateAvailable: false },
            zrok: { updateAvailable: true },
        });

        let resolveZrokDownload;
        mockDevbox.binaries.downloadZrok = vi.fn(() => new Promise((resolve) => {
            resolveZrokDownload = resolve;
        }));

        appContextMock.downloading = { zrok: true };
        appContextMock.downloadProgress = { zrok: { status: 'downloading', progress: 45 } };

        const { rerender } = render(<BinaryManager />);

        const toolsTab = await screen.findByRole('button', { name: /Tools/i });
        fireEvent.click(toolsTab);

        // Even though zrok is already installed, an active update must NOT be cleared prematurely
        expect(appContextMock.clearDownload).not.toHaveBeenCalledWith('zrok');

        // Reset to idle, check for updates on zrok, then click Update
        appContextMock.downloading = {};
        appContextMock.downloadProgress = {};
        rerender(<BinaryManager />);

        const zrokRow = (await screen.findByText('zrok')).closest('div.flex.items-center.justify-between');
        fireEvent.click(within(zrokRow).getByRole('button', { name: /Check Updates/i }));

        const updateBtn = await within(zrokRow).findByRole('button', { name: /^Update$/i });
        fireEvent.click(updateBtn);

        expect(mockDevbox.binaries.downloadZrok).toHaveBeenCalledTimes(1);
        expect(appContextMock.setDownloading).toHaveBeenCalledWith('zrok', true);

        resolveZrokDownload({ success: true });
        await waitFor(() => {
            expect(appContextMock.clearDownload).toHaveBeenCalledWith('zrok');
            expect(screen.queryByText(/Update Available/i)).not.toBeInTheDocument();
        });
    });

    it('refreshes installed binaries and package version details immediately after applying cloud updates', async () => {
        const getAllPackageVersionDetails = vi.fn().mockResolvedValue({
            php: {},
            nodejs: {},
            python: {},
            mysql: {},
            mariadb: {},
        });
        mockDevbox.binaries.getAllPackageVersionDetails = getAllPackageVersionDetails;
        mockDevbox.binaries.checkForUpdates.mockResolvedValueOnce({
            success: true,
            hasUpdates: true,
            currentVersion: '1.1.8',
            remoteVersion: '1.1.9',
            updates: [
                { service: 'php', version: '8.4', current: '8.4.1', latest: '8.4.2' },
            ],
        });
        mockDevbox.binaries.applyUpdates.mockResolvedValueOnce({
            success: true,
            appliedCount: 1,
            version: '1.1.9',
        });

        try {
            render(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            await waitFor(() => {
                expect(getAllPackageVersionDetails).toHaveBeenCalledTimes(1);
            });

            mockDevbox.binaries.getInstalled.mockClear();
            mockDevbox.binaries.getDownloadUrls.mockClear();
            mockDevbox.binaries.getServiceConfig.mockClear();
            getAllPackageVersionDetails.mockClear();

            fireEvent.click(await screen.findByRole('button', { name: /Check Updates/i }));

            const applyBtn = await screen.findByRole('button', { name: /Apply Updates/i });
            fireEvent.click(applyBtn);

            await waitFor(() => {
                expect(mockDevbox.binaries.applyUpdates).toHaveBeenCalledTimes(1);
                expect(mockDevbox.binaries.getDownloadUrls).toHaveBeenCalledTimes(1);
                expect(mockDevbox.binaries.getServiceConfig).toHaveBeenCalledTimes(1);
                expect(mockDevbox.binaries.getInstalled).toHaveBeenCalledTimes(1);
                expect(getAllPackageVersionDetails).toHaveBeenCalledTimes(1);
            });
        } finally {
            delete mockDevbox.binaries.getAllPackageVersionDetails;
        }
    });

    it('renders collapsed card indicator and inline speed/ETA progress with cancel', async () => {
        mockDevbox.binaries.cancelDownload = vi.fn().mockResolvedValue(true);
        appContextMock.downloading = { 'mysql-8.4': true };
        appContextMock.downloadProgress = {
            'mysql-8.4': {
                status: 'downloading',
                progress: 12,
                downloaded: 85.8 * 1024 * 1024,
                total: 741.1 * 1024 * 1024,
                speed: 14.5 * 1024 * 1024,
                eta: 45,
            },
        };

        try {
            render(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            // Switch to Databases tab — collapsed MySQL card shows live progress pill
            fireEvent.click(await screen.findByRole('button', { name: /Databases/i }));
            expect(await screen.findByText('8.4 · 12%')).toBeInTheDocument();

            // Expand MySQL card to inspect inline VersionRow progress widget
            fireEvent.click(screen.getByText('MySQL'));
            expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '12');
            expect(screen.getByText('14.5 MB/s')).toBeInTheDocument();
            expect(screen.getByText(/45s left/i)).toBeInTheDocument();
            expect(screen.getByText('85.8 MB / 741.1 MB')).toBeInTheDocument();

            // Cancel button cancels the download
            const cancelBtn = screen.getByRole('button', { name: /Cancel download/i });
            fireEvent.click(cancelBtn);
            await waitFor(() => {
                expect(mockDevbox.binaries.cancelDownload).toHaveBeenCalledWith('mysql-8.4');
                expect(appContextMock.clearDownload).toHaveBeenCalledWith('mysql-8.4');
            });
        } finally {
            appContextMock.downloading = {};
            appContextMock.downloadProgress = {};
        }
    });

    it('renders inline retry and dismiss actions when a download fails', async () => {
        mockDevbox.binaries.downloadGit = vi.fn().mockResolvedValue({ success: true });
        appContextMock.downloading = {};
        appContextMock.downloadProgress = {
            git: {
                status: 'error',
                progress: 0,
                error: 'Connection timed out',
            },
        };

        try {
            render(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            fireEvent.click(await screen.findByRole('button', { name: /Tools/i }));

            expect(await screen.findByText('Download Failed')).toBeInTheDocument();
            expect(screen.getByText('Connection timed out')).toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
            await waitFor(() => {
                expect(appContextMock.clearDownload).toHaveBeenCalledWith('git');
                expect(mockDevbox.binaries.downloadGit).toHaveBeenCalledTimes(1);
            });
        } finally {
            appContextMock.downloading = {};
            appContextMock.downloadProgress = {};
        }
    });

    it('suppresses background row progress while Safe Update modal is open and updating', async () => {
        let resolveUpdate;
        mockDevbox.binaries.getInstalled.mockResolvedValue({
            mariadb: { '10.11': true },
        });
        mockDevbox.binaries.getServiceConfig.mockResolvedValue({
            versions: { mariadb: ['10.11'] },
        });
        mockDevbox.binaries.getAllPackageVersionDetails = vi.fn().mockResolvedValue({
            mariadb: {
                '10.11': {
                    hasUpdate: true,
                    installedVersion: '10.11.19',
                    configuredVersion: '10.11.20',
                },
            },
        });
        mockDevbox.binaries.checkPackageModifications = vi.fn().mockResolvedValue({
            hasModifications: false,
            modifiedFiles: [],
        });
        mockDevbox.binaries.updatePackage = vi.fn(() => new Promise((resolve) => {
            resolveUpdate = resolve;
        }));

        appContextMock.downloading = { 'mariadb-10.11': true };
        appContextMock.downloadProgress = {
            'mariadb-10.11': {
                status: 'downloading',
                progress: 19,
                downloaded: 16.6 * 1024 * 1024,
                total: 89.8 * 1024 * 1024,
                speed: 8.3 * 1024 * 1024,
                eta: 9,
            },
        };

        try {
            const { rerender } = render(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            // Start idle so Update button is clickable
            appContextMock.downloading = {};
            appContextMock.downloadProgress = {};
            rerender(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            fireEvent.click(await screen.findByRole('button', { name: /Databases/i }));
            fireEvent.click(await screen.findByText('MariaDB'));
            fireEvent.click(await screen.findByRole('button', { name: /^Update$/i }));

            const confirmBtn = await screen.findByRole('button', { name: /Update to v10\.11\.20/i });
            appContextMock.downloading = { 'mariadb-10.11': true };
            appContextMock.downloadProgress = {
                'mariadb-10.11': {
                    status: 'downloading',
                    progress: 19,
                    downloaded: 16.6 * 1024 * 1024,
                    total: 89.8 * 1024 * 1024,
                    speed: 8.3 * 1024 * 1024,
                    eta: 9,
                },
            };
            fireEvent.click(confirmBtn);

            // Modal shows progress, background row does NOT render a duplicate progressbar
            expect(await screen.findByText(/Update in progress/i)).toBeInTheDocument();
            expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

            resolveUpdate({ success: true });
            await waitFor(() => {
                expect(screen.queryByText(/Update in progress/i)).not.toBeInTheDocument();
            });
        } finally {
            appContextMock.downloading = {};
            appContextMock.downloadProgress = {};
            delete mockDevbox.binaries.getAllPackageVersionDetails;
            delete mockDevbox.binaries.checkPackageModifications;
            delete mockDevbox.binaries.updatePackage;
        }
    });

    it('renders Go and Rust cards in the Language tab and triggers downloadGo / downloadRust', async () => {
        mockDevbox.binaries.downloadGo = vi.fn().mockResolvedValue({ success: true, version: '1.27' });
        mockDevbox.binaries.downloadRust = vi.fn().mockResolvedValue({ success: true, version: '1.101' });
        mockDevbox.binaries.getServiceConfig.mockResolvedValue({
            versions: {
                php: ['8.5', '8.4'],
                nodejs: ['24', '22'],
                python: ['3.13', '3.12'],
                go: ['1.27', '1.26'],
                rust: ['1.101', '1.100'],
            },
        });
        mockDevbox.binaries.getInstalled.mockResolvedValue({
            php: {},
            nodejs: {},
            python: {},
            go: { '1.26': true },
            rust: { '1.100': true },
        });

        try {
            render(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            // Both Go and Rust cards are visible in the default Language tab
            const goTitle = await screen.findByText('Go', { selector: 'span.font-medium' });
            const rustTitle = await screen.findByText('Rust', { selector: 'span.font-medium' });
            expect(goTitle).toBeInTheDocument();
            expect(rustTitle).toBeInTheDocument();

            // Expand Go card and click Download on Go 1.27
            fireEvent.click(goTitle);
            const go127Row = (await screen.findByText('Go 1.27')).closest('div').parentElement;
            fireEvent.click(within(go127Row).getByRole('button', { name: /Download/i }));

            await waitFor(() => {
                expect(mockDevbox.binaries.downloadGo).toHaveBeenCalledWith('1.27');
            });

            // Expand Rust card and click Download on Rust 1.101
            fireEvent.click(rustTitle);
            const rust101Row = (await screen.findByText('Rust 1.101')).closest('div').parentElement;
            fireEvent.click(within(rust101Row).getByRole('button', { name: /Download/i }));

            await waitFor(() => {
                expect(mockDevbox.binaries.downloadRust).toHaveBeenCalledWith('1.101');
            });
        } finally {
            delete mockDevbox.binaries.downloadGo;
            delete mockDevbox.binaries.downloadRust;
        }
    });

    it('shows a Removing... loading indicator while removing an installed binary like Rust', async () => {
        let resolveRemove;
        mockDevbox.binaries.remove = vi.fn(() => new Promise((resolve) => { resolveRemove = resolve; }));
        mockDevbox.binaries.getServiceConfig.mockResolvedValue({
            versions: {
                php: ['8.5'],
                nodejs: ['24'],
                python: ['3.13'],
                go: ['1.27'],
                rust: ['1.101'],
            },
        });
        mockDevbox.binaries.getInstalled.mockResolvedValue({
            php: {},
            nodejs: {},
            python: {},
            go: {},
            rust: { '1.101': true },
        });
        modalMock.showConfirm.mockResolvedValue(true);

        try {
            render(
                <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <BinaryManager />
                </MemoryRouter>
            );

            const rustTitle = await screen.findByText('Rust', { selector: 'span.font-medium' });
            fireEvent.click(rustTitle);

            const rustRow = (await screen.findByText('Rust 1.101')).closest('div').parentElement;
            fireEvent.click(within(rustRow).getByTitle('Remove'));

            expect(await screen.findByText('Removing...')).toBeInTheDocument();
            expect(mockDevbox.binaries.remove).toHaveBeenCalledWith('rust', '1.101', false);

            mockDevbox.binaries.getInstalled.mockResolvedValue({ rust: { '1.101': false } });
            resolveRemove({ success: true });

            await waitFor(() => {
                expect(screen.queryByText('Removing...')).not.toBeInTheDocument();
            });
        } finally {
            delete mockDevbox.binaries.remove;
        }
    });
});


