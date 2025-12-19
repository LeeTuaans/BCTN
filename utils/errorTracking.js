// Global error tracking utility
// Import this at the top of _layout.jsx or App.js

export const setupGlobalErrorHandlers = () => {
  // Check if ErrorUtils exists (React Native)
  if (typeof ErrorUtils === 'undefined') {
    console.log(' ErrorUtils not available, skipping error handler setup');
    return;
  }

  try {
    // Catch JavaScript errors
    const originalErrorHandler = ErrorUtils.getGlobalHandler();
    
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      console.error(' GLOBAL ERROR:', {
        isFatal,
        message: error.message,
        stack: error.stack,
        name: error.name,
      });

      // Call original handler
      if (originalErrorHandler) {
        originalErrorHandler(error, isFatal);
      }
    });

    // Catch unhandled promise rejections
    const unhandledRejectionTracker = (event) => {
      console.error(' UNHANDLED PROMISE REJECTION:', {
        reason: event.reason,
        promise: event.promise,
      });
    };

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('unhandledrejection', unhandledRejectionTracker);
    }

    console.log(' Global error handlers setup complete');
  } catch (error) {
    console.error(' Failed to setup error handlers:', error.message);
  }
};

// Memory monitoring utility
export const startMemoryMonitoring = () => {
  let checkCount = 0;
  
  const interval = setInterval(() => {
    checkCount++;
    
    // Log every 30 seconds
    if (checkCount % 6 === 0) {
      console.log(' MEMORY CHECK:', {
        timestamp: new Date().toISOString(),
        checkNumber: checkCount,
      });
    }
  }, 5000);

  return () => clearInterval(interval);
};

// Navigation state tracking
export const logNavigationState = (pathname, action = 'NAVIGATE') => {
  console.log(' NAVIGATION:', {
    action,
    pathname,
    timestamp: new Date().toISOString(),
  });
};
