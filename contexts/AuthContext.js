import { useRouter } from "expo-router";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { AppState, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../constants/theme";
import { supabase } from "../lib/supabase";

const AuthContext = createContext();

export const AuthProvider = ({children}) => {
  const [user, setUser] = useState(null);
  const [banDialog, setBanDialog] = useState(null);
  const [banProcessing, setBanProcessing] = useState(false);
  const router = useRouter();

  const setAuth = authUser => {
    setUser(authUser);
  }

  const setUserData = userData => {
    setUser({...userData});
  }

  const showBanDialog = (info = {}) => {
    // console.log('[Startup] showBanDialog called:', info);
    setBanDialog((prev) => {
      const nextPayload = {
        type: info.type || 'manual_ban',
        reason: info.reason || null,
        warningCount: typeof info.warningCount === 'number' ? info.warningCount : null,
        expiresAt: info.expiresAt || null,
      }

      // console.log('[Startup] Setting banDialog:', nextPayload);

      if (!prev) return nextPayload

      const prevType = prev.type || 'manual_ban'
      if (prevType === 'db_state' && nextPayload.type !== 'db_state') {
        return nextPayload
      }

      return prev
    })
  };

  const dismissBanDialog = async () => {
    if (banProcessing) return;
    setBanProcessing(true);
    try {
      setUser(null);
      await supabase.auth.signOut();
    } catch (error) {
      console.log('Sign out after ban error:', error);
    } finally {
      setBanDialog(null);
      setBanProcessing(false);
      router.replace('/welcome');
    }
  };

  //  Real-time check ban status
useEffect(() => {
  if (!user?.id) return;

  // console.log('[Startup] Setting up ban listener for user:', user.id);

  // 1. Check ban ngay khi mount
  const checkBanStatus = async () => {
    // console.log('[Startup] Checking ban status...');
    
    try {
      const { data, error } = await supabase
        .from('users')
        .select('is_banned, ban_reason, ban_expires_at')
        .eq('id', user.id)
        .maybeSingle();

      // console.log('[Startup] Query result:', { data, error });

      if (error) {
        console.error('[Startup] Check ban error:', error);
        return;
      }

      // User không tồn tại trong database
      if (!data) {
        console.log('[Startup] User not found in database');
        return;
      }

      if (data?.is_banned) {
        // console.log('[Startup] User IS BANNED!');
        // console.log('[Startup] Ban reason:', data.ban_reason);
        // console.log('[Startup] Ban expires:', data.ban_expires_at);
        
        // Check if ban has expired
        if (data.ban_expires_at) {
          const expiryDate = new Date(data.ban_expires_at);
          const now = new Date();
          
          // console.log('[Startup] Expiry date:', expiryDate.toISOString());
          // console.log('[Startup] Current time:', now.toISOString());
          // console.log('[Startup] Is expired?', now > expiryDate);
          
          if (now > expiryDate) {
            await supabase
              .from('users')
              .update({
                is_banned: false,
                banned_at: null,
                banned_by: null,
                ban_reason: null,
                ban_expires_at: null,
                warning_count: 0,
                last_warning_at: null
              })
              .eq('id', user.id);
            // console.log('[Startup] User unbanned successfully');
            return;
          }
        }

        // console.log('[Startup] Showing ban dialog...');
        handleBannedUser({
          reason: data.ban_reason,
          expiresAt: data.ban_expires_at,
        });
      } else {
        console.log('[Startup] User is NOT banned');
      }
    } catch (error) {
      console.error('[Startup] Unexpected error:', error);
    }
  };

  checkBanStatus();

  // 2. Setup real-time listener
  const channel = supabase
    .channel(`user-ban-${user.id}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'users',
        filter: `id=eq.${user.id}`
      },
      (payload) => {
        // console.log('[Realtime] User UPDATE detected!');
        // console.log('[Realtime] Payload:', JSON.stringify(payload.new, null, 2));
        
        if (payload.new.is_banned) {   
          // Check if ban expired
          if (payload.new.ban_expires_at) {
            const expiryDate = new Date(payload.new.ban_expires_at);
            const now = new Date();

            if (now > expiryDate) {
              console.log('[Realtime] Ban already expired, ignoring');
              return;
            }
          }
          handleBannedUser({
            reason: payload.new.ban_reason,
            expiresAt: payload.new.ban_expires_at,
          });
        } else {
          console.log('[Realtime] User is NOT banned (or unbanned)');
        }
      }
    )
    .subscribe((status) => {
      console.log('[Realtime] Subscription status:', status);
    });

  // 3. PERIODIC CHECK (BACKUP) - Every 30 seconds (reduced from 10s)
  // console.log('[Periodic] Starting periodic check (30s interval)...');
  let periodicCheck = null;
  let consecutiveChecks = 0;
  const MAX_CHECKS = 180; // Stop after 90 minutes (30s * 180 = 90min)
  
  const startPeriodicCheck = () => {
    if (periodicCheck) return; // Already running
    
    periodicCheck = setInterval(async () => {
      // Stop after max checks to prevent infinite loop
      if (consecutiveChecks >= MAX_CHECKS) {
        console.log('[Periodic] Reached max checks, stopping...');
        stopPeriodicCheck();
        return;
      }
      
      consecutiveChecks++;
      // console.log('[Periodic] Checking ban status...', consecutiveChecks);
      
      // Early return if user is no longer valid
      if (!user?.id) {
        stopPeriodicCheck();
        return;
      }
      
      try {
        const { data, error } = await supabase
          .from('users')
          .select('is_banned, ban_reason, ban_expires_at')
          .eq('id', user.id)
          .maybeSingle();

      if (error) {
        console.error('[Periodic] Error:', error);     
        return;    
      }

      if (data?.is_banned) {
        // console.log('[Periodic] User IS BANNED!');
        // console.log('[Periodic] Ban reason:', data.ban_reason);
        
        // Check if ban expired
        if (data.ban_expires_at) {
          const expiryDate = new Date(data.ban_expires_at);
          const now = new Date();
          
          if (now > expiryDate) {
            // console.log('[Periodic] Ban expired, auto-unbanning...');
            await supabase
              .from('users')
              .update({
                is_banned: false,
                banned_at: null,
                banned_by: null,
                ban_reason: null,
                ban_expires_at: null,
                warning_count: 0,
                last_warning_at: null
              })
              .eq('id', user.id);
            return;
          }
        }

        // console.log('[Periodic] Showing ban dialog...');
        handleBannedUser({
          reason: data.ban_reason,
          expiresAt: data.ban_expires_at,
        });
      } else {
        // console.log('[Periodic] User is NOT banned');
      }
    } catch (error) {
      console.error('[Periodic] Error:', error);
    }
    }, 30000); //  Changed from 10s to 30s
  };
  
  const stopPeriodicCheck = () => {
    if (periodicCheck) {
      clearInterval(periodicCheck);
      periodicCheck = null;
    }
  };
  
  // Start periodic check initially
  startPeriodicCheck();
  
  // 4. APPSTATE LISTENER - Pause interval when app goes to background
  const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
    if (nextAppState === 'active') {
      // console.log('[AppState] App became active, starting periodic check');
      startPeriodicCheck();
    } else {
      // console.log('[AppState] App went to background, stopping periodic check');
      stopPeriodicCheck();
    }
  });

  return () => {
    // console.log('[Cleanup] Removing ban listener and periodic check');
    supabase.removeChannel(channel);
    stopPeriodicCheck();
    appStateSubscription.remove();
  };
}, [user?.id]);

  // Helper function to handle banned user
  const handleBannedUser = ({ reason, expiresAt, warningCount } = {}) => {
    // console.log(' handleBannedUser called:', { reason, expiresAt, warningCount });
    showBanDialog({ reason, expiresAt, warningCount, type: 'db_state' });
  };

  return (
    <AuthContext.Provider value={{user, setAuth, setUserData, showBanDialog}}>
      {children}
      <BanModal
        visible={!!banDialog}
        info={banDialog}
        onConfirm={dismissBanDialog}
        loading={banProcessing}
      />
    </AuthContext.Provider>
  );
} 

export const useAuth = () => useContext(AuthContext);

const BanModal = ({ visible, info, onConfirm, loading }) => {
  const expiryText = useMemo(() => {
    if (!info?.expiresAt) return null;
    try {
      return new Date(info.expiresAt).toLocaleString('vi-VN');
    } catch (_error) {
      return null;
    }
  }, [info?.expiresAt]);

  const primaryMessage = useMemo(() => {
    const warningCount = info?.warningCount ?? 5
    switch (info?.type) {
      case 'warning_auto_ban':
        return `Bạn đã tích lũy ${warningCount} cảnh báo và tài khoản bị khóa tạm thời.`
      case 'report_ban':
        return 'Tài khoản của bạn đã bị khóa sau khi báo cáo vi phạm từ người dùng khác được xác minh.'
      case 'manual_ban':
        return 'Tài khoản của bạn đã bị khóa bởi quản trị viên.'
      default:
        return 'Tài khoản của bạn đang bị khóa.'
    }
  }, [info?.type, info?.warningCount])

  if (!visible || !info) return null;

  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => {}}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Tài khoản bị khóa</Text>
          <Text style={styles.message}>{primaryMessage}</Text>
          {info.reason && (
            <Text style={styles.reason}>Lý do: {info.reason}</Text>
          )}
          {expiryText && (
            <Text style={styles.expiry}>Mở khóa dự kiến: {expiryText}</Text>
          )}
          <TouchableOpacity
            style={[styles.confirmButton, loading && styles.buttonDisabled]}
            onPress={onConfirm}
            disabled={loading}
            activeOpacity={0.8}
          >
            <Text style={styles.confirmText}>{loading ? 'Đang đăng xuất...' : 'Tôi đã hiểu'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    paddingVertical: 28,
    paddingHorizontal: 22,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    color: theme.colors.text,
    textAlign: 'center',
    lineHeight: 22,
  },
  reason: {
    fontSize: 15,
    color: theme.colors.textLight,
    textAlign: 'center',
  },
  expiry: {
    fontSize: 14,
    color: theme.colors.primary,
    textAlign: 'center',
  },
  confirmButton: {
    marginTop: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  confirmText: {
    textAlign: 'center',
    color: 'white',
    fontWeight: theme.fonts.semibold,
    fontSize: 16,
  },
});