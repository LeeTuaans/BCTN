import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { getBatchPresence, getUserPresence, updatePresence } from '../services/chatService';

const CHANNEL_NAME = 'user_presence';

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Format last seen timestamp to human-readable format
 */
export const formatLastSeen = (lastSeen) => {
  if (!lastSeen) return 'không rõ';

  const now = new Date();
  const lastSeenDate = new Date(lastSeen);
  const diffInSeconds = Math.floor((now - lastSeenDate) / 1000);

  if (diffInSeconds < 60) return 'vừa xong';
  if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes} phút trước`;
  }
  if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours} giờ trước`;
  }
  
  const days = Math.floor(diffInSeconds / 86400);
  return `${days} ngày trước`;
};

/**
 * Online indicator dot component
 */
export const OnlineDot = ({ isOnline, size = 10, style }) => {
  if (!isOnline) return null;

  return (
    <View
      style={[
        styles.onlineDot,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
        style,
      ]}
    />
  );
};

const usePresence = () => {
  const { user } = useAuth();
  const { setupChannel, cleanupChannel } = useRealtime();
  const [presenceMap, setPresenceMap] = useState({});
  const appStateRef = useRef(AppState.currentState);

  const setOnlineStatus = useCallback(
    async (isOnline) => {
      if (!user?.id) return;

      try {
        await updatePresence(user.id, isOnline);
      } catch (error) {
        console.warn('Failed to update presence', error);
      }
    },
    [user?.id]
  );

  const getPresence = useCallback(
    async (userId) => {
      if (!userId) return null;

      if (presenceMap[userId]) {
        return presenceMap[userId];
      }

      const result = await getUserPresence(userId);
      if (result.success) {
        setPresenceMap((prev) => ({
          ...prev,
          [userId]: result.data,
        }));
        return result.data;
      }

      return null;
    },
    [presenceMap]
  );

  const getBatchPresenceStatus = useCallback(async (userIds) => {
    if (!userIds || userIds.length === 0) return;

    const result = await getBatchPresence(userIds);
    if (result.success) {
      setPresenceMap((prev) => ({
        ...prev,
        ...result.data,
      }));
    }
  }, []);

  const handlePresenceEvent = useCallback((payload) => {
    const presence = payload?.new || payload?.old;
    const userId = presence?.user_id;

    if (!userId) return;

    if (payload.eventType === 'DELETE') {
      setPresenceMap((prev) => {
        if (!prev[userId]) return prev;
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      return;
    }

    setPresenceMap((prev) => ({
      ...prev,
      [userId]: payload.new,
    }));
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setPresenceMap({});
      return;
    }

    setupChannel({
      name: CHANNEL_NAME,
      table: 'user_presence',
      event: '*',
      onChange: handlePresenceEvent,
    });

    return () => {
      cleanupChannel(CHANNEL_NAME);
    };
  }, [user?.id, handlePresenceEvent, setupChannel, cleanupChannel]);

  useEffect(() => {
    if (!user?.id) return;

    let isMounted = true;

    const syncOnlineStatus = async (online) => {
      if (!isMounted) return;
      await setOnlineStatus(online);
    };

    syncOnlineStatus(true);

    const handleAppStateChange = (nextState) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      if (previousState === nextState) {
        return;
      }

      if (nextState === 'active') {
        syncOnlineStatus(true);
      } else if (nextState === 'background' || nextState === 'inactive') {
        syncOnlineStatus(false);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      isMounted = false;
      subscription.remove();
      setOnlineStatus(false);
    };
  }, [user?.id, setOnlineStatus]);

  return {
    presenceMap,
    setOnlineStatus,
    getPresence,
    getBatchPresence: getBatchPresenceStatus,
  };
};

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  onlineDot: {
    position: 'absolute',
    backgroundColor: '#44b700',
    borderWidth: 2,
    borderColor: 'white',
  },
});

export default usePresence;

