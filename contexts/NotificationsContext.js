import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AppState, Platform } from 'react-native';
import { supabase } from "../lib/supabase";
import { fetchNotifications, getUnreadCount } from "../services/notificationService";
import { setupNetworkListener } from '../utils/networkHelper';
import { useAuth } from "./AuthContext";

const NotificationsContext = createContext();

export const NotificationsProvider = ({ children }) => {
  const {user} = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);

  // Load notifications
  const loadNotifications = async () => {
    if (!user?.id) return;
    setLoading(true);
    const res = await fetchNotifications(user.id);
    if(res.success) {
      setNotifications(res.data || []);
    }
    setLoading(false);
  };

  const loadUnreadCount = async () => {
    if (!user?.id) return;
    const res = await getUnreadCount(user.id);
    if(res.success) {
      setUnreadCount(res.data || 0);
    }
  };

  // Cleanup function
  const cleanupChannel = () => {
    if (channelRef.current) {
      console.log('Cleaning up old channel...');
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
  };

  // Setup channel with better error handling
  const setupChannel = () => {
    if (!user?.id) return;
    
    // Clean up any existing channel first
    cleanupChannel();

    console.log('Setting up notification channel...');

    const channel = supabase
      .channel(`notifications_${user.id}_${Date.now()}`) // Unique channel name
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `receiverId=eq.${user.id}`,
        },
        async (payload) => {
          console.log('📨 [Notifications] New notification received:', payload);
          console.log('📱 Platform:', Platform.OS);
          
          // For iOS, always refresh full list
          if (Platform.OS === 'ios') {
            console.log('🍎 iOS: Refreshing full list...');
            await loadNotifications();
            await loadUnreadCount();
          } else {
            console.log('🤖 Android: Fetching new notification details...');
            const {data, error} = await supabase
              .from('notifications')
              .select(`
                *,
                sender:senderId(id, name, image)
              `)
              .eq('id', payload.new.id)
              .single();

            if (!error && data) {
              console.log('✅ [Notifications] Adding new notification to list:', data);
              setNotifications((prev) => {
                // Check duplicate
                const exists = prev.some(n => n.id === data.id);
                if (exists) {
                  console.log('⚠️ [Notifications] Duplicate detected, skipping');
                  return prev;
                }
                return [data, ...prev];
              });
              setUnreadCount((prev) => prev + 1);
            } else {
              console.log('❌ [Notifications] Error fetching notification:', error);
              // Fallback: Refresh full list
              console.log('🔄 [Notifications] Fallback: Refreshing full list...');
              await loadNotifications();
              await loadUnreadCount();
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `receiverId=eq.${user.id}`,
        },
        (payload) => {
          console.log('Notification updated:', payload);
          setNotifications((prev) =>
            prev.map((notif) =>
              notif.id === payload.new.id ? { ...notif, ...payload.new } : notif
            )
          );
          loadUnreadCount();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'notifications',
          filter: `receiverId=eq.${user.id}`,
        },
        (payload) => {
          console.log('Notification deleted:', payload);
          setNotifications((prev) =>
            prev.filter((notif) => notif.id !== payload.old.id)
          );
          loadUnreadCount();
        }
      )
      .subscribe((status, error) => {
        console.log('Channel status:', status);
        if (error) console.log('Channel error:', error);
        
        // Handle errors and reconnect
        if (status === 'CHANNEL_ERROR') {
          console.log('Channel error detected, will reconnect...');
          
          // Clear current channel
          if (channelRef.current) {
            supabase.removeChannel(channelRef.current);
            channelRef.current = null;
          }
          
          // Reconnect after delay
          reconnectTimeoutRef.current = setTimeout(() => {
            console.log('Attempting to reconnect...');
            setupChannel();
          }, 2000);
        } else if (status === 'SUBSCRIBED') {
          console.log('Successfully subscribed to notifications');
        }
      });

    channelRef.current = channel;
    return channel;
  };

  // Initial load
  useEffect(() => {
    if (user?.id) {
      loadNotifications();
      loadUnreadCount();
    }
  }, [user?.id]);

  // Setup realtime subscription
  useEffect(() => {
    if (!user?.id) return;
    
    setupChannel();
    
    return () => {
      cleanupChannel();
    };
  }, [user?.id]);

  // iOS specific: Handle app state changes
  useEffect(() => {
    if (Platform.OS !== 'ios' || !user?.id) return;

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      console.log('App state changed to:', nextAppState);
      
      if (nextAppState === 'active') {
        // App came to foreground
        console.log(' App active, refreshing data and reconnecting...');
        
        // Force reconnect channel
        setupChannel();
        
        // Refresh data
        loadNotifications();
        loadUnreadCount();
      } else if (nextAppState === 'background') {
        // App went to background
        console.log('App backgrounded, cleaning up channel...');
        cleanupChannel();
      }
    });

    return () => subscription?.remove();
  }, [user?.id]);

  // iOS fallback: Periodic refresh
  useEffect(() => {
    if (Platform.OS !== 'ios' || !user?.id) return;

    console.log('Starting iOS periodic refresh...');
    const interval = setInterval(() => {
      loadUnreadCount(); // Light refresh
    }, 10000); // Every 10 seconds

    return () => clearInterval(interval);
  }, [user?.id]);

  useEffect(() => {
    if (Platform.OS === 'ios' && user?.id) {
      const unsubscribe = setupNetworkListener(() => {
        console.log('Network reconnected, reestablishing channel...');
        setupChannel();
        loadNotifications();
        loadUnreadCount();
      });
      
      return () => unsubscribe();
    }
  }, [user?.id]);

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