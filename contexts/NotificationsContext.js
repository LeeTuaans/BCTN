import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { fetchNotifications, getUnreadCount } from "../services/notificationService";
import { useAuth } from "./AuthContext";
import { useRealtime } from "./RealtimeContext";

const NotificationsContext = createContext();

export const NotificationsProvider = ({ children }) => {
  const { user } = useAuth();
  const { setupChannel, cleanupChannel } = useRealtime();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const res = await fetchNotifications(user.id);
    if (res.success) {
      const rows = res.data || [];
      // console.log('[Notifications] fetched rows:', rows.length);
      setNotifications(rows);
    }
    setLoading(false);
  }, [user?.id]);

  const loadUnreadCount = useCallback(async () => {
    if (!user?.id) return;
    const res = await getUnreadCount(user.id);
    if (res.success) {
      setUnreadCount(res.data || 0);
    }
  }, [user?.id]);

  // Handle notification events - Optimistic update to avoid full reload
  const handleNotificationEvent = useCallback(async (payload) => {
    console.log('[Notifications] Event:', payload.eventType);
    
    if (payload.eventType === 'INSERT' && payload.new) {
      // Optimistic insert - add to list immediately
      setNotifications(prev => [payload.new, ...prev]);
      setUnreadCount(prev => prev + 1);
    } else if (payload.eventType === 'UPDATE' && payload.new) {
      // Optimistic update - update in list
      setNotifications(prev => 
        prev.map(n => n.id === payload.new.id ? { ...n, ...payload.new } : n)
      );
      // Recalculate unread if isRead changed
      if (payload.old?.isRead !== payload.new?.isRead) {
        const delta = payload.new.isRead ? -1 : 1;
        setUnreadCount(prev => Math.max(0, prev + delta));
      }
    } else if (payload.eventType === 'DELETE' && payload.old) {
      // Optimistic delete - remove from list
      setNotifications(prev => prev.filter(n => n.id !== payload.old.id));
      if (!payload.old.isRead) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    }
  }, []);

  // ✅ Use ref for handler to avoid recreating channel
  const handleNotificationEventRef = useRef(handleNotificationEvent);
  useEffect(() => {
    handleNotificationEventRef.current = handleNotificationEvent;
  }, [handleNotificationEvent]);

  useEffect(() => {
    if (user?.id) {
      loadNotifications();
      loadUnreadCount();
    }
  }, [user?.id, loadNotifications, loadUnreadCount]);

  // Setup realtime channel for notifications
  useEffect(() => {
    if (!user?.id) return;

    console.log('📬 [Notifications] Setting up realtime channel');

    // Stable handler - sử dụng ref
    const stableHandler = (payload) => {
      if (handleNotificationEventRef.current) {
        handleNotificationEventRef.current(payload);
      }
    };

    setupChannel({
      name: 'notifications',
      table: 'notifications',
      event: '*',
      filter: `receiverId=eq.${user.id}`,
      onChange: stableHandler,
      onInsert: stableHandler,
      onUpdate: stableHandler,
      onDelete: stableHandler,
    });

    // ✅ CLEANUP: Xóa instance nhưng giữ config
    return () => {
      console.log('🧹 [Notifications] Cleaning up channel instance (config preserved)');
      cleanupChannel('notifications');
    };
  }, [user?.id, setupChannel, cleanupChannel]);

  const value = {
    notifications,
    unreadCount,
    loading,
    refresh: loadNotifications,
    refreshUnreadCount: loadUnreadCount,
    setNotifications,
    setUnreadCount,
  };

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if(!context) {
    throw new Error('useNotifications must be used within NotificationsProvider');
  }
  return context;
};