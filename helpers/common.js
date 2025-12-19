import { Dimensions } from "react-native";

const {width: deviceWidth, height: deviceHeight} = Dimensions.get('window');

export const hp = percentage => {
  return (percentage * deviceHeight) / 100;
}
export const wp = percentage => {
  return (percentage * deviceWidth) / 100;
}

/**
 * Throttle function - prevents function from being called too frequently
 * Use for navigation to prevent rapid screen switches
 */
export const throttle = (func, limit) => {
  let inThrottle = false;
  let lastCall = null;
  
  return function(...args) {
    if (!inThrottle) {
      try {
        func.apply(this, args);
        lastCall = Date.now();
        inThrottle = true;
        
        setTimeout(() => {
          inThrottle = false;
        }, limit);
      } catch (error) {
        console.error('[Throttle] Error:', error);
        inThrottle = false;
      }
    }
  };
};

/**
 * Debounce function - delays function execution until after wait time
 * Use for search inputs, scroll events
 */
export const debounce = (func, wait) => {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
};