import React from 'react';
import {
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Archive,
  RotateCw,
} from 'lucide-react';
import clsx from 'clsx';

export const ACTIVE_DOWNLOAD_STATUSES = new Set(['starting', 'downloading', 'extracting', 'installing']);

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatSpeed(bytesPerSecond) {
  if (!bytesPerSecond || bytesPerSecond <= 0) return null;
  return `${formatBytes(bytesPerSecond)}/s`;
}

export function formatEta(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 60) return `${Math.ceil(seconds)}s left`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s left` : `${mins}m left`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m left` : `${hours}h left`;
}

export function isDownloadActive(progressEntry) {
  return Boolean(progressEntry && ACTIVE_DOWNLOAD_STATUSES.has(progressEntry.status));
}

function CancelIconButton({ onClick, title = 'Cancel download', size = 'md' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'shrink-0 inline-flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800/70 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors',
        size === 'sm' ? 'w-6 h-6' : 'w-7 h-7'
      )}
      title={title}
      aria-label={title}
    >
      <X className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5'} />
    </button>
  );
}

/**
 * Inline download progress control rendered inside VersionRow and SimpleRow.
 */
export function BinaryDownloadProgress({
  progress,
  onCancel,
  onDismiss,
  onRetry,
  manualUrl,
  onOpenManual,
}) {
  if (!progress) return null;

  const pct = Math.max(0, Math.min(100, Math.round(progress.progress || 0)));

  switch (progress.status) {
    case 'starting':
      return (
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary-50/80 dark:bg-primary-950/40 border border-primary-200/70 dark:border-primary-800/50 text-primary-700 dark:text-primary-300 text-xs font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Connecting...</span>
          </div>
          {onCancel && <CancelIconButton onClick={onCancel} />}
        </div>
      );

    case 'downloading': {
      const speedLabel = formatSpeed(progress.speed);
      const etaLabel = formatEta(progress.eta);
      const hasTotal = progress.total > 0;
      const sizeLabel = hasTotal
        ? `${formatBytes(progress.downloaded)} / ${formatBytes(progress.total)}`
        : progress.downloaded > 0
          ? formatBytes(progress.downloaded)
          : null;

      return (
        <div className="flex items-center gap-2.5">
          <div className="w-56 sm:w-64 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800/90 border border-gray-200/90 dark:border-gray-700/80 shadow-2xs">
            {/* Top row: status/speed on left, percentage on right */}
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-pulse shrink-0" />
                <span className="text-[11px] font-medium text-gray-700 dark:text-gray-200 truncate">
                  {speedLabel || 'Downloading'}
                </span>
                {etaLabel && (
                  <span className="text-[11px] text-gray-400 dark:text-gray-500 tabular-nums truncate">
                    · {etaLabel}
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold font-mono tabular-nums text-primary-600 dark:text-primary-400 shrink-0">
                {pct}%
              </span>
            </div>

            {/* Progress bar */}
            <div
              className="w-full h-1.5 bg-gray-100 dark:bg-gray-700/80 rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={clsx(
                  'h-full rounded-full bg-gradient-to-r from-primary-500 to-primary-600 transition-all duration-300 ease-out',
                  pct > 0 && pct < 100 && 'download-progress-shimmer'
                )}
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* Bottom row: transferred / total size */}
            {sizeLabel && (
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-gray-500 dark:text-gray-400">
                <span>{sizeLabel}</span>
                {!speedLabel && <span className="font-sans text-[10px] text-gray-400">Downloading</span>}
              </div>
            )}
          </div>

          {onCancel && <CancelIconButton onClick={onCancel} />}
        </div>
      );
    }

    case 'extracting':
    case 'installing': {
      const isInstalling = progress.status === 'installing';
      const label = progress.message || (isInstalling ? 'Installing...' : 'Extracting archive...');
      const hasPercent = pct > 0;

      return (
        <div className="flex items-center gap-2.5">
          <div className="w-56 sm:w-64 px-3 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 min-w-0 text-amber-700 dark:text-amber-300">
                {isInstalling ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Archive className="w-3.5 h-3.5 animate-pulse shrink-0" />
                )}
                <span className="text-[11px] font-medium truncate">{label}</span>
              </div>
              {hasPercent && (
                <span className="text-xs font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                  {pct}%
                </span>
              )}
            </div>
            <div className="w-full h-1.5 bg-amber-200/60 dark:bg-amber-900/50 rounded-full overflow-hidden">
              {hasPercent ? (
                <div
                  className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300 ease-out download-progress-shimmer"
                  style={{ width: `${pct}%` }}
                />
              ) : (
                <div className="h-full rounded-full bg-amber-500 dark:bg-amber-400 download-progress-indeterminate" />
              )}
            </div>
          </div>
          {onCancel && <CancelIconButton onClick={onCancel} />}
        </div>
      );
    }

    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-green-50 dark:bg-green-900/25 text-green-700 dark:text-green-400 border border-green-200/80 dark:border-green-800/60">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Installed
        </span>
      );

    case 'error':
      return (
        <div className="flex items-center gap-2 max-w-md">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50/80 dark:bg-red-950/30 border border-red-200/80 dark:border-red-800/60 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-red-700 dark:text-red-300">Download Failed</span>
                {manualUrl && onOpenManual && (
                  <button
                    type="button"
                    onClick={onOpenManual}
                    className="text-[11px] text-primary-600 dark:text-primary-400 hover:underline inline-flex items-center gap-0.5 shrink-0"
                    title="Download manually"
                  >
                    <ExternalLink className="w-3 h-3" /> Manual
                  </button>
                )}
              </div>
              {progress.error && (
                <p
                  className="text-[11px] text-red-600/80 dark:text-red-400/80 truncate max-w-[220px]"
                  title={progress.error}
                >
                  {progress.error}
                </p>
              )}
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-primary-300 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
              title="Retry download"
            >
              <RotateCw className="w-3 h-3" />
              Retry
            </button>
          )}
          {onDismiss && (
            <CancelIconButton onClick={onDismiss} title="Dismiss" />
          )}
        </div>
      );

    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 border border-orange-200/80 dark:border-orange-800/60">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Cancelled
        </span>
      );

    default:
      return null;
  }
}

export default BinaryDownloadProgress;
