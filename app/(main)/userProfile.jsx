import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { hp, wp } from "../../helpers/common";

import Icon from "../../assets/icons";
import Avatar from "../../components/Avatar";
import Button from "../../components/Button";
import Header from "../../components/Header";
import Loading from "../../components/Loading";
import PostCard from "../../components/PostCard";
import ScreenWrapper from "../../components/ScreenWrapper";
import { getOrCreateConversation } from "../../services/chatService";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  checkFriendshipStatus,
  getMutualFriendsCount,
  rejectFriendRequest,
  sendFriendRequest,
  unfriend,
} from "../../services/friendService";
import { fetchPost } from "../../services/postService";
import { getUserData } from "../../services/userService";


let limit = 0;

const UserProfile = () => {
  const { userId } = useLocalSearchParams(); // lấy user từ params
  const { user: currentUser } = useAuth();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [friendshipStatus, setFriendshipStatus] = useState(null);
  const [friendshipId, setFriendshipId] = useState(null);
  const [isRequester, setIsRequester] = useState(false);
  const [mutualFriendsCount, setMutualFriendsCount] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  const scrollRef = useRef(null);

  /**
   * Fetch user data
   */
  const fetchUserData = async () => {
    if (!userId) return;

    const res = await getUserData(userId);
    if (res.success) {
      setUser(res.data);
    } else {
      Alert.alert("Lỗi", res.msg || "Không thể tải thông tin user");
    }
  };

  /**
   * Fetch user's posts
   */
  const getUserPosts = async () => {
    if (!hasMore || !userId) return;

    limit = limit + 10;
    console.log("fetching posts: ", limit);

    let res = await fetchPost(limit, userId);
    if (res.success) {
      if (posts.length === res.data.length) {
        setHasMore(false);
      }
      setPosts(res.data);
    }
  };

  /**
   * Check friendship status
   */
  const fetchFriendshipStatus = async () => {
    if (!userId || !currentUser?.id) return;

    const res = await checkFriendshipStatus(currentUser.id, userId);
    if (res.success) {
      setFriendshipStatus(res.data.status);
      setFriendshipId(res.data.friendshipId);
      setIsRequester(res.data.isRequester);
    }
  };

  /**
   * Get mutual friends count
   */
  const fetchMutualFriends = async () => {
    if (!userId || !currentUser?.id) return;

    const res = await getMutualFriendsCount(currentUser.id, userId);
    if (res.success) {
      setMutualFriendsCount(res.data.count);
    }
  };

  /**
   * Initial data load
   */
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchUserData(),
        getUserPosts(),
        fetchFriendshipStatus(),
        fetchMutualFriends(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [userId]);

  /**
   * Refresh data
   */
  const refreshData = useCallback(async () => {
    setRefreshing(true);
    limit = 0;
    setHasMore(true);
    await Promise.all([
      fetchUserData(),
      getUserPosts(),
      fetchFriendshipStatus(),
      fetchMutualFriends(),
    ]);
    setRefreshing(false);
  }, [userId]);

  /**
   * Handle send friend request
   */
  const handleSendFriendRequest = async () => {
    if (!currentUser?.id || !userId) return;

    setActionLoading(true);
    const res = await sendFriendRequest(currentUser.id, userId);

    if (res.success) {
      Alert.alert("Thành công", res.msg);
      await fetchFriendshipStatus();
    } else {
      Alert.alert("Lỗi", res.msg);
    }
    setActionLoading(false);
  };

  /**
   * Handle cancel friend request (đã gửi)
   */
  const handleCancelRequest = async () => {
    if (!friendshipId || !currentUser?.id) return;

    setActionLoading(true);
    const res = await cancelFriendRequest(friendshipId, currentUser.id);

    if (res.success) {
      Alert.alert("Đã hủy", res.msg);
      await fetchFriendshipStatus();
    } else {
      Alert.alert("Lỗi", res.msg);
    }
    setActionLoading(false);
  };

  /**
   * Handle accept friend request (nhận được)
   */
  const handleAcceptRequest = async () => {
    if (!friendshipId || !currentUser?.id) return;

    setActionLoading(true);
    const res = await acceptFriendRequest(friendshipId, currentUser.id);

    if (res.success) {
      Alert.alert("Thành công", res.msg);
      await fetchFriendshipStatus();
      await fetchUserData();
    } else {
      Alert.alert("Lỗi", res.msg);
    }
    setActionLoading(false);
  };

  /**
   * Handle reject friend request (nhận được)
   */
  const handleRejectRequest = async () => {
    if (!friendshipId || !currentUser?.id) return;

    setActionLoading(true);
    const res = await rejectFriendRequest(friendshipId, currentUser.id);

    if (res.success) {
      console.log('Rejected successfully, resetting state...');
      // await fetchFriendshipStatus();
      setFriendshipStatus(null);
      setFriendshipId(null);
      setIsRequester(false);
    
      // Log để debug
      console.log('State reset complete');
    } else {
      Alert.alert("Lỗi", res.msg);
    }
    setActionLoading(false);
  };

  /**
   * Handle unfriend
   */
  const handleUnfriend = async () => {
    if (!currentUser?.id || !userId) return;

    Alert.alert(
      "Xác nhận",
      `Bạn có chắc muốn hủy kết bạn với ${user?.name} ?`,
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Hủy kết bạn",
          style: "destructive",
          onPress: async () => {
            setActionLoading(true);
            const res = await unfriend(currentUser.id, userId);

            if (res.success) {
              Alert.alert("Đã hủy kết bạn", res.msg);
              await fetchFriendshipStatus();
              await fetchUserData();
            } else {
              Alert.alert("Lỗi", res.msg);
            }
            setActionLoading(false);
          },
        },
      ]
    );
  };

  /**
   * Handle message 
   */
  const handleMessage = async () => {
    if(!currentUser?.id || !user?.id) return;

    // Check if friends first
    if(friendshipStatus !== 'accepted'){
      Alert.alert(
        'Không thể nhắn tin',
        'Bạn cần kết bạn trước khi có thể nhắn tin.',
        [
          { text: 'Hủy', style: 'cancel' },
          { 
            text: 'Thêm bạn bè', 
            onPress: () => {
              if (!friendshipStatus || friendshipStatus === 'rejected') {
                handleSendFriendRequest();
              }
            }
          }
        ]
      );
      return;
    }

    // Show loading
    setActionLoading(true);

    const res = await getOrCreateConversation(currentUser.id, user.id);
    setActionLoading(false);

    if(res.success) {
      router.push({
        pathname: '/chatDetail',
        params: {
          conversationId: res.data.id,
          otherUserId: user.id,
          otherUserName: user.name,
          otherUserImage: user.image,
        },
      });
    } else {
      Alert.alert('Lỗi', res.msg || 'Không thể tạo cuộc trò chuyện');
    }
  };

  /**
   * Render friend action button based on status
   */
  const renderFriendButton = () => {
    // Debug
    // console.log('🔍 renderFriendButton:', {
    //   actionLoading,
    //   friendshipStatus,
    //   friendshipId,
    //   isRequester
    // });
    if (actionLoading) {
      return (
        <View style={styles.friendActionsRow}>
          <Button
            title=""
            loading={true}
            buttonStyle={[styles.actionButton, { flex: 1 }]}
          />
          <Button
            title="Nhắn tin"
            onPress={handleMessage}
            buttonStyle={[styles.actionButton, styles.messageButton]}
            textStyle={[styles.actionButtonText, styles.messageButtonText]}
            disabled={true}
          />
        </View>
      );
    }
  
    // Case 1: Chưa có friendship (người lạ)
    if (!friendshipStatus || friendshipStatus === 'rejected') {
      //console.log('→ Showing "Thêm bạn bè" button');
      return (
        <View style={styles.friendActionsRow}>
          <Button
            title="Thêm bạn bè"
            onPress={handleSendFriendRequest}
            buttonStyle={[styles.actionButton, { flex: 1 }]}
            textStyle={styles.actionButtonText}
          />
          <Button
            title="Nhắn tin"
            onPress={handleMessage}
            buttonStyle={[styles.actionButton, styles.messageButton]}
            textStyle={[styles.actionButtonText, styles.messageButtonText]}
          />
        </View>
      );
    }
  
    // Case 2: Đã là bạn
    if (friendshipStatus === "accepted") {
      return (
        <View style={styles.friendActionsRow}>
          <Button
            title="Bạn bè"
            onPress={() => {}}
            buttonStyle={[styles.actionButton, styles.friendsButton]}
            textStyle={styles.actionButtonText}
          />
          <Button
            title="Nhắn tin"
            onPress={handleMessage}
            buttonStyle={[styles.actionButton, styles.messageButton]}
            textStyle={[styles.actionButtonText, styles.messageButtonText]}
          />
          <TouchableOpacity
            style={styles.unfriendButton}
            onPress={handleUnfriend}
          >
            <Icon
              name="threeDotsHorizontal"
              size={hp(2.5)}
              strokeWidth={3}
              color={theme.colors.text}
            />
          </TouchableOpacity>
        </View>
      );
    }
  
    // Case 3: Request đang pending
    if (friendshipStatus === "pending") {
      // Case 3a: Mình là người gửi request
      if (isRequester) {
        return (
          <View style={styles.friendActionsRow}>
            <Button
              title="Hủy lời mời"
              onPress={handleCancelRequest}
              buttonStyle={[
                styles.actionButton,
                styles.cancelButton,
                { flex: 1 },
              ]}
              textStyle={[styles.actionButtonText, styles.cancelButtonText]}
            />
            <Button
              title="Nhắn tin"
              onPress={handleMessage}
              buttonStyle={[styles.actionButton, styles.messageButton]}
              textStyle={[styles.actionButtonText, styles.messageButtonText]}
            />
          </View>
        );
      } else {
        // Case 3b: Mình nhận được request
        return (
          <View style={styles.friendActionsRow}>
            <Button
              title="Chấp nhận"
              onPress={handleAcceptRequest}
              buttonStyle={[styles.actionButton, { flex: 1 }]}
              textStyle={styles.actionButtonText}
            />
            <Button
              title="Từ chối"
              onPress={handleRejectRequest}
              buttonStyle={[
                styles.actionButton,
                styles.rejectButton,
                { flex: 1 },
              ]}
              textStyle={[styles.actionButtonText, styles.rejectButtonText]}
            />
            <Button
              title="Nhắn tin"
              onPress={handleMessage}
              buttonStyle={[styles.actionButton, styles.messageButton]}
              textStyle={[styles.actionButtonText, styles.messageButtonText]}
            />
          </View>
        );
      }
    }
  
    // Default: không có button (shouldn't reach here)
    return null;
  };

  if (loading) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.center}>
          <Loading />
        </View>
      </ScreenWrapper>
    );
  }

  if (!user) {
    return (
      <ScreenWrapper bg="white">
        <Header title="Profile" showBackButton />
        <View style={styles.center}>
          <Text style={styles.errorText}>Không tìm thấy user</Text>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper bg="white">
      <FlatList
        ref={scrollRef}
        data={posts}
        ListHeaderComponent={
          <UserHeader
            user={user}
            router={router}
            mutualFriendsCount={mutualFriendsCount}
            friendsButton={renderFriendButton()}
          />
        }
        ListHeaderComponentStyle={{ marginBottom: 30 }}
        refreshing={refreshing}
        onRefresh={refreshData}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listStyle}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <PostCard 
            item={item} 
            currentUser={currentUser} 
            router={router} 
            currentScreen="userProfile"
            screenUserId={user.id}
            scrollToTopRef={scrollRef}
          />
        )}
        onEndReached={() => {
          getUserPosts();
        }}
        onEndReachedThreshold={0}
        ListFooterComponent={
          hasMore ? (
            <View style={{ marginVertical: posts.length === 0 ? 100 : 30 }}>
              <Loading />
            </View>
          ) : (
            <View style={{ marginVertical: 30 }}>
              <Text style={styles.noPosts}>
                {posts.length === 0
                  ? "Chưa có bài viết nào"
                  : "Không còn bài viết"}
              </Text>
            </View>
          )
        }
      />
    </ScreenWrapper>
  );
};

const UserHeader = ({ user, router, mutualFriendsCount, friendsButton }) => {
  return (
    <View
      style={{ flex: 1, backgroundColor: "white", paddingHorizontal: wp(4) }}
    >
      <Header title="Trang cá nhân" showBackButton mb={20} />

      {/* user info section */}
      <View style={styles.container}>
        <View style={{ gap: 15 }}>
          {/* Avatar */}
          <View style={styles.avatarContainer}>
            <Avatar
              uri={user?.image}
              size={hp(12)}
              rounded={theme.radius.xxl * 1.4}
            />
          </View>

          {/* Name and address */}
          <View style={{ alignItems: "center", gap: 4 }}>
            <Text style={styles.userName}>{user?.name}</Text>
            {user?.address && (
              <Text style={styles.infoText}>{user.address}</Text>
            )}
          </View>

          {/* Stats row: Friends count, mutual firends */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {user?.friendCount || 0}
              </Text>
              <Text style={styles.statLabel}>Bạn bè</Text>
            </View>
            { mutualFriendsCount > 0 && (
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{mutualFriendsCount}</Text>
                <Text style={styles.statLabel}>Bạn chung</Text>
              </View>
            )}
          </View>

          {/* Friend action button */}
          {friendsButton && (
            <View style={styles.buttonContainer}>
              {friendsButton}
            </View>
          )}

          {/* Email, phone, bio */}
          <View style={{ gap: 10, marginTop: 10 }}>
            {user?.email && (
              <View style={styles.info}>
                <Icon name="mail" size={20} color={theme.colors.textLight} />
                <Text style={styles.infoText}>{user.email}</Text>
              </View>
            )}
            
            {user?.phoneNumber && (
              <View style={styles.info}>
                <Icon name="call" size={20} color={theme.colors.textLight} />
                <Text style={styles.infoText}>{user.phoneNumber}</Text>
              </View>
            )}
            
            {user?.bio && (
              <Text style={styles.infoText}>{user.bio}</Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

export default UserProfile;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarContainer: {
    height: hp(12),
    width: hp(12),
    alignSelf: "center",
  },
  userName: {
    fontSize: hp(3),
    fontWeight: "500",
    color: theme.colors.textDark,
  },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  infoText: {
    fontSize: hp(1.6),
    fontWeight: "500",
    color: theme.colors.textLight,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 30,
    paddingVertical: hp(1),
  },
  statItem: {
    alignItems: "center",
    gap: 4,
  },
  statNumber: {
    fontSize: hp(2.5),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  statLabel: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.medium,
  },
  buttonContainer: {
    paddingHorizontal: wp(4),
  },
  actionButton: {
    backgroundColor: theme.colors.primary,
    height: hp(5),
    borderRadius: theme.radius.md,
  },
  actionButtonText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: "white",
  },
  friendsButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
  },
  messageButton: {
    backgroundColor: "#E4E6EB", // Light gray like Facebook
    minWidth: hp(12),
  },
  messageButtonText: {
    color: theme.colors.textDark,
  },
  cancelButton: {
    backgroundColor: theme.colors.gray,
  },
  cancelButtonText: {
    color: theme.colors.textDark,
  },
  rejectButton: {
    backgroundColor: theme.colors.gray,
  },
  rejectButtonText: {
    color: theme.colors.textDark,
  },
  friendActionsRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  unfriendButton: {
    width: hp(5),
    height: hp(5),
    borderRadius: theme.radius.md,
    backgroundColor: "#E4E6EB",
    justifyContent: "center",
    alignItems: "center",
  },
  listStyle: {
    paddingHorizontal: wp(4),
    paddingBottom: 30,
  },
  noPosts: {
    fontSize: hp(2),
    textAlign: "center",
    color: theme.colors.text,
  },
  errorText: {
    fontSize: hp(2),
    color: theme.colors.text,
  },
});
