import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import Avatar from './Avatar';

const GroupCard = ({ group, onPress }) => {
  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={onPress}
      activeOpacity={0.7}
    >
      {/* Group Avatar - Dùng icon group nếu không có image */}
      {group?.image ? (
        <Avatar
          uri={group.image}
          size={hp(6)}
          rounded={theme.radius.md}
        />
      ) : (
        <View style={styles.groupIconContainer}>
          <Icon name="user" size={hp(3)} color={theme.colors.primary} strokeWidth={2} />
        </View>
      )}

      {/* Group Info */}
      <View style={styles.info}>
        {/* Group Name */}
        <Text style={styles.name} numberOfLines={1}>
          {group?.name}
        </Text>

        {/* Member Count */}
        <View style={styles.detailsRow}>
          <Icon name="user" size={hp(1.6)} color={theme.colors.textLight} strokeWidth={2} />
          <Text style={styles.memberCount}>
            {group?.memberCount || 0} thành viên
          </Text>
        </View>

        {/* Description (optional) */}
        {group?.description && (
          <Text style={styles.description} numberOfLines={1}>
            {group.description}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
};

export default GroupCard;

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
  groupIconContainer: {
    width: hp(6),
    height: hp(6),
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.gray,
    justifyContent: 'center',
    alignItems: 'center',
  },
  info: {
    flex: 1,
    marginLeft: wp(3),
    justifyContent: 'center',
  },
  name: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginBottom: hp(0.3),
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1),
    marginBottom: hp(0.3),
  },
  memberCount: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  description: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
  },
});