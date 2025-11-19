import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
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
  deleteNotification,
  markAllAsRead,
  markAsRead,
} from "../../services/notificationService";

const Notifications = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, unreadCount, loading, refresh, refreshUnreadCount, setNotifications, setUnreadCount } =
    useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const {user} = useAuth();

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    await refreshUnreadCount();
    setRefreshing(false);
  };

  const handleNotificationPress = async (item) => {
    // if (!item.isRead) {
    //   await markAsRead(item.id);
    //   await refreshUnreadCount();
    // }

    console.log('📱 Marking as read on:', Platform.OS);
  
  // Force update local state TRƯỚC
  setNotifications(prev =>
    prev.map(n =>
      n.id === item.id ? { ...n, isRead: true } : n
    )
  );
  
  // Update unread count locally
  setUnreadCount(prev => Math.max(0, prev - 1));
  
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

      if (data.postId) {
        router.push(`/postDetails?postId=${data.postId}`);
      } else if (data.userId) {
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
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Icon name="arrowLeft" size={hp(3)} color={theme.colors.text} />
      </TouchableOpacity>

      <Text style={styles.headerTitle}>Thông báo</Text>

      {unreadCount > 0 && (
        <TouchableOpacity
          style={styles.markAllButton}
          onPress={handleMarkAllAsRead}
        >
          <Text style={styles.markAllText}>Đánh dấu đã đọc</Text>
        </TouchableOpacity>
      )}
      {unreadCount === 0 && <View style={{ width: 100 }} />}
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
