import React from 'react';
import clsx from 'clsx';

function PageLoader({ label = 'Loading...', className = '' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        'min-h-full w-full flex items-center justify-center p-8',
        className
      )}
    >
      <div className="page-loader-enter flex flex-col items-center gap-3">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-primary-500/15 dark:bg-primary-400/15 blur-md scale-125"
          />
          <div className="relative w-10 h-10 rounded-full border-[3px] border-gray-200/80 dark:border-gray-700/80">
            <div className="absolute -inset-[3px] rounded-full border-[3px] border-transparent border-t-primary-500 dark:border-t-primary-400 animate-spin" />
          </div>
        </div>
        {label && (
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400 tracking-wide">
            {label}
          </p>
        )}
      </div>
    </div>
  );
}

export default PageLoader;
