import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from '../../assets/icons';
import Avatar from '../../components/Avatar';
import Header from '../../components/Header';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { hp, wp } from '../../helpers/common';
import { supabase } from '../../lib/supabase';

/**
 * Menu Screen
 * 
 * Màn hình menu chính của app
 * Features:
 * - Shortcuts: Profile, Bạn bè
 * - Community: Diễn đàn, Nhóm (placeholder)
 * - Logout button
 */

const Menu = () => {
  const { user, setAuth } = useAuth();
  const router = useRouter();

  /**
   * Handle logout
   */
  const onLogout = async () => {
    setAuth(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert('Đăng xuất', 'Lỗi khi đăng xuất');
    }
  };

  const handleLogout = () => {
    Alert.alert('Xác nhận', 'Bạn có chắc muốn đăng xuất?', [
      {
        text: 'Hủy',
        style: 'cancel',
      },
      {
        text: 'Đăng xuất',
        onPress: () => onLogout(),
        style: 'destructive',
      },
    ]);
  };

  /**
   * Navigate to screen
   */
  const navigateTo = (route) => {
    router.push(route);
  };

 
  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        {/* Header */}
        <Header title="Menu" mb={20} />

        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* User info card */}
          <Pressable 
            style={styles.userCard}
            onPress={() => navigateTo('/profile')}
          >
            <Avatar
              uri={user?.image}
              size={hp(7)}
              rounded={theme.radius.xl}
            />
            <View style={styles.userInfo}>
              <Text style={styles.userName}>{user?.name}</Text>
              <Text style={styles.userEmail}>{user?.email}</Text>
            </View>
            <Icon 
              name="arrowRight" 
              size={hp(2.5)} 
              color={theme.colors.textLight} 
              strokeWidth={2.5}
            />
          </Pressable>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Shortcuts Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Lối tắt</Text>
            
            <MenuItem
              icon="user"
              title="Bạn bè"
              onPress={() => navigateTo('/friendsList')}
            />

            <MenuItem
              icon="users"
              title="Lời mời kết bạn"
              subtitle="Xem và quản lý lời mời"
              onPress={() => navigateTo('/friendRequests')}
            />
            
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Community Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cộng đồng</Text>
            
            <MenuItem
              icon="group"
              title="Diễn đàn"
              subtitle="Thảo luận học tập"
              onPress={() => navigateTo('/forumHome')}
            />
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Account Settings Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cài đặt tài khoản</Text>
            
            <MenuItem
              icon="lock"
              title="Đổi mật khẩu"
              subtitle="Cập nhật mật khẩu của bạn"
              onPress={() => navigateTo('/changePassword')}
            />
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Logout Button */}
          <Pressable 
            style={styles.logoutButton}
            onPress={handleLogout}
          >
            <Icon 
              name="logout" 
              size={hp(2.5)} 
              color={theme.colors.rose} 
              strokeWidth={2.5}
            />
            <Text style={styles.logoutText}>Đăng xuất</Text>
          </Pressable>

          {/* Bottom spacing */}
          <View style={{ height: hp(10) }} />
        </ScrollView>
      </View>
    </ScreenWrapper>
  );
};

/**
 * MenuItem Component
 */
const MenuItem = ({ icon, title, subtitle, onPress, isPlaceholder = false }) => {
  return (
    <Pressable 
      style={styles.menuItem}
      onPress={onPress}
      android_ripple={{ color: theme.colors.gray }}
    >
      <View style={styles.menuItemLeft}>
        <View style={[
          styles.iconContainer,
          isPlaceholder && styles.iconContainerPlaceholder
        ]}>
          <Icon 
            name={icon} 
            size={hp(2.5)} 
            color={isPlaceholder ? theme.colors.textLight : theme.colors.primary} 
            strokeWidth={2.5}
          />
        </View>
        <View style={styles.menuItemText}>
          <Text style={styles.menuItemTitle}>{title}</Text>
          {subtitle && (
            <Text style={styles.menuItemSubtitle}>{subtitle}</Text>
          )}
        </View>
      </View>
      <Icon 
        name="arrowRight" 
        size={hp(2.5)} 
        color={theme.colors.textLight} 
        strokeWidth={2}
      />
    </Pressable>
  );
};

export default Menu;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  scrollContent: {
    paddingBottom: hp(2),
  },
  // User card
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray,
    padding: wp(4),
    borderRadius: theme.radius.xl,
    gap: 12,
    marginBottom: hp(2),
  },
  userInfo: {
    flex: 1,
    gap: 4,
  },
  userName: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  userEmail: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
  },
  // Sections
  section: {
    marginBottom: hp(2),
  },
  sectionTitle: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
    marginBottom: hp(1.5),
    marginLeft: wp(1),
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.gray,
    marginVertical: hp(2),
  },
  // Menu items
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(2),
    borderRadius: theme.radius.md,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  iconContainer: {
    width: hp(5),
    height: hp(5),
    borderRadius: hp(2.5),
    backgroundColor: theme.colors.primary + '20', // 20% opacity
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconContainerPlaceholder: {
    backgroundColor: theme.colors.gray,
  },
  menuItemText: {
    flex: 1,
    gap: 2,
  },
  menuItemTitle: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },
  menuItemSubtitle: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },
  // Logout button
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'white',
    borderWidth: 1.5,
    borderColor: theme.colors.rose,
    paddingVertical: hp(1.8),
    borderRadius: theme.radius.xl,
    marginTop: hp(2),
  },
  logoutText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.rose,
  },
});