import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import Avatar from './Avatar';

const UserCard = ({ user, onPress }) => {
  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={onPress}
      activeOpacity={0.7}
    >
      {/* Avatar */}
      <Avatar
        uri={user?.image}
        size={hp(6)}
        rounded={theme.radius.md}
      />

      {/* User Info */}
      <View style={styles.info}>
        {/* Name + Badge */}
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {user?.name}
          </Text>
          {/* Badge "Bạn bè" - Chỉ hiện khi isFriend = true */}
          {user?.isFriend && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Bạn bè</Text>
            </View>
          )}
        </View>

        {/* Department + Address */}
        <View style={styles.detailsRow}>
          {user?.department && (
            <>
              <Text style={styles.detail} numberOfLines={1}>
                {user.department}
              </Text>
              {user?.address && <Text style={styles.separator}>•</Text>}
            </>
          )}
          {user?.address && (
            <Text style={styles.detail} numberOfLines={1}>
              {user.address}
            </Text>
          )}
        </View>

        {/* Mutual Friends Count */}
        {user?.mutualFriendsCount !== undefined && (
          <Text style={styles.mutualFriends}>
            {user.mutualFriendsCount === 0 
              ? 'Chưa có bạn chung' 
              : `${user.mutualFriendsCount} bạn chung`
            }
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
};

export default UserCard;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(3),
    backgroundColor: 'white',
    borderRadius: theme.radius.md,
    marginBottom: hp(1),
    // Shadow nhẹ
    shadowColor: theme.colors.dark,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  info: {
    flex: 1,
    marginLeft: wp(3),
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: hp(0.3),
  },
  name: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    flex: 1,
  },
  badge: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: wp(2),
    paddingVertical: hp(0.3),
    borderRadius: theme.radius.sm,
  },
  badgeText: {
    fontSize: hp(1.3),
    color: 'white',
    fontWeight: theme.fonts.medium,
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.5),
    marginBottom: hp(0.3),
  },
  detail: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    flex: 1,
  },
  separator: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  mutualFriends: {
    fontSize: hp(1.5),
    color: theme.colors.primary,
    fontWeight: theme.fonts.medium,
  },
});