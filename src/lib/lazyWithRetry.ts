import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RETRY_DELAYS_MS = [350, 900];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Wraps React.lazy dynamic imports with automatic retries so brief dev-server
 * restarts or transient network blips recover cleanly instead of crashing.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (attempt < RETRY_DELAYS_MS.length) {
          await wait(RETRY_DELAYS_MS[attempt]);
        }
      }
    }
    throw lastError;
  });
}
