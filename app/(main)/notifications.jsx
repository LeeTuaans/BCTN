import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "../../assets/icons";
import Loading from "../../components/Loading";
import NotificationCard from "../../components/Notificationcard";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationsContext";
import { hp, wp } from "../../helpers/common";
import {
  deleteAllNotifications,
  deleteNotification,
  markAllAsRead,
  markAsRead,
} from "../../services/notificationService";

const REPORT_NOTIFICATION_TYPES = ['report_resolved', 'report_rejected', 'content_removed'];
const WARNING_NOTIFICATION_TYPES = ['warning_issued', 'warning_auto_ban'];
const Notifications = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, unreadCount, loading, refresh, refreshUnreadCount, setNotifications, setUnreadCount } =
    useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const {user} = useAuth();

  // Reload when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      if (user?.id) {
        refresh();
        refreshUnreadCount();
      }
    }, [user?.id, refresh, refreshUnreadCount])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    await refreshUnreadCount();
    setRefreshing(false);
  };

  const handleNotificationPress = async (item) => {
  // Force update local state TRƯỚC
  setNotifications(prev =>
    prev.map(n =>
      n.id === item.id ? { ...n, isRead: true } : n
    )
  );
  
  // Update unread count locally nếu chưa đọc
  if (!item.isRead) {
    setUnreadCount(prev => Math.max(0, prev - 1));
  }
  
  // Sau đó mới call API
  if (!item.isRead) {
    const res = await markAsRead(item.id);
    if (!res.success) {
      // Rollback nếu fail
      setNotifications(prev =>
        prev.map(n =>
          n.id === item.id ? { ...n, isRead: false } : n
        )
      );
      setUnreadCount(prev => prev + 1);
    }
  }



    try {
      const data = JSON.parse(item.data || '{}');
      const notificationType = data.type || item.type;

      console.log('Parsed data:', data);

      const isReportNotification = REPORT_NOTIFICATION_TYPES.includes(item.type) || !!data.reportId;

      if (isReportNotification) {
        const reportId = data.reportId || data.id || data.report?.id;
        if (!reportId) {
          Alert.alert('Không thể mở báo cáo', 'Thiếu mã báo cáo trong thông báo này.');
          return;
        }

        router.push({
          pathname: '/report-resolution/[reportId]',
          params: {
            reportId: String(reportId),
            notificationData: encodeURIComponent(item.data || '{}'),
          },
        });
        return;
      }

      if (notificationType === 'question_rejected') {
        const questionId = data.questionId;
        if (!questionId) {
          Alert.alert('Không thể mở chi tiết', 'Thiếu ID câu hỏi trong thông báo này.');
          return;
        }

        router.push({
          pathname: '/question-rejection/[questionId]',
          params: {
            questionId: String(questionId),
            notificationData: encodeURIComponent(item.data || '{}'),
          },
        });
        return;
      }

      if (WARNING_NOTIFICATION_TYPES.includes(notificationType)) {
        const warningId = data.warningId;
        if (!warningId) {
          Alert.alert('Không thể mở chi tiết cảnh báo', 'Thiếu mã cảnh báo trong thông báo này.');
          return;
        }

        router.push({
          pathname: '/warning-detail/[warningId]',
          params: {
            warningId: String(warningId),
            notificationData: encodeURIComponent(item.data || '{}'),
          },
        });
        return;
      }

      if (data.questionId) {
        // Forum notification - navigate to question detail
        router.push(`/questionDetail?questionId=${data.questionId}`);
      } else if (data.postId) {
        router.push(`/postDetails?postId=${data.postId}`);
      } else if (data.userId) {
        console.log('Navigating to userId:', data.userId);
        router.push(`/userProfile?userId=${data.userId}`);
      }
    } catch (error) {
      console.log("Error parsing notification data:", error);
    }
  };

  const handleDelete = async (notificationId) => {
    Alert.alert(
      "Xóa thông báo", 
      "Bạn có chắc muốn xóa thông báo này?",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Xóa",
          style: "destructive",
          onPress: async () => {
            const res = await deleteNotification(notificationId);
            if (res.success) {
              await refresh();
              await refreshUnreadCount();
            }
          },
        },
    ]);
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0) return;

    const res = await markAllAsRead(user.id);
    if (res.success) {
      await refresh();
      await refreshUnreadCount();
    }
    setShowMenu(false);
  };

  const handleDeleteAll = async () => {
    if (notifications.length === 0) return;

    Alert.alert(
      "Xóa tất cả thông báo",
      "Bạn có chắc muốn xóa TẤT CẢ thông báo?",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Xóa",
          style: "destructive",
          onPress: async () => {
            // Delete ALL notifications for this user
            const res = await deleteAllNotifications(user.id);
            if (res.success) {
              await refresh();
              await refreshUnreadCount();
            }
            setShowMenu(false);
          },
        },
      ]
    );
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Icon name="arrowLeft" size={hp(3)} color={theme.colors.text} />
      </TouchableOpacity>

      <Text style={styles.headerTitle}>Thông báo</Text>

      <View>
        <TouchableOpacity
          style={styles.menuButton}
          onPress={() => setShowMenu(!showMenu)}
        >
          <Icon name="threeDotsHorizontal" size={hp(2.5)} color={theme.colors.text} strokeWidth={2.5} />
        </TouchableOpacity>

        {showMenu && (
          <>
            {/* Overlay to close menu when clicking outside */}
            <Pressable 
              style={styles.menuOverlay}
              onPress={() => setShowMenu(false)}
            />
            <View style={styles.dropdownMenu}>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={handleMarkAllAsRead}
                disabled={unreadCount === 0}
              >
                <Icon 
                  name="check" 
                  size={hp(2)} 
                  color={unreadCount > 0 ? theme.colors.primary : theme.colors.textLight}
                  strokeWidth={2}
                />
                <Text style={[
                  styles.menuItemText,
                  unreadCount === 0 && styles.menuItemTextDisabled
                ]}>
                  Đánh dấu đã đọc
                </Text>
              </TouchableOpacity>

              <View style={styles.menuDivider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={handleDeleteAll}
                disabled={notifications.length === 0}
              >
                <Icon 
                  name="delete" 
                  size={hp(2)} 
                  color={notifications.length > 0 ? theme.colors.rose : theme.colors.textLight}
                  strokeWidth={2}
                />
                <Text style={[
                  styles.menuItemText,
                  { color: notifications.length > 0 ? theme.colors.rose : theme.colors.textLight },
                  notifications.length === 0 && styles.menuItemTextDisabled
                ]}>
                  Xóa tất cả
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Icon name="notification" size={hp(8)} color={theme.colors.gray} />
      <Text style={styles.emptyText}>Chưa có thông báo</Text>
      <Text style={styles.emptySubtext}>
        Bạn sẽ nhận được thông báo khi có hoạt động mới
      </Text>
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {renderHeader()}
        <View style={styles.loadingContainer}>
          <Loading />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {renderHeader()}

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationCard
            item={item}
            onPress={handleNotificationPress}
            onDelete={handleDelete}
          />
        )}
        ListEmptyComponent={renderEmpty}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={notifications.length === 0 && styles.emptyList}
      />
    </View>
  );
};

export default Notifications;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "white",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray + "40",
    backgroundColor: "white",
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  markAllButton: {
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.8),
  },
  markAllText: {
    fontSize: hp(1.6),
    color: theme.colors.primary,
    fontWeight: "600",
  },
  menuButton: {
    padding: 8,
  },
  menuOverlay: {
    position: 'absolute',
    top: 0,
    left: -wp(100),
    right: 0,
    bottom: -hp(100),
    width: wp(100),
    height: hp(100),
    zIndex: 999,
  },
  dropdownMenu: {
    position: 'absolute',
    top: hp(5),
    right: 0,
    backgroundColor: 'white',
    borderRadius: theme.radius.md,
    paddingVertical: hp(0.5),
    minWidth: wp(45),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
    zIndex: 1000,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    gap: 10,
  },
  menuItemText: {
    fontSize: hp(1.7),
    color: theme.colors.textDark,
    fontWeight: '500',
  },
  menuItemTextDisabled: {
    color: theme.colors.textLight,
  },
  menuDivider: {
    height: 1,
    backgroundColor: theme.colors.gray + '40',
    marginVertical: hp(0.5),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyList: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: wp(8),
    gap: 12,
  },
  emptyText: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginTop: hp(2),
  },
  emptySubtext: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    textAlign: "center",
  },
});
