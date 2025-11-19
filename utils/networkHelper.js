import NetInfo from '@react-native-community/netinfo';

export const setupNetworkListener = (onReconnect) => {
  const unsubscribe = NetInfo.addEventListener(state => {
    console.log('Network state:', state.isConnected ? 'Connected' : 'Disconnected');
    
    if (state.isConnected && state.isInternetReachable) {
      onReconnect();
    }
  });
  
  return unsubscribe;
};