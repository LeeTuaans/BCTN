import { useRoute } from "@react-navigation/native";
import { useCallback, useEffect, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import FriendRequestCard from "../../components/FriendRequestCard";
import Header from "../../components/Header";
import Loading from "../../components/Loading";
import ScreenWrapper from "../../components/ScreenWrapper";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { useRealtime } from "../../contexts/RealtimeContext";
import { hp, wp } from "../../helpers/common";
import { getPendingRequests, getSentRequests } from "../../services/friendService";

const FriendRequests = () => {
  const {user} = useAuth();
  const router = useRoute();

  const { setupChannel, cleanupChannel } = useRealtime();

  const [activeTab, setActiveTab] = useState('received');
  const [sentRequests, setSentRequests] = useState([]);
  const [receivedRequests, setReceivedRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /**
   * Fetch received requests (lời mời nhận được)
   */
  const fetchReceivedRequests = async () => {
    if(!user?.id) return;

    const res = await getPendingRequests(user.id);
    if(res.success){
      setReceivedRequests(res.data);
    } else {
      console.log('fetchReceivedRequests error:', res.msg);
    }
  };

  /**
   * Fetch sent requests (lời mời đã gửi)
   */
  const fetchSentRequests = async () => {
    if(!user?.id) return;

    const res = await getSentRequests(user.id);
    if(res.success){
      setSentRequests(res.data);
    } else{
      console.log('fetchSentRequests error:', res.msg);
    }
  };

  /**
   * Initial load
   */
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchReceivedRequests(),
        fetchSentRequests(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [user?.id]);

  /**
   * Refresh data
   */
  const refreshData = useCallback(async ()=> {
    setRefreshing(true);
    await Promise.all([
      fetchReceivedRequests(),
      fetchSentRequests(),
    ]);
    setRefreshing(false);
  },[user?.id]);

  /**
   * Handle when accept/reject a request
   */
  const handleRequestAction = useCallback((request) => {
    // remove from received list
    setReceivedRequests(prev => 
      prev.filter(r => r.friendshipId !== request.friendshipId)
    );
  },[]);

   /**
   * Handle when cancel sent request
   */
  // const handleCancelSentRequest = useCallback((request) => {
  //   // Remove from sent list
  //   setSentRequests(prev => 
  //     prev.filter(r => r.friendshipId !== request.friendshipId)
  //   );
  // }, []);

  /**
   * Navigate to user profile
   */
  const goToProfile = (userId) => {
    router.push(`/userProfile?userId=${userId}`);
  };



  
  /**
   * Render tab buttons
   */
  const renderTabs = () => (
    <View style={styles.tabsContainer}>
      <TouchableOpacity
        style={[styles.tab, activeTab === 'received' && styles.activeTab]}
        onPress={() => setActiveTab('received')}
      >
        <Text style={[styles.tabText, activeTab === 'received' && styles.activeTabText]}>
          Nhận được
        </Text>
        { receivedRequests.length > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {receivedRequests.length}
            </Text>
          </View>
        )}
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.tab, activeTab === 'sent' && styles.activeTab]}
        onPress={() => setActiveTab('sent')}
      >
        <Text style={[styles.tabText, activeTab === 'sent' && styles.activeTabText]}>
          Đã gửi
        </Text>
        {sentRequests.length > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {sentRequests.length}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  useEffect(() => {
    // Guard: Không setup nếu chưa có user
    if (!user?.id) return;

    console.log(`🤝 [FriendRequests] Setting up realtime for user ${user.id}`);

    // ─────────────────────────────────────────────────────────────
    // SUBSCRIBE INSERT: Khi nhận friend request mới
    // ─────────────────────────────────────────────────────────────
    setupChannel({
      name: `friend_requests_received_${user.id}`,
      table: "friendships",
      // Filter: Lấy requests mà user này là RECEIVER
      filter: `userId1=eq.${user.id},userId2=eq.${user.id}`,
      event: "INSERT",
      onInsert: async (payload) => {
        console.log(`📨 [FriendRequests] New request received:`, payload.new);
        
        // Kiểm tra xem user có phải là người nhận không
        const isReceiver = 
          payload.new.requesterId !== user.id &&
          (payload.new.userId1 === user.id || payload.new.userId2 === user.id);
        
        if (!isReceiver) {
          console.log(`⚠️ [FriendRequests] User is not receiver, skip`);
          return;
        }

        // Refresh list để lấy request mới với thông tin đầy đủ
        console.log(`✅ [FriendRequests] Refreshing received requests...`);
        await fetchReceivedRequests();
      },
    });

    // ─────────────────────────────────────────────────────────────
    // SUBSCRIBE UPDATE: Khi request được accept/reject
    // ─────────────────────────────────────────────────────────────
    setupChannel({
      name: `friend_requests_updated_${user.id}`,
      table: "friendships",
      filter: `userId1=eq.${user.id},userId2=eq.${user.id}`,
      event: "UPDATE",
      onUpdate: async (payload) => {
        console.log(`🔄 [FriendRequests] Request updated:`, payload.new);
        
        // Nếu status thay đổi → Refresh cả 2 lists
        if (payload.old.status !== payload.new.status) {
          console.log(`✅ [FriendRequests] Status changed, refreshing both lists...`);
          await Promise.all([
            fetchReceivedRequests(),
            fetchSentRequests(),
          ]);
        }
      },
    });

    // ─────────────────────────────────────────────────────────────
    // SUBSCRIBE DELETE: Khi request bị cancel/reject
    // ─────────────────────────────────────────────────────────────
    setupChannel({
      name: `friend_requests_deleted_${user.id}`,
      table: "friendships",
      filter: `userId1=eq.${user.id},userId2=eq.${user.id}`,
      event: "DELETE",
      onDelete: async (payload) => {
        console.log(`🗑️ [FriendRequests] Request deleted:`, payload.old);
        
        // Refresh cả 2 lists
        console.log(`✅ [FriendRequests] Refreshing both lists...`);
        await Promise.all([
          fetchReceivedRequests(),
          fetchSentRequests(),
        ]);
      },
    });

    // ─────────────────────────────────────────────────────────────
    // CLEANUP: Xóa channels khi unmount
    // ─────────────────────────────────────────────────────────────
    return () => {
      console.log(`🧹 [FriendRequests] Cleanup realtime for user ${user.id}`);
      cleanupChannel(`friend_requests_received_${user.id}`);
      cleanupChannel(`friend_requests_updated_${user.id}`);
      cleanupChannel(`friend_requests_deleted_${user.id}`);
    };
  }, [user?.id]); // ⚠️ CHỈ re-run khi user id thay đổi

  
  /**
   * Render received requests
   */
  const renderReceivedRequests = () => {
    if(loading){
      return (
        <View style={styles.center}>
          <Loading/>
        </View>
      )
    }

    if(receivedRequests.length === 0){
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Không có lời mời kết bạn nào</Text>
        </View>
      );
    }

    return (
      <FlatList
        data={receivedRequests}
        keyExtractor={(item) => item.friendshipId.toString()}
        renderItem={({item}) => (
          <FriendRequestCard
            request={item}
            currentUserId={user.id}
            onPress={() => goToProfile(item.id)}
            onAccept={handleRequestAction}
            onReject={handleRequestAction}
          />
        )}
        refreshing={refreshing}
        onRefresh={refreshData}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    );
  };

  /**
   * Render sent requests (simple list without action buttons)
   */
  const renderSentRequests = () => {
    if(loading){
      return (
        <View style={styles.center}>
          <Loading/>
        </View>
      );
    }

    if(sentRequests.length === 0){
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>
            Chưa gửi lời mời kết bạn nào
          </Text>
        </View>
      );
    }

    return (
      <FlatList
        data={sentRequests}
        keyExtractor={(item) => item.friendshipId.toString()}
        renderItem={({item}) => (
          <SentRequestCard
            request={item}
            onPress={() => goToProfile(item.id)}
          />
        )}
        refreshing={refreshing}
        onRefresh={refreshData}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    );
  };

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        {/* Header */}
        <Header title="Lời mời kết bạn" showBackButton mb={10}/>

        {/* tabs */}
        {renderTabs()}

        {/* content */}
        {activeTab === 'received' ? renderReceivedRequests() : renderSentRequests()}
      </View>
    </ScreenWrapper>
  );
};

/**
 * SentRequestCard Component
 * 
 * Simple card for sent requests 
 */
const SentRequestCard = ({request, onPress}) => {
  if(!request) return null;

  const getTimeAgo = () => {
    if (!request.sentAt) return '';
    
    const now = new Date();
    const sentTime = new Date(request.sentAt);
    const diffMs = now - sentTime;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    if (diffDays === 1) return 'Hôm qua';
    if (diffDays < 7) return `${diffDays} ngày trước`;
    return `${Math.floor(diffDays / 7)} tuần trước`;
  };

  return (
    <TouchableOpacity
      style={styles.sentCard}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.sentCardContent}>
        <View style={styles.avatarPlaceholder}>
          <Text style={styles.avatarText}>
            {request.name?.charAt(0).toUpperCase()}
          </Text>
        </View>

        {/* Info */}
        <View style={styles.sentCardInfo}>
          <Text style={styles.sentCardName} numberOfLines={1}>
            {request.name}
          </Text>
          <Text style={styles.sentCardTime}>
            Đã gửi • {getTimeAgo()}
          </Text>
        </View>

        {/* Status */}
        <View style={styles.pendingBadge}>
          <Text style={styles.pendingText}>Đang chờ</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default FriendRequests;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  tabsContainer: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
    marginBottom: hp(2),
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: hp(1.5),
    gap: 8,
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.primary,
  },
  tabText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textLight,
  },
  activeTabText: {
    color: theme.colors.primary,
    fontWeight: theme.fonts.semibold,
  },
  badge: {
    backgroundColor: theme.colors.rose,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  badgeText: {
    color: "white",
    fontSize: hp(1.3),
    fontWeight: theme.fonts.bold,
  },
  listContent: {
    paddingBottom: hp(2),
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: hp(10),
  },
  emptyText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
    textAlign: "center",
  },
  // Sent request card styles
  sentCard: {
    backgroundColor: "white",
    marginBottom: 10,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    padding: hp(1.5),
  },
  sentCardContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatarPlaceholder: {
    width: hp(6),
    height: hp(6),
    borderRadius: hp(3),
    backgroundColor: theme.colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    color: "white",
    fontSize: hp(2.5),
    fontWeight: theme.fonts.semibold,
  },
  sentCardInfo: {
    flex: 1,
    gap: 3,
  },
  sentCardName: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  sentCardTime: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },
  pendingBadge: {
    backgroundColor: "#FFF3CD",
    paddingHorizontal: hp(1.5),
    paddingVertical: hp(0.5),
    borderRadius: theme.radius.sm,
  },
  pendingText: {
    fontSize: hp(1.4),
    color: "#856404",
    fontWeight: theme.fonts.medium,
  },
});
