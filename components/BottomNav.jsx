import { usePathname, useRouter } from 'expo-router'
import React, { useCallback, useEffect, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { homeHandlers } from '../app/(main)/home'
import Icon from '../assets/icons'
import { theme } from '../constants/theme'
import { useNotifications } from '../contexts/NotificationsContext'
import { hp, throttle } from '../helpers/common'
import Badge from './Badge'

const BottomNav = () => {
  const router = useRouter()
  const pathname = usePathname();
  const {unreadCount} = useNotifications();
  const isMountedRef = useRef(true);
  
  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Safe navigation helper
  const safeNavigate = useCallback((path) => {
    if (!isMountedRef.current) {
      console.warn(`[BottomNav] Unmounted, skip to ${path}`);
      return;
    }
    
    if (!router || typeof router.push !== 'function') {
      console.error('[BottomNav] Router unavailable');
      return;
    }
    
    try {
      router.push(path);
    } catch (error) {
      console.error(`[BottomNav] Navigation error:`, error);
    }
  }, [router]);

  // ✅ Handle home button press
  const handleHomeButtonPress = useCallback(() => {
    if (!isMountedRef.current) return;
    
    if (pathname === '/home') {
      // Already on home → scroll to top + refresh
      if (homeHandlers.handleHomePress) {
        homeHandlers.handleHomePress();
      }
    } else {
      // Navigate to home
      safeNavigate('/home');
    }
  }, [pathname, safeNavigate]);

  // Throttled navigation functions
  const throttledHomeNav = useRef(null);
  const throttledNotificationNav = useRef(null);
  const throttledNewPostNav = useRef(null);
  const throttledForumNav = useRef(null);
  const throttledMenuNav = useRef(null);

  useEffect(() => {
    throttledHomeNav.current = throttle(handleHomeButtonPress, 500);
    throttledNotificationNav.current = throttle(() => safeNavigate('/notifications'), 500);
    throttledNewPostNav.current = throttle(() => safeNavigate('/newPost'), 500);
    throttledForumNav.current = throttle(() => safeNavigate('/forumHome'), 500);
    throttledMenuNav.current = throttle(() => safeNavigate('/menu'), 500);
  }, [handleHomeButtonPress, safeNavigate]);

  return (
    <View style={styles.bottomNav}>
      {/* Tab 1: Home */}
      <Pressable
        style={styles.tabItem}
        onPress={() => throttledHomeNav.current?.()}
      >
        <Icon
          name="home"
          size={hp(3.2)}
          strokeWidth={pathname === '/home' ? 3.5 : 2}
          color={pathname === '/home' ? theme.colors.textDark : theme.colors.text}
        />
      </Pressable>

      {/* Tab 2: Notifications */}
      <Pressable
        style={styles.tabItem}
        onPress={() => throttledNotificationNav.current?.()}
      >
        <View style={styles.iconWrapper}>
          <Icon
            name="notification"
            size={hp(3.2)}
            strokeWidth={pathname === '/notifications' ? 3.5 : 2}
            color={pathname === '/notifications' ? theme.colors.textDark : theme.colors.text}
          />
          <Badge count={unreadCount} style={styles.badge} />
        </View>
      </Pressable>

      {/* Tab 3: New Post */}
      <Pressable
        style={styles.tabItem}
        onPress={() => throttledNewPostNav.current?.()}
      >
        <Icon
          name="plus"
          size={hp(3.2)}
          strokeWidth={pathname === '/newPost' ? 3.5 : 2}
          color={pathname === '/newPost' ? theme.colors.textDark : theme.colors.text}
        />
      </Pressable>

      {/* Tab 4: group */}
      <Pressable
        style={styles.tabItem}
        onPress={() => throttledForumNav.current?.()}
      >
        <Icon
          name="group"
          size={hp(3.2)}
          strokeWidth={pathname === '/forumHome' ? 3.5 : 2}
          color={pathname === '/forumHome' ? theme.colors.textDark : theme.colors.text}
        />
      </Pressable>
      <Pressable
        style={styles.tabItem}
        onPress={() => throttledMenuNav.current?.()}
      >
        <Icon
          name="menu"
          size={hp(3.2)}
          strokeWidth={pathname === '/menu' ? 3.5 : 2}
          color={pathname === '/menu' ? theme.colors.textDark : theme.colors.text}
        />
      </Pressable>
    </View>
  )
}

export default BottomNav

const styles = StyleSheet.create({
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    width: '100%',
    height: hp(9),
    paddingTop: hp(0.5),
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 8,
  },
  tabItem: {
    justifyContent: 'flex-start', // move icon to top of tab
    alignItems: 'center',
    paddingTop: hp(0.5),
    paddingHorizontal: hp(1),
    minWidth: hp(8),
  },
  iconWrapper: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
  },
})