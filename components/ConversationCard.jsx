import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { OnlineDot } from '../hooks/usePresence';
import { getUserPresence } from '../services/chatService';
import Avatar from './Avatar';

const ConversationCard = ({item, currentUserId, presenceMap = {}}) => {
  const router = useRouter();
  const [isOnline, setIsOnline] = useState(false);

  // get other user info
  const otherUser = item.otherUser || {};
  const unreadCount = item.unreadCount || 0;

  // Check online status from presenceMap or fetch
  useEffect(() => {
    const checkOnlineStatus = async () => {
      // Check presenceMap first (from parent)
      const presence = presenceMap[otherUser.id];
      if (presence) {
        setIsOnline(presence.is_online || false);
        return;
      }

      // Fetch if not in map
      if (otherUser.id) {
        const res = await getUserPresence(otherUser.id);
        if (res.success) {
          setIsOnline(res.data?.is_online || false);
        }
      }
    };

    checkOnlineStatus();
  }, [otherUser.id, presenceMap]);

  //Format time
  const formatTime = (timestamp) => {
    if (!timestamp) return '';

    const now = new Date();
    const messageTime = new Date(timestamp);
    const diffMs = now - messageTime;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins}ph`;
    if (diffHours < 24) return `${diffHours}h`;
    if (diffDays === 1) return 'Hôm qua';
    if (diffDays < 7) return `${diffDays} ngày`;

    // Format date
    return messageTime.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
  };

  // Truncate message (rút gọn message hiện thị)
  const truncateMessage = (text, maxLength = 35) => {
    if (!text) return 'Bắt đầu cuộc trò chuyện';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  };

  const handlePress = () => {
    //Navigation to chat detail
    router.push({
      pathname: '/chatDetail',
      params: {
        conversationId: item.id,
        otherUserId: otherUser.id,
        otherUserName: otherUser.name,
        otherUserImage: otherUser.image,
      },
    });
  };

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={handlePress}
      activeOpacity={0.7}
    >
      {/* Avatar with online status */}
      <View style={styles.avatarContainer}>
        <Avatar uri={otherUser.image} size={hp(6.5)} />
        {/* Online indicator - có thể thêm sau */}
        {isOnline && <OnlineDot isOnline={isOnline} size={14} />}
      </View>

      {/* Content */}
      <View style={styles.content}>
        {/* Name + Time */}
        <View style={styles.header}>
          <Text style={styles.name} numberOfLines={1}>
            {otherUser.name || 'Unknown'}
          </Text>
          <Text style={styles.time}>{formatTime(item.last_message_at)}</Text>
        </View>

        {/* Last message + Unread badge */}
        <View style={styles.footer}>
          <Text
            style={[styles.message, unreadCount > 0 && styles.unreadMessage]}
            numberOfLines={1}
          >
            {truncateMessage(item.last_message_content)}
          </Text>

          {/* Unread badge */}
          {unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const arePropsEqual = (prevProps, nextProps) => {
  return (
    prevProps.item?.id === nextProps.item?.id &&
    prevProps.item?.last_message_content === nextProps.item?.last_message_content &&
    prevProps.item?.unreadCount === nextProps.item?.unreadCount &&
    prevProps.item?.last_message_at === nextProps.item?.last_message_at
  );
};

export default React.memo(ConversationCard, arePropsEqual);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(4),
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray + '30',
  },
  avatarContainer: {
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#44b700',
    borderWidth: 2,
    borderColor: 'white',
  },
  content: {
    flex: 1,
    marginLeft: wp(3),
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  name: {
    flex: 1,
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginRight: wp(2),
  },
  time: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  message: {
    flex: 1,
    fontSize: hp(1.75),
    color: theme.colors.textLight,
    marginRight: wp(2),
  },
  unreadMessage: {
    color: theme.colors.textDark,
    fontWeight: theme.fonts.medium,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontSize: hp(1.3),
    fontWeight: theme.fonts.bold,
    color: 'white',
  },
})