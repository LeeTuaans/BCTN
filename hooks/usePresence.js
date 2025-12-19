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
        const result = await updatePresence(user.id, isOnline);
        if (!result.success) {
          console.warn('[Presence] Update failed:', result.msg);
        }
      } catch (error) {
        console.warn('[Presence] Failed to update presence', error);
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

  // ============================================================================
  // REALTIME CHANNEL - Lắng nghe thay đổi presence từ database
  // ============================================================================
  useEffect(() => {
    if (!user?.id) {
      setPresenceMap({});
      return;
    }

    console.log('[Presence] Setting up realtime channel');
    
    setupChannel({
      name: CHANNEL_NAME,
      table: 'user_presence',
      event: '*',
      onChange: handlePresenceEvent,
    });

    return () => {
      console.log('[Presence] Cleaning up realtime channel');
      cleanupChannel(CHANNEL_NAME);
    };
  }, [user?.id, handlePresenceEvent, setupChannel, cleanupChannel]);

  // ============================================================================
  // ONLINE STATUS SYNC - Sync trạng thái online/offline của user hiện tại
  // ============================================================================
  useEffect(() => {
    if (!user?.id) return;

    let isMounted = true;
    let isSettingOffline = false; // Flag để tránh race condition

    const syncOnlineStatus = async (online) => {
      if (!isMounted) return;
      
      // Nếu đang set offline thì không cho set online
      if (isSettingOffline && online) {
        console.log('[Presence] Blocked online update - cleanup in progress');
        return;
      }
      
      console.log(`[Presence] Setting user ${user.id} to ${online ? 'ONLINE' : 'OFFLINE'}`);
      await setOnlineStatus(online);
    };

    // Set online khi mount
    syncOnlineStatus(true);

    const handleAppStateChange = (nextState) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      // Tránh duplicate events
      if (previousState === nextState) {
        return;
      }

      console.log(`[Presence] AppState: ${previousState} -> ${nextState}`);

      if (nextState === 'active') {
        syncOnlineStatus(true);
      } else if (nextState === 'background' || nextState === 'inactive') {
        syncOnlineStatus(false);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    // Cleanup function - ĐẢM BẢO set offline trước khi unmount
    return () => {
      console.log('[Presence] Cleanup - setting offline');
      isMounted = false;
      isSettingOffline = true;
      subscription.remove();
      
      // Set offline ngay lập tức (sync call để đảm bảo chạy)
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

