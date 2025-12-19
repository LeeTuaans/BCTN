/**
 * Memory management utilities
 */

/**
 * Request garbage collection (best effort)
 * Note: JS engines decide when to actually run GC
 */
export const requestGarbageCollection = () => {
  if (global.gc) {
    try {
      global.gc();
      // console.log(' Manual GC requested');
    } catch (e) {
      console.warn(' Manual GC failed:', e.message);
    }
  }
};

/**
 * Clear large objects from memory
 */
export const clearMemory = () => {
  // Clear caches
  if (global.__turboModuleProxy) {
    // Clear any cached data
  }
  
};

/**
 * Monitor memory usage (development only)
 */
export const logMemoryUsage = () => {
  const isDev = typeof __DEV__ !== 'undefined' && __DEV__;
  if (isDev && global.performance && global.performance.memory) {
    const memory = global.performance.memory;
    // Only log if memory usage is high (> 200MB)
    const usedMB = memory.usedJSHeapSize / 1048576;
    if (usedMB > 200) {
      console.warn('⚠️ High Memory:', {
        used: `${usedMB.toFixed(2)} MB`,
        limit: `${(memory.jsHeapSizeLimit / 1048576).toFixed(2)} MB`,
      });
    }
  }
};
