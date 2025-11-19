import { usePathname, useRouter } from 'expo-router'
import React from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { homeHandlers } from '../app/(main)/home'
import Icon from '../assets/icons'
import { theme } from '../constants/theme'
import { useNotifications } from '../contexts/NotificationsContext'
import { hp } from '../helpers/common'
import Badge from './Badge'

const BottomNav = () => {
  const router = useRouter()
  const pathname = usePathname();
  const {unreadCount} = useNotifications();

  // ✅ Handle home button press
  const handleHomeButtonPress = () => {
    if (pathname === '/home') {
      // Already on home → scroll to top + refresh
      if (homeHandlers.handleHomePress) {
        homeHandlers.handleHomePress();
      }
    } else {
      // Not on home → navigate
      router.push('/home');
    }
  };

  return (
    <View style={styles.bottomNav}>
      {/* Tab 1: Home */}
      <Pressable
        style={styles.tabItem}
        onPress={handleHomeButtonPress}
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
        onPress={() => router.push('/notifications')}
      >
        <Icon
          name="notification"
          size={hp(3.2)}
          strokeWidth={pathname === '/notifications' ? 3.5 : 2}
          color={pathname === '/notifications' ? theme.colors.textDark : theme.colors.text}
        />
        {/* <Badge count={unreadCount} /> */}
        <Badge count={unreadCount} style={styles.badge} />
      </Pressable>

      {/* Tab 3: New Post */}
      <Pressable
        style={styles.tabItem}
        onPress={() => router.push('/newPost')}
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
        onPress={() => router.push('/profile')}
      >
        <Icon
          name="group"
          size={hp(3.2)}
          strokeWidth={pathname === '/profile' ? 3.5 : 2}
          color={pathname === '/profile' ? theme.colors.textDark : theme.colors.text}
        />
      </Pressable>
      <Pressable
        style={styles.tabItem}
        onPress={() => router.push('/menu')}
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
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    zIndex: 10,
  },
})