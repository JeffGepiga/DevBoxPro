import React, { useState, useEffect, useCallback } from 'react';
import {
  Download,
  Check,
  X,
  RefreshCw,
  Trash2,
  HardDrive,
  Server,
  Database,
  Mail,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Globe,
  Zap,
  FolderOpen,
  FileText,
  Settings,
  Upload,
  ChevronDown,
  ChevronUp,
  CloudCog,
  GitBranch,
  AlertTriangle,
} from 'lucide-react';
import clsx from 'clsx';
import PhpIniEditor from '../components/PhpIniEditor';
import PageLoader from '../components/PageLoader';
import BinaryDownloadProgress, {
  formatBytes,
  formatSpeed,
  formatEta,
  isDownloadActive,
} from '../components/BinaryDownloadProgress';
import { formatPhpRuntimeLabel, formatPhpRuntimeVersion, parsePhpRuntimeVersion } from '../utils/phpRuntime';
import { useApp } from '../context/AppContext';
import { useModal } from '../context/ModalContext';

const VERSIONED_BINARY_SERVICES = ['php', 'mysql', 'mariadb', 'redis', 'nginx', 'apache', 'nodejs', 'postgresql', 'python', 'go', 'rust', 'mongodb', 'memcached'];
const SERVICE_UPDATE_KEYS = ['composer', 'phpmyadmin', 'cloudflared', 'zrok'];
const SERVICE_LABELS = {
  php: 'PHP',
  mysql: 'MySQL',
  mariadb: 'MariaDB',
  postgresql: 'PostgreSQL',
  python: 'Python',
  go: 'Go',
  rust: 'Rust',
  nginx: 'Nginx',
  apache: 'Apache',
  redis: 'Redis',
  mongodb: 'MongoDB',
  sqlite: 'SQLite',
  phpmyadmin: 'phpMyAdmin',
  nodejs: 'Node.js',
  minio: 'MinIO',
  memcached: 'Memcached',
  cloudflared: 'Cloudflare Tunnel',
  zrok: 'zrok',
  composer: 'Composer',
  git: 'Git',
};

const formatServiceVersionLabel = (service, version) => {
  if (service === 'php') {
    return formatPhpRuntimeVersion(version);
  }

  return version;
};

const comparePhpVersionKeys = (leftVersion, rightVersion) => {
  const left = parsePhpRuntimeVersion(leftVersion);
  const right = parsePhpRuntimeVersion(rightVersion);
  const leftParts = left.baseVersion.split('.').map((part) => parseInt(part, 10) || 0);
  const rightParts = right.baseVersion.split('.').map((part) => parseInt(part, 10) || 0);
  const maxLen = Math.max(leftParts.length, rightParts.length);

  for (let index = 0; index < maxLen; index += 1) {
    const leftPart = leftParts[index] || 0;
    const rightPart = rightParts[index] || 0;
    if (leftPart !== rightPart) {
      return leftPart - rightPart;
    }
  }

  const flavorRank = {
    null: 2,
    nts: 2,
    ts: 1,
  };

  return (flavorRank[left.flavor] || 0) - (flavorRank[right.flavor] || 0);
};

// ── Module-level sub-components (must NOT be defined inside BinaryManager) ──

const VersionRow = ({
  id,
  name,
  version,
  isInstalled,
  isDownloading,
  isRemoving,
  progressEntry,
  size,
  isLatest,
  isCustom,
  requiresManual,
  onDownload,
  onRemove,
  onManualOpen,
  onImport,
  isPhp,
  getProgressDisplay,
  setPhpIniEditor,
  phpDetail,
  onUpdatePhp,
  versionDetail,
  onUpdatePackage,
}) => {
  const detail = versionDetail || phpDetail;
  const hasUpdate = Boolean(detail?.hasUpdate);
  const targetVersion = detail?.configuredVersion;
  const isActivelyDownloading = isDownloading && isDownloadActive(progressEntry);
  const handleUpdateClick = () => {
    if (onUpdatePackage) {
      onUpdatePackage();
    } else if (onUpdatePhp) {
      onUpdatePhp();
    }
  };

  return (
    <div className={clsx(
      'flex items-center justify-between px-4 py-2.5 border-b last:border-b-0 border-gray-100 dark:border-gray-700/50 transition-colors',
      isActivelyDownloading
        ? 'bg-primary-50/40 dark:bg-primary-950/20'
        : 'hover:bg-gray-50 dark:hover:bg-gray-800/40'
    )}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={clsx(
          'shrink-0 px-2 py-0.5 rounded font-mono text-xs font-semibold',
          isInstalled
            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
            : isActivelyDownloading
              ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
        )}>
          {isPhp ? formatPhpRuntimeVersion(version) : version}
        </span>
        <span className="text-sm text-gray-700 dark:text-gray-300 truncate">{isPhp ? formatPhpRuntimeLabel(version) : `${name} ${version}`}</span>
        {isCustom && <span className="shrink-0 text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 px-1.5 py-0.5 rounded">Custom</span>}
        {!isCustom && isLatest && <span className="shrink-0 text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded">Latest</span>}
        {isInstalled && hasUpdate && (
          <span className="shrink-0 px-2 py-0.5 rounded text-xs font-medium bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60 flex items-center gap-1">
            <RefreshCw className="w-2.5 h-2.5 animate-spin-slow" />
            Update available ({targetVersion})
          </span>
        )}
        {size && !isActivelyDownloading && <span className="shrink-0 text-xs text-gray-400">{size}</span>}
      </div>
      <div className="flex items-center gap-1.5 ml-3 shrink-0">
        {isRemoving ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 dark:bg-red-900/25 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Removing...
          </span>
        ) : isDownloading ? (
          getProgressDisplay(id, requiresManual ? null : onDownload)
        ) : isInstalled ? (
          <>
            <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium">
              <Check className="w-3 h-3" /> Installed
            </span>
            {hasUpdate && (
              <button
                onClick={handleUpdateClick}
                className="btn-primary text-xs px-2.5 py-1 flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white font-medium shadow-sm transition-all"
                title={`Safely update to ${name} ${targetVersion}`}
              >
                <RefreshCw className="w-3 h-3" /> Update
              </button>
            )}
            {isPhp && (
              <button onClick={() => setPhpIniEditor({ open: true, version })} className="btn-icon text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20" title="Edit php.ini">
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
            <button onClick={onRemove} className="btn-icon text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" title="Remove">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        ) : requiresManual ? (
          <>
            <button onClick={onManualOpen} className="btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1" title="Open download page">
              <ExternalLink className="w-3 h-3" /> Get
            </button>
            <button onClick={onImport} className="btn-primary text-xs px-2.5 py-1.5 flex items-center gap-1" title="Import ZIP">
              <Upload className="w-3 h-3" /> Import
            </button>
          </>
        ) : (
          <div className="flex items-center gap-1">
            <button onClick={onDownload} className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 shadow-2xs">
              <Download className="w-3.5 h-3.5" /> Download
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const ServiceCard = ({ service, onDownload, onRemove, onImport, onManualOpen, isPhp, isNodejs, installed, downloading, removing, progress, modalUpdatingId, expandedSections, toggleSection, downloadSources, resolveDownloadSourceUrl, getProgressDisplay, setPhpIniEditor, handleImportApache, getInstalledVersionsCount, phpDetails, onUpdatePhp, packageVersionDetails, onUpdatePackage }) => {
  const installedCount = getInstalledVersionsCount(service.id);
  const hasInstalled = installedCount > 0;
  const isExpanded = expandedSections[service.id];
  const sourceUrl = resolveDownloadSourceUrl(service.id, service.defaultVersion || service.versions?.[0] || null);
  const hasSource = !!sourceUrl;
  const hasImport = !service.noImport && (service.id === 'apache' ? !!handleImportApache : !!onImport);

  const updateVersions = (service.versions || []).filter(v => {
    if (!installed[service.id]?.[v]) return false;
    const detail = packageVersionDetails?.[service.id]?.[v] || (isPhp && phpDetails ? phpDetails[v] : null);
    return Boolean(detail?.hasUpdate);
  });
  const hasUpdate = updateVersions.length > 0;

  const activeVersionDownloads = (service.versions || [])
    .map((v) => {
      const id = `${service.id}-${v}`;
      if (id === modalUpdatingId) return null;
      const entry = progress?.[id];
      if (!downloading[id] && !isDownloadActive(entry)) return null;
      if (!isDownloadActive(entry)) return null;
      return { version: v, progress: entry };
    })
    .filter(Boolean);
  const hasActiveDownloads = activeVersionDownloads.length > 0;
  const averageDownloadPct = hasActiveDownloads
    ? Math.round(
      activeVersionDownloads.reduce((sum, item) => sum + (item.progress?.progress || 0), 0)
        / activeVersionDownloads.length
    )
    : 0;

  const handleHeaderImport = () => {
    if (service.id === 'apache') {
      handleImportApache?.(service.defaultVersion || service.versions?.[0] || '2.4');
      return;
    }

    onImport?.(service.id);
  };

  return (
    <div className={clsx(
      'border rounded-xl overflow-hidden bg-white dark:bg-gray-800/50 transition-colors',
      hasActiveDownloads
        ? 'border-primary-300/80 dark:border-primary-700/70'
        : 'border-gray-200 dark:border-gray-700'
    )}>
      {/* Card header — click to expand */}
      <div
        className="relative flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60 select-none"
        onClick={() => toggleSection(service.id)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={clsx(
            'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold relative',
            hasActiveDownloads
              ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 ring-2 ring-primary-400/40'
              : hasUpdate
                ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 ring-2 ring-amber-400/50'
                : hasInstalled
                  ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
          )}>
            {service.emoji ? service.emoji : <service.icon className="w-4 h-4" />}
            {hasUpdate && !hasActiveDownloads && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-gray-800 animate-ping" />
            )}
            {hasUpdate && !hasActiveDownloads && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-gray-800" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm text-gray-900 dark:text-white">{service.name}</span>
              {hasInstalled && (
                <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-1.5 py-0.5 rounded-full font-medium">
                  {installedCount} installed
                </span>
              )}
              {hasActiveDownloads && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 px-2 py-0.5 rounded-full border border-primary-200/80 dark:border-primary-800/60 font-mono tabular-nums">
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  {activeVersionDownloads.length === 1
                    ? `${formatServiceVersionLabel(service.id, activeVersionDownloads[0].version)} · ${Math.round(activeVersionDownloads[0].progress?.progress || 0)}%`
                    : `${activeVersionDownloads.length} downloading · ${averageDownloadPct}%`}
                </span>
              )}
              {hasUpdate && (
                <span className="text-xs font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-700/70 flex items-center gap-1 shadow-xs animate-pulse">
                  <RefreshCw className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-spin-slow" />
                  {updateVersions.length > 1 ? `${updateVersions.length} Updates Available` : 'Update Available'}
                </span>
              )}
              {/* Show version pills inline when collapsed */}
              {!isExpanded && service.versions && (
                <div className="flex gap-1 flex-wrap">
                  {service.versions.slice(0, 6).map(v => {
                    const inst = installed[service.id]?.[v];
                    if (!inst) return null;
                    const detail = packageVersionDetails?.[service.id]?.[v] || (isPhp && phpDetails ? phpDetails[v] : null);
                    const vHasUpdate = Boolean(detail?.hasUpdate);
                    const label = formatServiceVersionLabel(service.id, v);

                    return vHasUpdate ? (
                      <span
                        key={v}
                        className="text-xs bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-600 font-semibold flex items-center gap-1 shadow-xs"
                        title={`${service.name} ${label} has an update available to v${detail.configuredVersion}`}
                      >
                        {label}
                        <span className="text-[9px] bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100 px-1 rounded font-bold uppercase tracking-wider">
                          Update
                        </span>
                      </span>
                    ) : (
                      <span
                        key={v}
                        className="text-xs bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 px-1.5 py-0.5 rounded border border-green-200 dark:border-green-800"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{service.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 ml-2 shrink-0" onClick={e => e.stopPropagation()}>
          {hasSource && (
            <button onClick={() => window.devbox?.system.openExternal(sourceUrl)} className="btn-icon text-gray-400 hover:text-gray-600" title={downloadSources[service.id]?.note}>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
          {hasImport && (
            <button onClick={handleHeaderImport} className="btn-secondary text-xs px-2 py-1 flex items-center gap-1" title={`Import ${service.name} from a local ZIP file`}>
              <Upload className="w-3 h-3" /> Import ZIP
            </button>
          )}
          {hasUpdate && !isExpanded && (
            <span className="text-xs text-amber-700 dark:text-amber-300 font-medium hidden sm:inline-flex items-center gap-1 mr-1">
              View Update
            </span>
          )}
          {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400 ml-1" /> : <ChevronDown className="w-4 h-4 text-gray-400 ml-1" />}
        </div>
        {!isExpanded && hasActiveDownloads && (
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gray-100 dark:bg-gray-700/80 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary-500 to-primary-600 transition-all duration-300"
              style={{ width: `${Math.max(4, averageDownloadPct)}%` }}
            />
          </div>
        )}
      </div>

      {/* Version rows */}
      {isExpanded && (
        <div className="border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/30">
          {(service.versions || []).map((version) => {
            const id = `${service.id}-${version}`;
            const isInstalled = installed[service.id]?.[version];
            const progressEntry = id === modalUpdatingId ? null : progress?.[id];
            const isDownloading = id !== modalUpdatingId && (downloading[id] || ['completed', 'error'].includes(progressEntry?.status));
            const isCustom = service.predefinedVersions && !service.predefinedVersions.includes(version);
            const versionDetail = packageVersionDetails?.[service.id]?.[version] || (isPhp && phpDetails ? phpDetails[version] : null);

            return (
              <VersionRow
                key={version}
                id={id}
                name={service.name}
                version={version}
                isInstalled={isInstalled}
                isDownloading={isDownloading}
                isRemoving={Boolean(removing?.[id])}
                progressEntry={progressEntry}
                size={service.sizes?.[version]}
                isLatest={!isCustom && version === service.defaultVersion}
                isCustom={isCustom}
                requiresManual={service.requiresManualDownload}
                onDownload={() => onDownload(service.id, version)}
                onRemove={() => onRemove(service.id, version)}
                onManualOpen={() => onManualOpen?.(service.id, version)}
                onImport={() => handleImportApache(version)}
                isPhp={isPhp}
                getProgressDisplay={getProgressDisplay}
                setPhpIniEditor={setPhpIniEditor}
                phpDetail={isPhp && phpDetails ? phpDetails[version] : null}
                onUpdatePhp={() => onUpdatePhp?.(version)}
                versionDetail={versionDetail}
                onUpdatePackage={() => (onUpdatePackage ? onUpdatePackage(service.id, version) : onUpdatePhp?.(version))}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

const SimpleRow = ({ id, name, description, icon: Icon, emoji, isInstalled: inst, installedLabel = 'Installed', canRemove = true, size, onDownload, onRemove, onImport, sourceKey, importLabel, downloading, removing, progress, downloadSources, getProgressDisplay, hasUpdate, onCheckUpdate, checkingUpdate, extraActions = null }) => {
  const progressEntry = progress?.[id];
  const isDownloading = downloading[id] || ['completed', 'error'].includes(progressEntry?.status);
  const isRemoving = Boolean(removing?.[id]);
  const isActivelyDownloading = isDownloading && isDownloadActive(progressEntry);
  const hasSource = !!downloadSources[sourceKey]?.url;

  return (
    <div className={clsx(
      'flex items-center justify-between px-4 py-3 border rounded-xl transition-colors',
      isActivelyDownloading
        ? 'border-primary-300/80 dark:border-primary-700/70 bg-primary-50/30 dark:bg-primary-950/15'
        : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50'
    )}>
      <div className="flex items-center gap-3 min-w-0">
        <div className={clsx(
          'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold relative',
          isActivelyDownloading
            ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 ring-2 ring-primary-400/40'
            : inst && hasUpdate
              ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 ring-2 ring-amber-400/50'
              : inst
                ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
        )}>
          {emoji ? emoji : <Icon className="w-4 h-4" />}
          {inst && hasUpdate && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-gray-800 animate-ping" />
          )}
          {inst && hasUpdate && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-gray-800" />
          )}
        </div>
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-gray-900 dark:text-white">{name}</p>
          {inst && hasUpdate && (
            <span className="shrink-0 text-xs font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-700/70 flex items-center gap-1 shadow-xs animate-pulse">
              <RefreshCw className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-spin-slow" />
              Update Available
            </span>
          )}
          <div className="w-full basis-full mt-[-2px]"></div>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{description}{size ? ` · ${size}` : ''}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 ml-3 shrink-0">
        {isRemoving ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 dark:bg-red-900/25 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Removing...
          </span>
        ) : isDownloading ? getProgressDisplay(id, onDownload) : inst ? (
          <>
            <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium"><Check className="w-3 h-3" /> {installedLabel}</span>

            {extraActions}
            
            {onCheckUpdate && !hasUpdate && (
              <button 
                onClick={onCheckUpdate} 
                disabled={checkingUpdate}
                className="btn-secondary text-xs px-2 py-1 flex items-center gap-1 disabled:opacity-50" 
                title={`Check for ${name} updates`}
              >
                {checkingUpdate ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} 
                Check Updates
              </button>
            )}

            {hasUpdate && onDownload && (
              <button onClick={onDownload} className="btn-primary text-xs px-2.5 py-1 flex items-center gap-1">
                <Download className="w-3 h-3" /> Update
              </button>
            )}

            {canRemove && onRemove && <button onClick={onRemove} className="btn-icon text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>}
          </>
        ) : (
          <>
            {hasSource && <button onClick={() => window.devbox?.system.openExternal(downloadSources[sourceKey]?.url)} className="btn-icon text-gray-400 hover:text-gray-600" title={downloadSources[sourceKey]?.note}><ExternalLink className="w-3.5 h-3.5" /></button>}
            {onImport && <button onClick={onImport} className="btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1" title={`Import ${name}`}><Upload className="w-3 h-3" />{importLabel || 'Import'}</button>}
            {onDownload && <button onClick={onDownload} className="btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 shadow-2xs"><Download className="w-3.5 h-3.5" /> Download</button>}
          </>
        )}
      </div>
    </div>
  );
};

function BinaryManager() {
  // Use global state for download progress (persists across navigation)
  const {
    downloadProgress: progress,
    downloading,
    setDownloading: setDownloadingGlobal,
    setDownloadProgress: setProgressGlobal,
    clearDownload,
  } = useApp();
  const { showAlert, showConfirm } = useModal();

  const [installed, setInstalled] = useState({
    php: {},
    mysql: {},
    mariadb: {},
    redis: {},
    mailpit: false,
    phpmyadmin: false,
    nginx: {},
    apache: {},
    nodejs: {},
    composer: false,
    git: false,
    postgresql: {},
    python: {},
    go: {},
    rust: {},
    mongodb: {},
    sqlite: false,
    minio: false,
    memcached: {},
    cloudflared: false,
    zrok: false,
  });
  const [downloadUrls, setDownloadUrls] = useState({});
  const [gitStatus, setGitStatus] = useState({ available: false, source: null, version: null });
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState({});
  const [phpIniEditor, setPhpIniEditor] = useState({ open: false, version: null });
  const [expandedSections, setExpandedSections] = useState({
    php: false,
    mysql: false,
    mariadb: false,
    redis: false,
    nginx: false,
    apache: false,
    nodejs: false,
    postgresql: false,
    python: false,
    go: false,
    rust: false,
    mongodb: false,
    memcached: false,
  });

  // Service versions from backend config (with defaults)
  const [serviceVersions, setServiceVersions] = useState({
    php: ['8.6', '8.5', '8.4', '8.3', '8.2', '8.1', '8.0', '7.4'],
    mysql: ['8.4', '8.0'],
    mariadb: ['11.4', '10.11', '10.6'],
    redis: ['7.4', '7.2'],
    nginx: ['1.28', '1.26'],
    apache: ['2.4'],
    nodejs: ['24', '22', '20', '18'],
    postgresql: ['17', '16', '15', '14'],
    python: ['3.13', '3.12', '3.11', '3.10'],
    go: ['1.27', '1.26', '1.25', '1.24'],
    rust: ['1.101', '1.100', '1.99'],
    mongodb: ['8.0', '7.0', '6.0'],
    memcached: ['1.6', '1.5'],
  });

  // Helper to merge predefined versions with any custom installed versions
  const getMergedVersions = useCallback((service) => {
    const predefined = serviceVersions[service] || [];
    const installedVersions = installed[service];

    if (!installedVersions || typeof installedVersions !== 'object') {
      return predefined;
    }

    // Get all installed version keys
    const installedKeys = Object.keys(installedVersions).filter(v => installedVersions[v]);

    // Merge: predefined first, then any custom versions not in predefined
    const customVersions = installedKeys.filter(v => !predefined.includes(v));

    // Sort custom versions in descending order
    customVersions.sort((a, b) => {
      if (service === 'php') {
        return comparePhpVersionKeys(b, a);
      }

      return b.localeCompare(a, undefined, { numeric: true });
    });

    // Insert custom versions at the beginning (they're likely newer)
    return [...customVersions, ...predefined];
  }, [serviceVersions, installed]);

  // Check for updates state
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateResult, setUpdateResult] = useState(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showZrokSetupModal, setShowZrokSetupModal] = useState(false);
  const [serviceUpdates, setServiceUpdates] = useState({ composer: false, phpmyadmin: false, cloudflared: false, zrok: false });
  const [checkingServiceUpdate, setCheckingServiceUpdate] = useState({ composer: false, phpmyadmin: false, cloudflared: false, zrok: false });
  const [zrokToken, setZrokToken] = useState('');
  const [zrokStatus, setZrokStatus] = useState({ enabled: false, configuredAt: null });
  const [enablingZrok, setEnablingZrok] = useState(false);

  // Binary package version details and safe update state
  const [phpDetails, setPhpDetails] = useState({});
  const [packageVersionDetails, setPackageVersionDetails] = useState({
    php: {},
    nodejs: {},
    python: {},
    go: {},
    rust: {},
    mysql: {},
    mariadb: {},
  });
  const [updatePackageModal, setUpdatePackageModal] = useState({
    open: false,
    service: 'php',
    serviceName: 'PHP',
    version: null,
    installedVersion: '',
    configuredVersion: '',
    checkingModifications: false,
    modifications: null,
    preserveModifications: true,
    conflicts: [],
    updating: false,
    error: null,
  });
  const updatePhpModal = updatePackageModal;
  const setUpdatePhpModal = setUpdatePackageModal;

  // Import modal state
  const [importModal, setImportModal] = useState({
    open: false,
    service: null,
    filePath: null,
    fileName: null,
    detectedVersion: null,
    customVersion: '',
    availableVersions: [],
    alreadyInstalled: false,
  });

  const loadVersionDetails = useCallback(async () => {
    try {
      const details = await window.devbox?.binaries?.getAllPackageVersionDetails?.();
      if (details) {
        setPackageVersionDetails(details);
        if (details.php) {
          setPhpDetails(details.php);
        }
      } else {
        const phpDet = await window.devbox?.binaries?.getAllPhpVersionDetails?.();
        if (phpDet) {
          setPhpDetails(phpDet);
          setPackageVersionDetails(prev => ({ ...prev, php: phpDet }));
        }
      }
    } catch (error) {
      // Error loading version details
    }
  }, []);
  const loadPhpDetails = loadVersionDetails;

  const loadInstalled = useCallback(async () => {
    try {
      const result = await window.devbox?.binaries.getInstalled();
      if (result) {
        setInstalled(result);
      }
      loadVersionDetails();
    } catch (error) {
      // Error loading installed binaries
    }
  }, [loadVersionDetails]);

  const loadDownloadUrls = useCallback(async () => {
    try {
      const urls = await window.devbox?.binaries.getDownloadUrls();
      if (urls) {
        setDownloadUrls(urls);
      }
    } catch (error) {
      // Error loading download URLs
    }
  }, []);

  const loadServiceConfig = useCallback(async () => {
    try {
      const config = await window.devbox?.binaries.getServiceConfig();
      if (config?.versions) {
        setServiceVersions(config.versions);
      }
    } catch (error) {
      // Error loading service config
    }
  }, []);

  const loadGitStatus = useCallback(async () => {
    try {
      const result = await window.devbox?.git?.isAvailable();
      setGitStatus({
        available: result?.available === true,
        source: result?.source || null,
        version: result?.version || null,
      });
    } catch (error) {
      setGitStatus({ available: false, source: null, version: null });
    }
  }, []);

  const loadZrokStatus = useCallback(async () => {
    try {
      const result = await window.devbox?.tunnel?.zrokStatus?.();
      setZrokStatus({
        enabled: result?.enabled === true,
        configuredAt: result?.configuredAt || null,
      });
    } catch (error) {
      setZrokStatus({ enabled: false, configuredAt: null });
    }
  }, []);

  // Force refresh installed binaries (always re-check from disk)
  const forceRefreshInstalled = useCallback(async () => {
    try {
      // This calls getInstalledBinaries which checks if files exist on disk
      const result = await window.devbox?.binaries.getInstalled();
      if (result) {
        setInstalled(result);
      }
      await loadPhpDetails();
      return result;
    } catch (error) {
      // Error refreshing installed binaries
      return null;
    }
  }, [loadPhpDetails]);

  const parseBinaryDownloadId = useCallback((id) => {
    for (const serviceName of VERSIONED_BINARY_SERVICES) {
      if (id.startsWith(`${serviceName}-`)) {
        return {
          serviceName,
          version: id.slice(serviceName.length + 1),
        };
      }
    }

    return { serviceName: id, version: null };
  }, []);

  const isBinaryInstalled = useCallback((installedState, id) => {
    const { serviceName, version } = parseBinaryDownloadId(id);

    if (!serviceName) {
      return false;
    }

    if (version) {
      return installedState?.[serviceName]?.[version] === true;
    }

    return installedState?.[serviceName] === true;
  }, [parseBinaryDownloadId]);

  const refreshInstalledUntilDetected = useCallback(async (id) => {
    const { serviceName } = parseBinaryDownloadId(id);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await forceRefreshInstalled();
      if (isBinaryInstalled(result, id)) {
        clearDownload(id);
        if (serviceName) {
          setServiceUpdates((prev) => (serviceName in prev ? { ...prev, [serviceName]: false } : prev));
        }
        return true;
      }

      if (attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
    }

    return false;
  }, [clearDownload, forceRefreshInstalled, isBinaryInstalled, parseBinaryDownloadId]);

  // Clean up stale downloads when installed state changes
  // This handles cases where the 'completed' event was missed, without cancelling active updates
  useEffect(() => {
    if (Object.keys(downloading).length === 0) return;

    const activeStatuses = new Set(['starting', 'downloading', 'extracting', 'installing']);

    // Check each downloading item against installed binaries
    Object.entries(downloading).forEach(([id, isDownloading]) => {
      if (!isDownloading) return;
      if (activeStatuses.has(progress?.[id]?.status)) return;

      const isInstalled = isBinaryInstalled(installed, id);

      // If binary is installed and no longer actively downloading/updating, clear it
      if (isInstalled) {
        clearDownload(id);
      }
    });
  }, [installed, downloading, progress, clearDownload, isBinaryInstalled]);

  useEffect(() => {
    const activeDownloadIds = Object.entries(downloading)
      .filter(([, isActive]) => isActive)
      .map(([id]) => id);

    if (activeDownloadIds.length === 0) {
      return;
    }

    let disposed = false;

    const refreshInstalledState = async () => {
      if (disposed) return;
      await forceRefreshInstalled();
    };

    refreshInstalledState();
    const intervalId = setInterval(refreshInstalledState, 1500);

    return () => {
      disposed = true;
      clearInterval(intervalId);
    };
  }, [downloading, forceRefreshInstalled]);

  useEffect(() => {
    const init = async () => {
      setLoading(true);

      // Always force refresh installed binaries when Binary tab is visited
      // This ensures we detect if user manually deleted binaries
      await forceRefreshInstalled();

      try {
        await loadDownloadUrls();
      } catch (error) {
        // Error loading download URLs
      }

      try {
        await loadServiceConfig();
      } catch (error) {
        // Error loading service config
      }

      await loadGitStatus();
      await loadZrokStatus();

      setLoading(false);
    };
    init();

    const unsubscribe = window.devbox?.binaries.onProgress((id, progressData) => {
      if (progressData.status === 'completed') {
        void refreshInstalledUntilDetected(id);
      } else if (progressData.status === 'error') {
        const label = id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        showAlert({
          title: 'Download Failed',
          message: `Failed to download ${label}`,
          detail: progressData.error || 'An unknown error occurred. Please check your internet connection and try again.',
          type: 'error',
        });
      }
    });

    return () => unsubscribe?.();
  }, [forceRefreshInstalled, loadDownloadUrls, loadServiceConfig, loadGitStatus, loadZrokStatus, refreshInstalledUntilDetected]); // showAlert is intentionally omitted — it's a stable context function

  const handleDownloadPhp = async (version) => {
    const id = `php-${version}`;

    // Don't start if already downloading
    if (downloading[id]) return;

    setDownloadingGlobal(id, true);
    setProgressGlobal(id, { status: 'starting', progress: 0 });

    // Fire and forget - don't await, let progress events handle updates
    window.devbox?.binaries.downloadPhp(version).catch((error) => {
      setProgressGlobal(id, { status: 'error', error: error.message });
      setDownloadingGlobal(id, false);
      // Alert is handled by the onProgress listener to prevent duplicates
    });
  };

  const handleOpenUpdatePackageModal = async (service, version) => {
    const detail = packageVersionDetails[service]?.[version] || (service === 'php' ? phpDetails[version] : null) || {};
    const serviceName = SERVICE_LABELS[service] || (service.charAt(0).toUpperCase() + service.slice(1));

    setUpdatePackageModal({
      open: true,
      service,
      serviceName,
      version,
      installedVersion: detail.installedVersion || version,
      configuredVersion: detail.configuredVersion || version,
      checkingModifications: true,
      modifications: null,
      preserveModifications: true,
      conflicts: [],
      updating: false,
      error: null,
    });

    try {
      const [mods, conflicts] = await Promise.all([
        window.devbox?.binaries?.checkPackageModifications?.(service, version)
          || (service === 'php' ? window.devbox?.binaries?.checkPhpModifications?.(version) : null)
          || { hasModifications: false, modifiedFiles: [] },
        window.devbox?.binaries?.getRunningConflicts?.(service, version) || { hasConflicts: false, items: [] },
      ]);

      setUpdatePackageModal(prev => ({
        ...prev,
        checkingModifications: false,
        modifications: mods,
        conflicts: conflicts?.items || [],
      }));
    } catch (err) {
      setUpdatePackageModal(prev => ({
        ...prev,
        checkingModifications: false,
        modifications: { hasModifications: false, modifiedFiles: [] },
      }));
    }
  };
  const handleOpenUpdatePhpModal = (version) => handleOpenUpdatePackageModal('php', version);

  const handleConfirmUpdatePackage = async () => {
    const { service, version, preserveModifications, configuredVersion, serviceName } = updatePackageModal;
    setUpdatePackageModal(prev => ({ ...prev, updating: true, error: null }));
    const id = `${service}-${version}`;
    setDownloadingGlobal(id, true);
    setProgressGlobal(id, { status: 'starting', progress: 0 });

    try {
      if (service === 'php' && window.devbox?.binaries?.updatePhp) {
        await window.devbox.binaries.updatePhp(version, {
          preserveModifications,
          force: true,
        });
      } else {
        await window.devbox?.binaries?.updatePackage?.(service, version, {
          preserveModifications,
          force: true,
        });
      }

      showAlert({
        title: `${serviceName} Updated Successfully`,
        message: `${serviceName} ${version} has been safely updated to v${configuredVersion}.${preserveModifications ? ' Your custom configuration and files were preserved.' : ''}`,
        type: 'success',
      });

      setUpdatePackageModal(prev => ({ ...prev, open: false, updating: false }));
      clearDownload(id);
      await forceRefreshInstalled();
      await loadVersionDetails();
    } catch (err) {
      setUpdatePackageModal(prev => ({ ...prev, updating: false, error: err.message }));
      setProgressGlobal(id, { status: 'error', error: err.message });
      setDownloadingGlobal(id, false);
    }
  };
  const handleConfirmUpdatePhp = handleConfirmUpdatePackage;

  const handleDownloadService = async (service, version = null) => {
    const id = version ? `${service}-${version}` : service;
    const serviceLabel = SERVICE_LABELS[service]
      || service.charAt(0).toUpperCase() + service.slice(1);

    // Don't start if already downloading
    if (downloading[id]) return;

    setDownloadingGlobal(id, true);
    setProgressGlobal(id, { status: 'starting', progress: 0 });

    // Fire and forget - don't await, let progress events handle updates
    let downloadPromise;
    switch (service) {
      case 'mysql':
        downloadPromise = window.devbox?.binaries.downloadMysql(version);
        break;
      case 'mariadb':
        downloadPromise = window.devbox?.binaries.downloadMariadb(version);
        break;
      case 'redis':
        downloadPromise = window.devbox?.binaries.downloadRedis(version);
        break;
      case 'mailpit':
        downloadPromise = window.devbox?.binaries.downloadMailpit();
        break;
      case 'phpmyadmin':
        downloadPromise = window.devbox?.binaries.downloadPhpMyAdmin();
        break;
      case 'nginx':
        downloadPromise = window.devbox?.binaries.downloadNginx(version);
        break;
      case 'apache':
        downloadPromise = window.devbox?.binaries.downloadApache(version);
        break;
      case 'composer':
        downloadPromise = window.devbox?.binaries.downloadComposer();
        break;
      case 'git':
        downloadPromise = window.devbox?.binaries.downloadGit();
        break;
      case 'postgresql':
        downloadPromise = window.devbox?.binaries.downloadPostgresql(version);
        break;
      case 'python':
        downloadPromise = window.devbox?.binaries.downloadPython(version);
        break;
      case 'go':
        downloadPromise = window.devbox?.binaries.downloadGo(version);
        break;
      case 'rust':
        downloadPromise = window.devbox?.binaries.downloadRust(version);
        break;
      case 'mongodb':
        downloadPromise = window.devbox?.binaries.downloadMongodb(version);
        break;
      case 'sqlite':
        downloadPromise = window.devbox?.binaries.downloadSqlite(version);
        break;
      case 'minio':
        downloadPromise = window.devbox?.binaries.downloadMinio();
        break;
      case 'memcached':
        downloadPromise = window.devbox?.binaries.downloadMemcached(version);
        break;
      case 'cloudflared':
        downloadPromise = window.devbox?.binaries.downloadCloudflared();
        break;
      case 'zrok':
        downloadPromise = window.devbox?.binaries.downloadZrok();
        break;
    }

    downloadPromise?.then(async () => {
      await forceRefreshInstalled();
      clearDownload(id);
      setServiceUpdates((prev) => (service in prev ? { ...prev, [service]: false } : prev));
    }).catch((error) => {
      setProgressGlobal(id, { status: 'error', error: error.message });
      setDownloadingGlobal(id, false);

      if (/No handler registered for 'binaries:downloadComposer'/i.test(error?.message || '')) {
        showAlert({
          title: 'Composer Download Unavailable',
          message: 'This app session cannot start the Composer download.',
          detail: 'The main process did not register the Composer download IPC handler. Restart DevBox Pro and try again. If it still fails, use the Import button to add composer.phar manually.',
          type: 'warning',
        });
        return;
      }

      if (/No handler registered for /i.test(error?.message || '')) {
        showAlert({
          title: 'Download Unavailable',
          message: `${serviceLabel} download is not available in this app session.`,
          detail: 'The main process is missing the IPC handler for this action. Restart DevBox Pro and try again.',
          type: 'warning',
        });
      }

      // Alert is handled by the onProgress listener to prevent duplicates
    });
  };

  const toggleSection = (section) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  // Cancel an active download
  const handleCancelDownload = async (id) => {
    try {
      await window.devbox?.binaries.cancelDownload(id);
      clearDownload(id);
    } catch (error) {
      // Error cancelling download
    }
  };

  // Check for updates on a specific unversioned service (composer, phpmyadmin)
  const handleCheckServiceUpdate = async (service) => {
    setCheckingServiceUpdate(prev => ({ ...prev, [service]: true }));
    try {
      const result = await window.devbox?.binaries.checkForServiceUpdates();
      if (result) {
        setServiceUpdates(prev => SERVICE_UPDATE_KEYS.reduce((nextState, key) => ({
          ...nextState,
          [key]: result[key]?.updateAvailable ?? prev[key],
        }), { ...prev }));
        if (!result[service]?.updateAvailable) {
          showAlert({ title: 'Up to Date', message: `${SERVICE_LABELS[service] || service} is already up to date.`, type: 'success' });
        }
      }
    } catch (error) {
      // Silently ignore
    } finally {
      setCheckingServiceUpdate(prev => ({ ...prev, [service]: false }));
    }
  };

  // Check for binary updates from GitHub
  const handleCheckForUpdates = async () => {
    setCheckingUpdates(true);
    setUpdateResult(null);

    try {
      const result = await window.devbox?.binaries.checkForUpdates();
      setUpdateResult(result);

      if (result?.success) {
        setShowUpdateModal(true);
      }
    } catch (error) {
      // Error checking for updates
      setUpdateResult({ success: false, error: error.message });
    } finally {
      setCheckingUpdates(false);
    }
  };

  // Apply updates from remote config
  const handleApplyUpdates = async () => {
    try {
      const result = await window.devbox?.binaries.applyUpdates();
      if (result?.success) {
        // Reload download URLs, service config, installed state, and package version details
        await Promise.all([
          loadDownloadUrls(),
          loadServiceConfig(),
          forceRefreshInstalled(),
        ]);
        setShowUpdateModal(false);
        setUpdateResult(null);
      }
    } catch (error) {
      // Error applying updates
    }
  };

  const handleOpenManualDownload = async (serviceId, version) => {
    const manualUrl = resolveDownloadSourceUrl(serviceId, version);
    if (!manualUrl) {
      return;
    }

    try {
      await window.devbox?.system.openExternal(manualUrl);
    } catch (error) {
      // Error opening manual download page
    }
  };

  const handleEnableZrok = async () => {
    const token = zrokToken.trim();
    if (!token) {
      showAlert({
        title: 'zrok Token Required',
        message: 'Enter your zrok enable token before continuing.',
        type: 'warning',
      });
      return;
    }

    setEnablingZrok(true);
    try {
      await window.devbox?.tunnel?.zrokEnable?.(token);
      setZrokToken('');
      await loadZrokStatus();
      setShowZrokSetupModal(false);
      showAlert({
        title: 'zrok Enabled',
        message: 'zrok is now enabled for the entire app.',
        type: 'success',
      });
    } catch (error) {
      showAlert({
        title: 'zrok Enable Failed',
        message: error.message || 'Unable to enable zrok.',
        type: 'error',
      });
    } finally {
      setEnablingZrok(false);
    }
  };

  // Download source URLs for manual download
  const downloadSources = {
    php: {
      url: 'https://windows.php.net/download/',
      name: 'windows.php.net',
      note: 'Download the "Non Thread Safe" (NTS) x64 ZIP version',
    },
    mysql: {
      url: 'https://dev.mysql.com/downloads/mysql/',
      name: 'dev.mysql.com',
      note: 'Download the ZIP Archive (not MSI installer)',
    },
    mariadb: {
      url: 'https://mariadb.org/download/',
      name: 'mariadb.org',
      note: 'Download the ZIP package for Windows',
    },
    redis: {
      url: 'https://github.com/redis-windows/redis-windows/releases',
      name: 'GitHub (redis-windows)',
      note: 'Download the Windows x64 ZIP release',
    },
    nginx: {
      url: 'https://nginx.org/en/download.html',
      name: 'nginx.org',
      note: 'Download the Windows ZIP package',
    },
    apache: {
      url: 'https://www.apachelounge.com/download/',
      name: 'Apache Lounge',
      note: 'Download the Win64 ZIP (VS17 recommended)',
    },
    nodejs: {
      url: 'https://nodejs.org/en/download/',
      name: 'nodejs.org',
      note: 'Download the Windows Binary (.zip) x64 version',
    },
    mailpit: {
      url: 'https://github.com/axllent/mailpit/releases',
      name: 'GitHub (axllent/mailpit)',
      note: 'Download mailpit-windows-amd64.zip',
    },
    phpmyadmin: {
      url: 'https://www.phpmyadmin.net/downloads/',
      name: 'phpmyadmin.net',
      note: 'Download the "all-languages" ZIP file',
    },
    composer: {
      url: 'https://getcomposer.org/download/',
      name: 'getcomposer.org',
      note: 'Download composer.phar file',
    },
    git: {
      url: 'https://git-scm.com/downloads/win',
      name: 'git-scm.com',
      note: 'Install Git for Windows or use DevBox Pro Portable Git',
    },
    python: {
      url: 'https://www.python.org/downloads/',
      name: 'python.org',
      note: 'Download the Windows embeddable package (ZIP)',
    },
    go: {
      url: 'https://go.dev/dl/',
      name: 'go.dev',
      note: 'Download official Go archive (.zip or .tar.gz)',
    },
    rust: {
      url: 'https://forge.rust-lang.org/infra/other-installation-methods.html#standalone-installers',
      name: 'rust-lang.org',
      note: 'Download official Rust standalone archive (.tar.gz)',
    },
    cloudflared: {
      url: 'https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/',
      name: 'Cloudflare',
      note: 'Cloudflare Tunnel binary used for Quick Tunnels',
    },
    zrok: {
      url: 'https://github.com/openziti/zrok/releases',
      name: 'GitHub (openziti/zrok)',
      note: 'Install zrok, then enable it with your app-wide token below',
    },
  };

  const isExternalHttpUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value);

  const resolveDownloadSourceUrl = (serviceId, version = null) => {
    const serviceEntry = downloadUrls?.[serviceId];
    const versionEntry = version ? serviceEntry?.[version] : null;
    const directEntry = !version && serviceEntry && typeof serviceEntry === 'object' && 'url' in serviceEntry ? serviceEntry : null;
    const sourceEntry = versionEntry || directEntry;
    const candidates = [
      sourceEntry?.manualDownloadUrl,
      sourceEntry?.downloadPage,
      ...(Array.isArray(sourceEntry?.fallbackUrls) ? sourceEntry.fallbackUrls : []),
      sourceEntry?.url,
      downloadSources[serviceId]?.url,
    ];

    return candidates.find(isExternalHttpUrl) || null;
  };

  // Version detection patterns for different services
  const versionPatterns = {
    php: /php-?(\d+(?:\.\d+)+)(?:-(nts|ts))?/i,
    mysql: /mysql-?(\d+\.\d+)(?:\.\d+)?/i,
    mariadb: /mariadb-?(\d+\.\d+)(?:\.\d+)?/i,
    redis: /redis-?(\d+\.\d+)(?:\.\d+)?/i,
    nginx: /nginx-?(\d+\.\d+)(?:\.\d+)?/i,
    apache: /(?:httpd|apache)-?(\d+\.\d+)(?:\.\d+)?/i,
    nodejs: /node-?v?(\d+)(?:\.\d+)?/i,
    go: /go(\d+\.\d+)(?:\.\d+)?/i,
    rust: /rust-?(\d+\.\d+)(?:\.\d+)?/i,
  };

  // Detect version from filename
  const detectVersionFromFilename = (service, filename) => {
    const pattern = versionPatterns[service];
    if (!pattern) return null;

    const match = filename.match(pattern);
    if (match) {
      // For Node.js, we only want major version (22, 20, 18, etc.)
      if (service === 'nodejs') {
        return match[1];
      }
      if (service === 'php') {
        const normalizedFilename = filename.toLowerCase();
        const flavor = match[2]?.toLowerCase();

        if (flavor === 'ts') {
          return `${match[1]}-ts`;
        }

        if (flavor === 'nts') {
          return match[1];
        }

        // Official Windows thread-safe archives omit an explicit -ts suffix,
        // while NTS builds include -nts- in the filename.
        if (/win32|windows/.test(normalizedFilename) && !/\bnts\b/.test(normalizedFilename)) {
          return `${match[1]}-ts`;
        }

        return match[1];
      }
      // For others, return major.minor (8.4, 1.28, etc.)
      return match[1];
    }
    return null;
  };

  // Generic import handler - opens native file dialog and detects/prompts for version
  const handleImportBinary = async (service) => {
    // Use Electron's native dialog — file.path is not available in sandboxed renderer
    const filePath = await window.devbox?.system.selectFile([
      { name: 'Archive Files', extensions: ['zip', 'gz', 'tar.gz', 'tar'] },
      { name: 'All Files', extensions: ['*'] },
    ]);
    if (!filePath) return;

    const fileName = filePath.split(/[\\/]/).pop();
    const detectedVersion = detectVersionFromFilename(service, fileName);

    // Get available versions for this service
    const availableVersions = serviceVersions[service] || [];

    // If version detected and matches available versions, import directly
    if (detectedVersion && availableVersions.includes(detectedVersion)) {
      await executeImport(service, detectedVersion, filePath);
    } else if (detectedVersion) {
      // Version detected but not in predefined list - ask user to confirm or use custom
      setImportModal({
        open: true,
        service,
        filePath,
        fileName,
        detectedVersion,
        customVersion: detectedVersion,
        availableVersions,
      });
    } else {
      // No version detected - prompt user
      setImportModal({
        open: true,
        service,
        filePath,
        fileName,
        detectedVersion: null,
        customVersion: '',
        availableVersions,
      });
    }
  };

  // Execute the actual import
  const executeImport = async (service, version, filePath) => {
    const id = version ? `${service}-${version}` : service;
    setDownloadingGlobal(id, true);
    setProgressGlobal(id, { status: 'starting', progress: 0 });

    try {
      await window.devbox?.binaries.importBinary(service, version || 'default', filePath);
    } catch (error) {
      // Error importing service
      setProgressGlobal(id, { status: 'error', error: error.message });
      setDownloadingGlobal(id, false);
    }
  };

  // Handle import modal confirmation
  const handleConfirmImport = async () => {
    const { service, filePath, customVersion } = importModal;
    if (!customVersion.trim()) {
      await showAlert({ title: 'Validation Error', message: 'Please enter or select a version.', type: 'warning' });
      return;
    }
    setImportModal({ ...importModal, open: false });
    await executeImport(service, customVersion.trim(), filePath);
  };

  // Simple import for non-versioned services (Mailpit, phpMyAdmin, Composer)
  const handleImportSimple = async (service) => {
    // Use Electron's native dialog — file.path is not available in sandboxed renderer
    const filePath = await window.devbox?.system.selectFile([
      { name: 'Archive Files', extensions: ['zip', 'gz', 'tar.gz', 'tar'] },
      { name: 'All Files', extensions: ['*'] },
    ]);
    if (!filePath) return;
    await executeImport(service, null, filePath);
  };

  const handleImportApache = async (version = '2.4') => {
    // Use Electron's native dialog — file.path is not available in sandboxed renderer
    const filePath = await window.devbox?.system.selectFile([
      { name: 'ZIP Archive', extensions: ['zip'] },
      { name: 'All Files', extensions: ['*'] },
    ]);
    if (!filePath) return;

    const id = `apache-${version}`;
    setDownloadingGlobal(id, true);
    setProgressGlobal(id, { status: 'starting', progress: 0 });

    try {
      await window.devbox?.binaries.importApache(filePath, version);
    } catch (error) {
      // Error importing Apache
      setProgressGlobal(id, { status: 'error', error: error.message });
      setDownloadingGlobal(id, false);
    }
  };

  const handleDownloadNodejs = async (version) => {
    const id = `nodejs-${version}`;

    // Don't start if already downloading
    if (downloading[id]) return;

    setDownloadingGlobal(id, true);
    setProgressGlobal(id, { status: 'starting', progress: 0 });

    // Fire and forget - don't await, let progress events handle updates
    window.devbox?.binaries.downloadNodejs(version).catch((error) => {
      setProgressGlobal(id, { status: 'error', error: error.message });
      setDownloadingGlobal(id, false);
      // Alert is handled by the onProgress listener to prevent duplicates
    });
  };

  const handleRemove = async (type, version = null) => {
    const label = version ? `${type} ${version}` : type;

    // Check for running conflicts before showing the confirm dialog
    let conflicts = { hasConflicts: false, items: [] };
    try {
      conflicts = await window.devbox?.binaries.getRunningConflicts(type, version) ?? conflicts;
    } catch (_) {
      // If check fails, continue with normal removal
    }

    if (conflicts.hasConflicts) {
      const itemLines = conflicts.items
        .map(item => `• ${item.name} — ${item.reason}`)
        .join('\n');
      await showAlert({
        title: 'Binary In Use',
        message: `${label} is currently in use.`,
        detail: `Stop the project or service that uses it, then delete the binary again.\n\nCurrently using it:\n${itemLines}`,
        type: 'warning',
      });
      return;
    }

    const confirmed = await showConfirm({
      title: 'Remove Binary',
      message: `Remove ${label}?`,
      detail: "You'll need to re-download it to use it again.",
      confirmText: 'Remove',
      confirmStyle: 'danger',
      type: 'warning',
    });
    if (!confirmed) return;

    const removeId = version ? `${type}-${version}` : type;
    setRemoving((prev) => ({ ...prev, [removeId]: true }));

    try {
      await window.devbox?.binaries.remove(type, version, false);
      await forceRefreshInstalled();
    } catch (error) {
      const isBinaryInUse = error?.code === 'BINARY_IN_USE' || /currently in use|used by/i.test(error?.message || '');
      const isBinaryFilesInUse = error?.code === 'BINARY_FILES_IN_USE'
        || /files inside .*binary folder are currently in use|cannot be fully deleted because .* still in use|stop the project or service using this binary/i.test(error?.message || '');
      if (isBinaryInUse) {
        showAlert({
          title: 'Binary In Use',
          message: `${label} is currently used by another project or service.`,
          detail: error.message || 'Stop the project or service using it, then delete the binary again.',
          type: 'warning',
        });
        return;
      }

      if (isBinaryFilesInUse) {
        showAlert({
          title: 'Binary In Use',
          message: `Cannot remove ${label} while it is still being used.`,
          detail: error.message || `Stop the project or service using ${label}, then try deleting it again.`,
          type: 'warning',
        });
        return;
      }

      showAlert({
        title: 'Remove Failed',
        message: `Failed to remove ${label}`,
        detail: error.message || 'An unknown error occurred.',
        type: 'error',
      });
    } finally {
      setRemoving((prev) => {
        const next = { ...prev };
        delete next[removeId];
        return next;
      });
    }
  };

  const getProgressDisplay = (id, onRetry = null) => {
    const p = progress[id];
    if (!p) return null;

    let manualUrl = null;
    if (p.status === 'error') {
      const { serviceName, version } = parseBinaryDownloadId(id);
      manualUrl = resolveDownloadSourceUrl(serviceName, version);
    }

    return (
      <BinaryDownloadProgress
        progress={p}
        onCancel={() => handleCancelDownload(id)}
        onDismiss={() => clearDownload(id)}
        onRetry={onRetry ? () => { clearDownload(id); onRetry(); } : null}
        manualUrl={manualUrl}
        onOpenManual={manualUrl ? () => window.devbox?.system.openExternal(manualUrl) : null}
      />
    );
  };

  // ── Tab state (must be before any early return) ────────
  const [activeTab, setActiveTab] = useState('language');

  if (loading) {
    return <PageLoader label="Loading binaries..." />;
  }

  // Helper to check if any version of a service is installed
  const hasAnyVersionInstalled = (service) => {
    const versions = installed[service];
    if (typeof versions === 'boolean') return versions;
    return Object.values(versions || {}).some(Boolean);
  };

  // Helper to get installed versions count
  const getInstalledVersionsCount = (service) => {
    const versions = installed[service];
    if (typeof versions === 'boolean') return versions ? 1 : 0;
    return Object.values(versions || {}).filter(Boolean).length;
  };

  // ── Data definitions ───────────────────────────────────
  const versionedServices = [
    {
      id: 'mysql',
      name: 'MySQL',
      description: 'MySQL database server',
      icon: Database,
      versions: getMergedVersions('mysql'),
      predefinedVersions: serviceVersions.mysql,
      defaultVersion: serviceVersions.mysql?.[0] || '8.4',
      sizes: { '8.4': '~290 MB', '8.0': '~280 MB', '5.7': '~250 MB' },
      category: 'database',
    },
    {
      id: 'mariadb',
      name: 'MariaDB',
      description: 'MariaDB database server (MySQL compatible)',
      icon: Database,
      versions: getMergedVersions('mariadb'),
      predefinedVersions: serviceVersions.mariadb,
      defaultVersion: serviceVersions.mariadb?.[0] || '11.4',
      sizes: { '11.4': '~90 MB', '10.11': '~85 MB', '10.6': '~80 MB' },
      category: 'database',
    },
    {
      id: 'redis',
      name: 'Redis',
      description: 'Redis in-memory data store',
      icon: Server,
      versions: getMergedVersions('redis'),
      predefinedVersions: serviceVersions.redis,
      defaultVersion: serviceVersions.redis?.[0] || '7.4',
      sizes: { '7.4': '~5 MB', '7.2': '~5 MB', '6.2': '~4 MB' },
      category: 'cache',
    },
    {
      id: 'postgresql',
      name: 'PostgreSQL',
      description: 'Advanced open-source relational database',
      icon: Database,
      versions: getMergedVersions('postgresql'),
      predefinedVersions: serviceVersions.postgresql,
      defaultVersion: serviceVersions.postgresql?.[0] || '17',
      sizes: { '17': '~250 MB', '16': '~240 MB', '15': '~230 MB', '14': '~225 MB' },
      category: 'database',
    },
    {
      id: 'mongodb',
      name: 'MongoDB',
      description: 'NoSQL document database',
      icon: Database,
      versions: getMergedVersions('mongodb'),
      predefinedVersions: serviceVersions.mongodb,
      defaultVersion: serviceVersions.mongodb?.[0] || '8.0',
      sizes: { '8.0': '~130 MB', '7.0': '~120 MB', '6.0': '~110 MB' },
      category: 'database',
    },
    {
      id: 'python',
      name: 'Python',
      description: 'General-purpose programming language runtime',
      icon: Server,
      versions: getMergedVersions('python'),
      predefinedVersions: serviceVersions.python,
      defaultVersion: serviceVersions.python?.[0] || '3.13',
      sizes: { '3.13': '~15 MB', '3.12': '~14 MB', '3.11': '~14 MB', '3.10': '~13 MB' },
      category: 'runtime',
    },
    {
      id: 'go',
      name: 'Go',
      description: 'Compiled systems and backend programming language',
      emoji: 'Go',
      versions: getMergedVersions('go'),
      predefinedVersions: serviceVersions.go,
      defaultVersion: serviceVersions.go?.[0] || '1.27',
      sizes: { '1.27': '~75 MB', '1.26': '~75 MB', '1.25': '~75 MB', '1.24': '~75 MB' },
      category: 'runtime',
    },
    {
      id: 'rust',
      name: 'Rust',
      description: 'Memory-safe systems programming language and Cargo toolchain',
      emoji: '🦀',
      versions: getMergedVersions('rust'),
      predefinedVersions: serviceVersions.rust,
      defaultVersion: serviceVersions.rust?.[0] || '1.101',
      sizes: { '1.101': '~300 MB', '1.100': '~300 MB', '1.99': '~300 MB' },
      category: 'runtime',
    },
    {
      id: 'memcached',
      name: 'Memcached',
      description: 'Distributed memory caching system',
      icon: Server,
      versions: getMergedVersions('memcached'),
      predefinedVersions: serviceVersions.memcached,
      defaultVersion: serviceVersions.memcached?.[0] || '1.6',
      sizes: { '1.6': '~2 MB', '1.5': '~2 MB' },
      category: 'cache',
    },
  ];

  const simpleServices = [
    {
      id: 'mailpit',
      name: 'Mailpit',
      description: 'Email testing tool with SMTP server',
      icon: Mail,
      installed: installed.mailpit,
      url: downloadUrls.mailpit?.url,
      size: '~15 MB',
      category: 'mail',
    },
    {
      id: 'phpmyadmin',
      name: 'phpMyAdmin',
      description: 'Web-based MySQL administration',
      icon: HardDrive,
      installed: installed.phpmyadmin,
      url: downloadUrls.phpmyadmin?.url,
      size: '~15 MB',
      category: 'tool',
    },
    {
      id: 'sqlite',
      name: 'SQLite',
      description: 'Embedded SQL database engine (CLI tools)',
      icon: Database,
      installed: !!installed.sqlite,
      size: '~2 MB',
      category: 'database',
    },
    {
      id: 'minio',
      name: 'MinIO',
      description: 'S3-compatible object storage server',
      icon: HardDrive,
      installed: !!installed.minio,
      size: '~100 MB',
      category: 'storage',
    },
    {
      id: 'git',
      name: 'Git',
      description: 'Source control CLI used for repository cloning and SSH auth',
      icon: GitBranch,
      installed: !!installed.git,
      size: '~350 MB',
      category: 'tool',
    },
  ];

  const webServers = [
    {
      id: 'nginx',
      name: 'Nginx',
      description: 'High-performance web server & reverse proxy',
      icon: Zap,
      versions: getMergedVersions('nginx'),
      predefinedVersions: serviceVersions.nginx,
      defaultVersion: serviceVersions.nginx?.[0] || '1.28',
      sizes: { '1.28': '~2 MB', '1.26': '~2 MB', '1.24': '~2 MB' },
    },
    {
      id: 'apache',
      name: 'Apache',
      description: 'Web server (manual download for Windows)',
      icon: Globe,
      versions: getMergedVersions('apache'),
      predefinedVersions: serviceVersions.apache,
      defaultVersion: serviceVersions.apache?.[0] || '2.4',
      sizes: { '2.4': '~60 MB' },
      requiresManualDownload: true,
    },
  ];

  // ── Tabs definition ────────────────────────────────────
  const tabs = [
    { id: 'language', label: 'Language', icon: '{ }' },
    { id: 'webserver', label: 'Web Servers', icon: '⬡' },
    { id: 'database', label: 'Databases', icon: '🗄' },
    { id: 'cache', label: 'Cache', icon: '⚡' },
    { id: 'tools', label: 'Tools', icon: '🔧' },
  ];

  const getTabUpdateCount = (tabId) => {
    let count = 0;
    const checkServiceCardUpdates = (serviceId, isPhp = false) => {
      const versions = getMergedVersions(serviceId) || [];
      return versions.reduce((sum, v) => {
        if (!installed[serviceId]?.[v]) return sum;
        const detail = packageVersionDetails?.[serviceId]?.[v] || (isPhp && phpDetails ? phpDetails[v] : null);
        return sum + (detail?.hasUpdate ? 1 : 0);
      }, 0);
    };

    if (tabId === 'language') {
      count += checkServiceCardUpdates('php', true);
      count += checkServiceCardUpdates('nodejs');
      count += checkServiceCardUpdates('python');
      count += checkServiceCardUpdates('go');
      count += checkServiceCardUpdates('rust');
      if (installed.composer && serviceUpdates.composer) count += 1;
    } else if (tabId === 'webserver') {
      count += checkServiceCardUpdates('nginx');
      count += checkServiceCardUpdates('apache');
    } else if (tabId === 'database') {
      count += checkServiceCardUpdates('mysql');
      count += checkServiceCardUpdates('mariadb');
      count += checkServiceCardUpdates('postgresql');
      count += checkServiceCardUpdates('mongodb');
      if (installed.phpmyadmin && serviceUpdates.phpmyadmin) count += 1;
    } else if (tabId === 'cache') {
      count += checkServiceCardUpdates('redis');
      count += checkServiceCardUpdates('memcached');
    } else if (tabId === 'tools') {
      if (installed.cloudflared && serviceUpdates.cloudflared) count += 1;
      if (installed.zrok && serviceUpdates.zrok) count += 1;
    }
    return count;
  };

  const modalUpdatingId = updatePackageModal.open && updatePackageModal.updating
    ? `${updatePackageModal.service}-${updatePackageModal.version}`
    : null;

  const getTabDownloadCount = (tabId) => {
    const tabServices = {
      language: ['php', 'nodejs', 'python', 'go', 'rust', 'composer'],
      webserver: ['nginx', 'apache'],
      database: ['mysql', 'mariadb', 'postgresql', 'mongodb', 'sqlite', 'phpmyadmin'],
      cache: ['redis', 'memcached'],
      tools: ['cloudflared', 'zrok', 'mailpit', 'minio', 'git'],
    };
    const allowed = new Set(tabServices[tabId] || []);
    return Object.entries(progress || {}).reduce((count, [id, entry]) => {
      if (id === modalUpdatingId || !isDownloadActive(entry)) return count;
      const { serviceName } = parseBinaryDownloadId(id);
      return allowed.has(serviceName) ? count + 1 : count;
    }, 0);
  };

  // Shared props for module-level sub-components
  const sharedCardProps = {
    installed,
    downloading,
    removing,
    progress,
    modalUpdatingId,
    expandedSections,
    toggleSection,
    downloadSources,
    resolveDownloadSourceUrl,
    getProgressDisplay,
    setPhpIniEditor,
    handleImportApache,
    getInstalledVersionsCount,
    phpDetails,
    onUpdatePhp: handleOpenUpdatePhpModal,
    packageVersionDetails,
    onUpdatePackage: handleOpenUpdatePackageModal,
  };
  const sharedSimpleProps = { downloading, removing, progress, downloadSources, getProgressDisplay };

  return (
    <div className="p-8">
      {/* PHP.ini Editor Modal */}
      <PhpIniEditor
        version={phpIniEditor.version}
        isOpen={phpIniEditor.open}
        onClose={() => setPhpIniEditor({ open: false, version: null })}
      />

      {/* Safe Package Version Update Modal */}
      {updatePackageModal.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-lg w-full mx-4 overflow-hidden border border-gray-200 dark:border-gray-700">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <RefreshCw className="w-5 h-5 text-amber-500" />
                  Safe {updatePackageModal.serviceName || 'Package'} Version Update
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Update {updatePackageModal.serviceName || 'Package'} {updatePackageModal.service === 'php' ? formatPhpRuntimeVersion(updatePackageModal.version) : updatePackageModal.version} to the latest release
                </p>
              </div>
              <button
                onClick={() => setUpdatePackageModal(prev => ({ ...prev, open: false }))}
                disabled={updatePackageModal.updating}
                className="btn-icon text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Version Comparison */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-gray-50 dark:bg-gray-700/40 rounded-lg border border-gray-200 dark:border-gray-700">
                <div>
                  <span className="text-xs text-gray-500 dark:text-gray-400 block mb-0.5">Installed Version</span>
                  <span className="text-sm font-semibold font-mono text-gray-900 dark:text-white">
                    v{updatePackageModal.installedVersion}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-blue-600 dark:text-blue-400 block mb-0.5">Available in binaries.json</span>
                  <span className="text-sm font-semibold font-mono text-blue-700 dark:text-blue-300">
                    v{updatePackageModal.configuredVersion}
                  </span>
                </div>
              </div>

              {/* Database Data Safe Notice for MySQL / MariaDB */}
              {updatePackageModal.modifications?.dataSafeNotice && (
                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg text-xs text-blue-800 dark:text-blue-200 flex items-start gap-2">
                  <Database className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block mb-0.5">Database Data Is Safe</span>
                    <span>{updatePackageModal.modifications.dataSafeNotice}</span>
                  </div>
                </div>
              )}

              {/* Modification Checker Section */}
              <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 bg-white dark:bg-gray-800">
                <div className="flex items-center gap-2 mb-2 font-medium text-sm text-gray-900 dark:text-white">
                  <FileText className="w-4 h-4 text-blue-500" />
                  File & Configuration Inspector
                </div>

                {updatePackageModal.checkingModifications ? (
                  <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 py-2">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                    Scanning {updatePackageModal.serviceName || 'package'} directory for custom configurations and files...
                  </div>
                ) : updatePackageModal.modifications?.hasModifications ? (
                  <div className="space-y-3">
                    <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 p-2.5 rounded border border-amber-200 dark:border-amber-800">
                      <p className="font-semibold mb-1">Custom modifications detected in this {updatePackageModal.serviceName || 'package'} installation:</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {updatePackageModal.modifications.hasCustomIni && (
                          <li><span className="font-mono">php.ini</span> (custom settings, memory limit, extensions)</li>
                        )}
                        {updatePackageModal.modifications.reasons?.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                        {updatePackageModal.modifications.customPackages?.map(pkg => (
                          <li key={pkg}>Installed package: <span className="font-mono">{pkg}</span></li>
                        ))}
                        {updatePackageModal.modifications.customExtensions?.map(ext => (
                          <li key={ext}>Custom extension: <span className="font-mono">ext/{ext}</span></li>
                        ))}
                        {updatePackageModal.modifications.customFiles?.map(f => (
                          <li key={f}>Custom file/config: <span className="font-mono">{f}</span></li>
                        ))}
                      </ul>
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={updatePackageModal.preserveModifications}
                        onChange={(e) => setUpdatePackageModal(prev => ({ ...prev, preserveModifications: e.target.checked }))}
                        className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <div className="text-xs">
                        <span className="font-medium text-gray-900 dark:text-white block">
                          Skip overwriting modified files and preserve custom packages/configuration (Recommended)
                        </span>
                        <span className="text-gray-500 dark:text-gray-400 block mt-0.5">
                          {updatePackageModal.service === 'nodejs'
                            ? 'Preserves globally installed npm packages in node_modules, custom shims, and .npmrc configuration.'
                            : updatePackageModal.service === 'python'
                            ? 'Preserves user-installed pip packages in site-packages, custom scripts, and python._pth configuration.'
                            : updatePackageModal.service === 'go'
                            ? 'Preserves custom go.env configuration.'
                            : updatePackageModal.service === 'rust'
                            ? 'Preserves Cargo-installed binaries and configuration in cargo-home/.'
                            : (updatePackageModal.service === 'mysql' || updatePackageModal.service === 'mariadb')
                            ? 'Preserves custom my.ini configuration and custom plugins in lib/plugin/.'
                            : 'Keeps your custom php.ini and custom extension DLLs in ext/ intact. A pre-update backup will also be saved.'}
                        </span>
                      </div>
                    </label>
                  </div>
                ) : (
                  <div className="text-xs text-gray-600 dark:text-gray-300 bg-green-50 dark:bg-green-900/20 p-2.5 rounded border border-green-200 dark:border-green-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                    Standard {updatePackageModal.serviceName || 'package'} installation. No custom files or manual overrides detected.
                  </div>
                )}
              </div>

              {/* Running Conflicts Warning */}
              {updatePackageModal.conflicts?.length > 0 && (
                <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg text-xs text-yellow-800 dark:text-yellow-200">
                  <p className="font-semibold flex items-center gap-1.5 mb-1">
                    <AlertCircle className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />
                    Running processes using {updatePackageModal.serviceName || 'package'} {updatePackageModal.version}:
                  </p>
                  <p className="mb-1">
                    The following will be temporarily stopped to unlock executable files during update:
                  </p>
                  <ul className="list-disc pl-4 font-mono">
                    {updatePackageModal.conflicts.map((c, idx) => (
                      <li key={idx}>{c.name || c.id}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Error Message */}
              {updatePackageModal.error && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{updatePackageModal.error}</span>
                </div>
              )}

              {/* In-Progress Warning Notice */}
              {updatePackageModal.updating && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-900/25 border border-amber-300 dark:border-amber-700/60 rounded-lg text-xs text-amber-900 dark:text-amber-200 flex flex-col gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                    <div>
                      <span className="font-semibold block mb-0.5">
                        Update in progress — Please do not close DevBox Pro
                      </span>
                      <span>
                        The new {updatePackageModal.serviceName || 'package'} binary archive is downloading, extracting, and safely replacing executable files. Any running services will automatically resume once the update completes.
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const id = `${updatePackageModal.service}-${updatePackageModal.version}`;
                    const p = progress[id];
                    if (!p) return null;
                    const pct = Math.max(0, Math.min(100, Math.round(p.progress || 0)));
                    const speedLabel = formatSpeed(p.speed);
                    const etaLabel = formatEta(p.eta);
                    const statusLabel = p.message
                      || (p.status === 'downloading'
                        ? (speedLabel || 'Downloading...')
                        : p.status === 'extracting'
                          ? 'Extracting package...'
                          : p.status === 'starting'
                            ? 'Connecting...'
                            : p.status);
                    return (
                      <div className="pt-2.5 border-t border-amber-200 dark:border-amber-800/50 space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-medium text-amber-800 dark:text-amber-300 truncate">
                            {statusLabel}
                            {etaLabel && ` · ${etaLabel}`}
                          </span>
                          <span className="font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                            {pct}% {p.total > 0 && `(${formatBytes(p.downloaded)} / ${formatBytes(p.total)})`}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-amber-200/70 dark:bg-amber-950/60 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300 download-progress-shimmer"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end gap-3 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setUpdatePackageModal(prev => ({ ...prev, open: false }))}
                disabled={updatePackageModal.updating}
                className="btn-secondary text-sm px-4 py-2"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmUpdatePackage}
                disabled={updatePackageModal.updating || updatePackageModal.checkingModifications}
                className="btn-primary text-sm px-4 py-2 flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white"
              >
                {updatePackageModal.updating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Updating {updatePackageModal.serviceName || 'Package'}...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Update to v{updatePackageModal.configuredVersion}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Available Modal */}
      {showUpdateModal && updateResult?.success && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-lg w-full mx-4 overflow-hidden">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <CloudCog className="w-5 h-5 text-blue-500" />
                Binary Updates Available
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Config version: {updateResult.configVersion} • Last updated: {updateResult.lastUpdated}
              </p>
            </div>

            <div className="p-6 max-h-80 overflow-y-auto">
              {updateResult.hasUpdates ? (
                <div className="space-y-3">
                  {updateResult.updates.map((update, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                    >
                      <div>
                        <span className="font-medium text-gray-900 dark:text-white capitalize">
                          {update.service} {update.version}
                        </span>
                        {update.label && (
                          <span className="ml-2 text-xs px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded">
                            {update.label}
                          </span>
                        )}
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          {update.type === 'new_version' ? 'New version available' : `Updated: ${update.newFilename}`}
                        </p>
                      </div>
                      <span className={clsx(
                        "text-xs px-2 py-1 rounded",
                        update.type === 'new_version'
                          ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300"
                          : "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
                      )}>
                        {update.type === 'new_version' ? 'NEW' : 'UPDATE'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
                  <p className="text-gray-600 dark:text-gray-300">All binaries are up to date!</p>
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end gap-3">
              <button
                onClick={() => setShowUpdateModal(false)}
                className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors"
              >
                Close
              </button>
              {updateResult.hasUpdates && (
                <button
                  onClick={handleApplyUpdates}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Apply Updates
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* zrok Setup Modal */}
      {showZrokSetupModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-lg w-full mx-4 overflow-hidden">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-amber-500" />
                  zrok App-Wide Setup
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Enable zrok once here, then any project can use it for internet sharing.
                </p>
              </div>
              <span className={clsx(
                'text-xs font-medium px-2 py-1 rounded-full border shrink-0',
                zrokStatus.enabled
                  ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800'
                  : 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
              )}>
                {zrokStatus.enabled ? 'Enabled' : 'Not Enabled'}
              </span>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 px-4 py-3 space-y-2">
                <p className="text-sm font-medium text-blue-900 dark:text-blue-100">Where to get the token</p>
                <p className="text-xs text-blue-800 dark:text-blue-200">
                  Sign in at myzrok.io, open the zrok API console, then click the green getting-started button and copy the account token shown in step 2.
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => window.devbox?.system.openExternal('https://myzrok.io/')}
                    className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open myzrok.io
                  </button>
                  <button
                    onClick={() => window.devbox?.system.openExternal('https://api-v2.zrok.io/')}
                    className="btn-secondary text-xs px-2.5 py-1 flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open API Console
                  </button>
                </div>
              </div>

              <label className="block">
                <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Enable Token</span>
                <input
                  type="password"
                  value={zrokToken}
                  onChange={(event) => setZrokToken(event.target.value)}
                  placeholder="Paste your zrok enable token"
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </label>

              <div className="rounded-lg bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                {!installed.zrok
                  ? 'Install the zrok binary first.'
                  : zrokStatus.configuredAt
                    ? `Last enabled ${new Date(zrokStatus.configuredAt).toLocaleString()}`
                    : 'zrok has not been enabled on this app yet.'}
              </div>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end gap-3">
              <button
                onClick={() => setShowZrokSetupModal(false)}
                className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                onClick={handleEnableZrok}
                disabled={!installed.zrok || enablingZrok || !zrokToken.trim()}
                className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {enablingZrok ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Enabling...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    {zrokStatus.enabled ? 'Re-enable zrok' : 'Enable zrok'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Version Modal */}
      {importModal.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full mx-4 overflow-hidden">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-blue-500" />
                Import {importModal.service?.charAt(0).toUpperCase() + importModal.service?.slice(1)}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                File: {importModal.fileName}
              </p>
            </div>

            <div className="p-6">
              {importModal.detectedVersion ? (
                <div className="mb-4 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                  <p className="text-sm text-green-700 dark:text-green-400 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Detected version: <strong>{formatServiceVersionLabel(importModal.service, importModal.detectedVersion)}</strong>
                  </p>
                </div>
              ) : (
                <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                  <p className="text-sm text-amber-700 dark:text-amber-400 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Could not detect version from filename
                  </p>
                </div>
              )}

              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Version to install as:
              </label>

              {/* Quick select from available versions */}
              {importModal.availableVersions.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {importModal.availableVersions.map((v) => (
                    <button
                      key={v}
                      onClick={() => setImportModal({ ...importModal, customVersion: v })}
                      className={clsx(
                        'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                        importModal.customVersion === v
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                      )}
                    >
                      {formatServiceVersionLabel(importModal.service, v)}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">or custom:</span>
                <input
                  type="text"
                  value={importModal.customVersion}
                  onChange={(e) => setImportModal({ ...importModal, customVersion: e.target.value })}
                  placeholder="e.g., 8.4, 8.4-ts, 22, 1.28"
                  className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                Enter the version label to install as (for example, 8.4 or 8.4-ts for PHP, 22 for Node.js 22.x)
              </p>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-700/50 flex justify-end gap-3">
              <button
                onClick={() => setImportModal({ ...importModal, open: false })}
                className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmImport}
                disabled={!importModal.customVersion.trim()}
                className={clsx(
                  'px-4 py-2 rounded-lg transition-colors flex items-center gap-2',
                  importModal.customVersion.trim()
                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                    : 'bg-gray-300 dark:bg-gray-600 text-gray-500 cursor-not-allowed'
                )}
              >
                <Upload className="w-4 h-4" />
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Header ────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Binary Manager</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Download and manage service binaries for DevBox Pro
          </p>
        </div>
        <button
          onClick={handleCheckForUpdates}
          disabled={checkingUpdates}
          className="btn-secondary"
        >
          {checkingUpdates ? <><Loader2 className="w-4 h-4 animate-spin" />Checking...</> : <><CloudCog className="w-4 h-4" />Check Updates</>}
        </button>
      </div>

      {/* ── Update Check Error ─────────────────────────────── */}
      {updateResult && !updateResult.success && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2 text-sm">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          <span className="text-red-800 dark:text-red-200">Failed to check for updates: {updateResult.error}</span>
        </div>
      )}

      {/* ── Category Tabs ──────────────────────────────────── */}
      <div className="flex gap-1 mb-5 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
        {tabs.map(tab => {
          const tabUpdates = getTabUpdateCount(tab.id);
          const tabDownloads = getTabDownloadCount(tab.id);
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors relative',
                activeTab === tab.id
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              )}
            >
              <span className="text-base leading-none">{tab.icon}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {tabDownloads > 0 && (
                <span
                  className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-500 text-white"
                  title={`${tabDownloads} active download${tabDownloads > 1 ? 's' : ''}`}
                >
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  {tabDownloads}
                </span>
              )}
              {tabUpdates > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white animate-pulse">
                  {tabUpdates}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Tab Content ────────────────────────────────────── */}

      {/* Language Tab: PHP + Node.js + Python */}
      {activeTab === 'language' && (
        <div className="space-y-3">
          {/* PHP */}
          <ServiceCard
            service={{
              id: 'php',
              name: 'PHP',
              description: 'PHP scripting language for web development · ~40 MB/version',
              emoji: 'PHP',
              versions: getMergedVersions('php'),
              predefinedVersions: serviceVersions.php,
              defaultVersion: serviceVersions.php?.[0],
              sizes: {},
            }}
            {...sharedCardProps}
            onDownload={(_, v) => handleDownloadPhp(v)}
            onRemove={(_, v) => handleRemove('php', v)}
            onImport={() => handleImportBinary('php')}
            isPhp
          />

          {/* Node.js */}
          <ServiceCard
            service={{
              id: 'nodejs',
              name: 'Node.js',
              description: 'JavaScript runtime for frontend builds (npm & npx) · ~35 MB/version',
              emoji: '⬢',
              versions: getMergedVersions('nodejs'),
              predefinedVersions: serviceVersions.nodejs,
              defaultVersion: serviceVersions.nodejs?.[0],
              sizes: {},
            }}
            {...sharedCardProps}
            onDownload={(_, v) => handleDownloadNodejs(v)}
            onRemove={(_, v) => handleRemove('nodejs', v)}
            onImport={() => handleImportBinary('nodejs')}
            isNodejs
          />

          {/* Python */}
          <ServiceCard
            service={{
              id: 'python',
              name: 'Python',
              description: 'General-purpose programming language runtime · ~15 MB/version',
              icon: Server,
              versions: getMergedVersions('python'),
              predefinedVersions: serviceVersions.python,
              defaultVersion: serviceVersions.python?.[0],
              sizes: { '3.13': '~15 MB', '3.12': '~14 MB', '3.11': '~14 MB', '3.10': '~13 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />

          {/* Go */}
          <ServiceCard
            service={{
              id: 'go',
              name: 'Go',
              description: 'Compiled systems and backend programming language (go & gofmt) · ~75 MB/version',
              emoji: 'Go',
              versions: getMergedVersions('go'),
              predefinedVersions: serviceVersions.go,
              defaultVersion: serviceVersions.go?.[0],
              sizes: { '1.27': '~75 MB', '1.26': '~75 MB', '1.25': '~75 MB', '1.24': '~75 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />

          {/* Rust */}
          <ServiceCard
            service={{
              id: 'rust',
              name: 'Rust',
              description: 'Memory-safe systems programming language (rustc, cargo, rustfmt) · ~300 MB/version',
              emoji: '🦀',
              versions: getMergedVersions('rust'),
              predefinedVersions: serviceVersions.rust,
              defaultVersion: serviceVersions.rust?.[0],
              sizes: { '1.101': '~300 MB', '1.100': '~300 MB', '1.99': '~300 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />

          {/* Composer */}
          <SimpleRow
            id="composer"
            name="Composer 2.x"
            description="PHP dependency manager — requires PHP to be installed"
            icon={FileText}
            emoji="🎼"
            isInstalled={installed.composer}
            size="~2.5 MB"
            hasUpdate={serviceUpdates.composer}
            onCheckUpdate={() => handleCheckServiceUpdate('composer')}
            checkingUpdate={checkingServiceUpdate.composer}
            sourceKey="composer"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('composer')}
            onRemove={() => handleRemove('composer')}
            onImport={() => handleImportSimple('composer', '.phar')}
            importLabel=".phar"
          />
        </div>
      )}

      {/* Web Servers Tab */}
      {activeTab === 'webserver' && (
        <div className="space-y-3">
          {webServers.map(server => (
            <ServiceCard
              key={server.id}
              service={server}
              {...sharedCardProps}
              onDownload={(s, v) => handleDownloadService(s, v)}
              onRemove={(s, v) => handleRemove(s, v)}
              onImport={(s) => s === 'apache' ? null : handleImportBinary(s)}
              onManualOpen={(serviceId, version) => handleOpenManualDownload(serviceId, version)}
            />
          ))}
        </div>
      )}

      {/* Databases Tab */}
      {activeTab === 'database' && (
        <div className="space-y-3">
          {/* MySQL */}
          <ServiceCard
            service={{
              id: 'mysql', name: 'MySQL', description: 'MySQL database server',
              icon: Database, versions: getMergedVersions('mysql'), predefinedVersions: serviceVersions.mysql,
              defaultVersion: serviceVersions.mysql?.[0], sizes: { '8.4': '~290 MB', '8.0': '~280 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />
          {/* MariaDB */}
          <ServiceCard
            service={{
              id: 'mariadb', name: 'MariaDB', description: 'MySQL-compatible database server',
              icon: Database, versions: getMergedVersions('mariadb'), predefinedVersions: serviceVersions.mariadb,
              defaultVersion: serviceVersions.mariadb?.[0], sizes: { '11.4': '~90 MB', '10.11': '~85 MB', '10.6': '~80 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />
          {/* PostgreSQL */}
          <ServiceCard
            service={{
              id: 'postgresql', name: 'PostgreSQL', description: 'Advanced open-source relational database',
              icon: Database, versions: getMergedVersions('postgresql'), predefinedVersions: serviceVersions.postgresql,
              defaultVersion: serviceVersions.postgresql?.[0], sizes: { '17': '~250 MB', '16': '~240 MB', '15': '~230 MB', '14': '~225 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />
          {/* MongoDB */}
          <ServiceCard
            service={{
              id: 'mongodb', name: 'MongoDB', description: 'NoSQL document database',
              icon: Database, versions: getMergedVersions('mongodb'), predefinedVersions: serviceVersions.mongodb,
              defaultVersion: serviceVersions.mongodb?.[0], sizes: { '8.0': '~130 MB', '7.0': '~120 MB', '6.0': '~110 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />
          {/* SQLite */}
          <SimpleRow
            id="sqlite"
            name="SQLite"
            description="Embedded SQL database engine (CLI tools)"
            icon={Database}
            isInstalled={!!installed.sqlite}
            size="~2 MB"
            sourceKey="sqlite"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('sqlite')}
            onRemove={() => handleRemove('sqlite')}
          />
          {/* phpMyAdmin */}
          <SimpleRow
            id="phpmyadmin"
            name="phpMyAdmin"
            description="Web-based MySQL/MariaDB administration interface"
            icon={HardDrive}
            isInstalled={installed.phpmyadmin}
            size="~15 MB"
            hasUpdate={serviceUpdates.phpmyadmin}
            onCheckUpdate={() => handleCheckServiceUpdate('phpmyadmin')}
            checkingUpdate={checkingServiceUpdate.phpmyadmin}
            sourceKey="phpmyadmin"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('phpmyadmin')}
            onRemove={() => handleRemove('phpmyadmin')}
            onImport={() => handleImportSimple('phpmyadmin')}
          />
        </div>
      )}

      {/* Cache Tab */}
      {activeTab === 'cache' && (
        <div className="space-y-3">
          {/* Redis */}
          <ServiceCard
            service={{
              id: 'redis', name: 'Redis', description: 'In-memory key-value data store',
              icon: Server, versions: getMergedVersions('redis'), predefinedVersions: serviceVersions.redis,
              defaultVersion: serviceVersions.redis?.[0], sizes: { '7.4': '~5 MB', '7.2': '~5 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />
          {/* Memcached */}
          <ServiceCard
            service={{
              id: 'memcached', name: 'Memcached', description: 'Distributed memory caching system (Windows: 1.6.8 mingw build)',
              icon: Server, versions: getMergedVersions('memcached'), predefinedVersions: serviceVersions.memcached,
              defaultVersion: serviceVersions.memcached?.[0], sizes: { '1.6': '~6 MB' },
            }}
            {...sharedCardProps}
            onDownload={(s, v) => handleDownloadService(s, v)}
            onRemove={(s, v) => handleRemove(s, v)}
            onImport={(s) => handleImportBinary(s)}
          />
        </div>
      )}

      {/* Tools Tab */}
      {activeTab === 'tools' && (
        <div className="space-y-3">
          <SimpleRow
            id="cloudflared"
            name="Cloudflare Tunnel"
            description="Quick public tunnels via trycloudflare.com URLs"
            icon={CloudCog}
            isInstalled={!!installed.cloudflared}
            size="~15 MB"
            hasUpdate={serviceUpdates.cloudflared}
            onCheckUpdate={() => handleCheckServiceUpdate('cloudflared')}
            checkingUpdate={checkingServiceUpdate.cloudflared}
            sourceKey="cloudflared"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('cloudflared')}
            onRemove={() => handleRemove('cloudflared')}
          />
          <SimpleRow
            id="zrok"
            name="zrok"
            description="Public sharing with an app-wide enable token"
            icon={Zap}
            isInstalled={!!installed.zrok}
            installedLabel={zrokStatus.enabled ? 'Installed + Enabled' : 'Installed'}
            size="~20 MB"
            hasUpdate={serviceUpdates.zrok}
            onCheckUpdate={() => handleCheckServiceUpdate('zrok')}
            checkingUpdate={checkingServiceUpdate.zrok}
            extraActions={installed.zrok ? (
              <button
                onClick={() => setShowZrokSetupModal(true)}
                className="btn-icon text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20"
                title="Configure zrok app-wide setup"
                aria-label="Configure zrok app-wide setup"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            ) : null}
            sourceKey="zrok"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('zrok')}
            onRemove={() => handleRemove('zrok')}
          />
          {/* Mailpit */}
          <SimpleRow
            id="mailpit"
            name="Mailpit"
            description="Email testing tool with built-in SMTP server and web UI"
            icon={Mail}
            isInstalled={installed.mailpit}
            size="~15 MB"
            sourceKey="mailpit"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('mailpit')}
            onRemove={() => handleRemove('mailpit')}
            onImport={() => handleImportSimple('mailpit')}
          />
          {/* MinIO */}
          <SimpleRow
            id="minio"
            name="MinIO"
            description="S3-compatible object storage server"
            icon={HardDrive}
            emoji="☁️"
            isInstalled={!!installed.minio}
            size="~100 MB"
            sourceKey="minio"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('minio')}
            onRemove={() => handleRemove('minio')}
          />
          <SimpleRow
            id="git"
            name={gitStatus.version ? `Git ${gitStatus.version}` : 'Git'}
            description={gitStatus.available
              ? `Git CLI for clone flows, SSH key auth, and repository operations${gitStatus.source === 'system' ? ' · System PATH' : gitStatus.source === 'portable' ? ' · Portable Git' : ''}`
              : 'Git CLI for clone flows, SSH key auth, and repository operations'}
            icon={GitBranch}
            isInstalled={!!installed.git || gitStatus.available}
            installedLabel={gitStatus.source === 'system' ? 'Available in PATH' : 'Installed'}
            canRemove={!!installed.git}
            size="~350 MB"
            sourceKey="git"
            {...sharedSimpleProps}
            onDownload={() => handleDownloadService('git')}
            onRemove={installed.git ? () => handleRemove('git') : undefined}
          />

        </div>
      )}

      {/* ── Quick Download All ──────────────────────────────── */}
      {(() => {
        const isCoreInstalled = installed.php?.['8.4'] &&
          installed.nginx?.['1.28'] &&
          installed.mysql?.['8.4'] &&
          installed.redis?.['7.4'] &&
          installed.phpmyadmin &&
          installed.nodejs?.['24'] &&
          installed.composer;

        return (
          <div className={clsx(
            "mt-6 p-4 rounded-xl border flex items-center justify-between gap-4 transition-colors",
            isCoreInstalled
              ? "border-green-200 dark:border-green-800/50 bg-green-50/50 dark:bg-green-900/10"
              : "border-blue-200 dark:border-blue-800 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20"
          )}>
            <div>
              <h3 className="font-semibold text-sm text-gray-900 dark:text-white">
                {isCoreInstalled ? "Core Stack Installed" : "Download Core Stack"}
              </h3>
              <p className={clsx("text-xs mt-0.5", isCoreInstalled ? "text-green-600 dark:text-green-400" : "text-gray-500 dark:text-gray-400")}>
                PHP 8.4, Nginx 1.28, MySQL 8.4, Redis 7.4, phpMyAdmin, Node.js 24 & Composer
              </p>
            </div>
            {isCoreInstalled ? (
              <div className="shrink-0 flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-green-200 dark:border-green-800 rounded-lg text-green-600 dark:text-green-400 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4" />
                All Installed
              </div>
            ) : (
              <button
                onClick={() => {
                  if (!installed.php?.['8.4']) handleDownloadPhp('8.4');
                  if (!installed.nginx?.['1.28']) handleDownloadService('nginx', '1.28');
                  if (!installed.mysql?.['8.4']) handleDownloadService('mysql', '8.4');
                  if (!installed.redis?.['7.4']) handleDownloadService('redis', '7.4');
                  if (!installed.phpmyadmin) handleDownloadService('phpmyadmin');
                  if (!installed.nodejs?.['24']) handleDownloadNodejs('24');
                  if (!installed.composer) handleDownloadService('composer');
                }}
                className="shrink-0 btn-primary bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-sm"
              >
                <Download className="w-4 h-4" />
                Download All
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}

export default BinaryManager;
