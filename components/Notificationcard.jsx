import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import Avatar from './Avatar';


const NotificationCard = ({ item, onPress, onDelete }) => {
  const router = useRouter();
  
  const formatNotificationTime = (createdAt) => {
    const now = new Date();
    
    // FIX: Thêm 'Z' vào cuối để JavaScript hiểu đây là UTC time
    // (vì Supabase thực tế đang lưu UTC nhưng không có 'Z' suffix)
    const notifTime = new Date(createdAt + 'Z');
    
    const diffMs = now - notifTime;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
  
    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    if (diffDays < 7) return `${diffDays} ngày trước`;
    
    return notifTime.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  const createdAt = formatNotificationTime(item?.created_at);

  // Parse data from JSON string
  let notificationData = {};
  try {
    notificationData = JSON.parse(item?.data || '{}');
  } catch (error) {
    console.log('Error parsing notification data:', error);
  }

  // Get notification icon and color based on type
  const getNotificationStyle = () => {
    const title = item?.title?.toLowerCase() || '';
    const type = item?.type;
    const reportStatus = notificationData?.status;

    if (type === 'content_removed' || reportStatus === 'removed') {
      return {
        icon: 'delete',
        color: theme.colors.rose,
        bgColor: theme.colors.rose + '15',
      };
    }

    if (type === 'report_resolved' || reportStatus === 'resolved') {
      return {
        icon: 'check',
        color: '#10b981',
        bgColor: '#10b98115',
      };
    }

    if (type === 'report_rejected' || reportStatus === 'rejected' || notificationData?.reportId) {
      return {
        icon: 'flag',
        color: '#6B7280',
        bgColor: '#6B728015',
      };
    }
    
    if (title.includes('mention')) {
      return {
        icon: 'comment',
        color: theme.colors.primary,
        bgColor: theme.colors.primary + '15',
      };
    }
    if (title.includes('comment')) {
      return {
        icon: 'comment',
        color: '#10b981',
        bgColor: '#10b98115',
      };
    }
    if (title.includes('like')) {
      return {
        icon: 'heart',
        color: theme.colors.rose,
        bgColor: theme.colors.rose + '15',
      };
    }
    if (title.includes('chia sẻ') || title.includes('share')) {
      return {
        icon: 'share',
        color: '#3b82f6',
        bgColor: '#3b82f615',
      };
    }
    if (title.includes('friend')) {
      return {
        icon: 'user',
        color: '#8b5cf6',
        bgColor: '#8b5cf615',
      };
    }
    return {
      icon: 'notification',
      color: theme.colors.textLight,
      bgColor: theme.colors.gray + '40',
    };
  };

  const notifStyle = getNotificationStyle();

  const handlePress = () => {
    if (onPress) {
      onPress(item);
    } else {
      // Default navigation based on data
      if (notificationData.postId) {
        router.push(`/postDetails?postId=${notificationData.postId}`);
      } else if (notificationData.userId) {
        router.push(`/userProfile?userId=${notificationData.userId}`);
      }
    }
  };

  return (
    <TouchableOpacity
      style={[styles.container, !item.isRead && styles.unread]}
      onPress={handlePress}
      activeOpacity={0.7}
    >
      {/* Unread indicator */}
      {!item.isRead && <View style={styles.unreadDot} />}

      {/* Avatar */}
      <Avatar uri={item?.sender?.image} style={styles.avatar} />

      {/* Content */}
      <View style={styles.content}>
        <Text style={styles.text}>
          <Text style={styles.senderName}>{item?.sender?.name}</Text>
          {' '}
          <Text style={styles.title}>{item?.title}</Text>
        </Text>
        <Text style={styles.time}>{createdAt}</Text>
      </View>

      {/* Icon */}
      <View style={[styles.iconContainer, { backgroundColor: notifStyle.bgColor }]}>
        <Icon name={notifStyle.icon} size={18} color={notifStyle.color} />
      </View>

      {/* Delete button */}
      {onDelete && (
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => onDelete(item.id)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="close" size={16} color={theme.colors.textLight} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
};

const arePropsEqual = (prevProps, nextProps) => {
  return (
    prevProps.item?.id === nextProps.item?.id &&
    prevProps.item?.read === nextProps.item?.read &&
    prevProps.item?.created_at === nextProps.item?.created_at
  );
};

export default React.memo(NotificationCard, arePropsEqual);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: wp(4),
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray + '40',
    gap: 12,
  },
  unread: {
    backgroundColor: theme.colors.primary + '08',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
    position: 'absolute',
    left: wp(2),
    top: '50%',
    marginTop: -4,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  text: {
    fontSize: hp(1.75),
    color: theme.colors.textDark,
    lineHeight: hp(2.3),
  },
  senderName: {
    fontWeight: '600',
    color: theme.colors.textDark,
  },
  title: {
    color: theme.colors.text,
  },
  time: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButton: {
    padding: 4,
  },
});