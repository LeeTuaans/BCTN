import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import Icon from "../../assets/icons";
import FriendCard from "../../components/FriendCard";
import Header from "../../components/Header";
import Loading from "../../components/Loading";
import ScreenWrapper from "../../components/ScreenWrapper";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { hp, wp } from "../../helpers/common";
import { getOrCreateConversation } from "../../services/chatService";
import { getFriendsList } from "../../services/friendService";



const FriendsList = () => {
  const {user} = useAuth();
  const router = useRouter();

  const [friends, setFriends] = useState([]);
  const [filteredFriends, setFilteredFriends] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const params = useLocalSearchParams();
  const selectMode = params.selectMode; // 'chat' or undefined

  /**
   * Fetch friends list
   */
  const fetchFriends = async () => {
    if(!user?.id) return;

    const res = await getFriendsList(user.id);
    if(res.success){
      console.log('✅ Friends data:', res.data); // ← THÊM
      console.log('✅ First friend:', res.data[0]); // ← THÊM
      setFriends(res.data);
      setFilteredFriends(res.data);
    } else{
      console.log('fetchFriends error: ', res.msg);
      Alert.alert('Lỗi', res.msg || 'Không thể tải danh sách bạn bè');
    }
  };

  /**
   * Initial load
   */
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await fetchFriends();
      setLoading(false);
    };
    loadData();
  }, [user?.id]);

  /**
   * Search filter (chỉ tìm theo tên)
   */
  useEffect(() => {
    if(!searchQuery.trim()){
      setFilteredFriends(friends);
      return;
    }
    
    const query = searchQuery.toLowerCase().trim();
    const filtered = friends.filter(friend => friend.name?.toLowerCase().includes(query));

    setFilteredFriends(filtered);
  },[searchQuery, friends]);

  /**
   * Refresh data
   */
  const refreshData = useCallback(async () => {
    setRefreshing(true);
    await fetchFriends();
    setRefreshing(false);
  },[user?.id]);

  /**
   * Handle unfriend
   */
  const handleUnfriend = useCallback((unfriendedUser) => {
    setFriends(prev => prev.filter(f => f.id !== unfriendedUser.id));
    setFilteredFriends(prev => prev.filter(f => f.id !== unfriendedUser.id));
  },[]);

  /**
 * Handle friend selection (for chat)
 */
  const handleFriendSelect = async (friend) => {
    if(selectMode === 'chat'){
      // create or get conversation
      const res = await getOrCreateConversation(user.id, friend.id);

      if(res.success){
        router.push({
          pathname: '/chatDetail',
          params: {
            conversationId: res.data.id,
          otherUserId: friend.id,
          otherUserName: friend.name,
          otherUserImage: friend.image,
          },
        });
      } else {
        Alert.alert('Lỗi', 'Không thể tạo cuộc trò chuyện');
      }
    } else {
      // Normal mode: navigate to profile
      goToProfile(friend.id);
    }
  };



  /**
   * Navigate to user profile
   */
  const goToProfile = (userId) => {
    router.push(`/userProfile?userId=${userId}`);
  };

  /**
   * Render search bar
   */
  const renderSearchBar = () => (
    <View style={styles.searchContainer}>
      <Icon
        name="search"
        size={hp(2.5)}
        stokeWidth={2.5}
        color={theme.colors.textLight}
      />
      <TextInput
        style={styles.searchInput}
        placeholder="Tìm kiếm bạn bè..."
        placeholderTextColor={theme.colors.textLight}
        value={searchQuery}
        onChangeText={setSearchQuery}
        autoCapitalize="none"
      />
      {searchQuery.length > 0 && (
        <Icon
          name="close"
          size={hp(2.5)}
          strokeWidth={2.5}
          color={theme.colors.textLight}
          onPress={() => setSearchQuery('')}
        />
      )}
    </View>
  );

  /**
   * Render header with count
   */
  const renderListHeader = () => (
    <View style={styles.headerContainer}>
    <Text style={styles.countText}>
      {selectMode === 'chat' && 'Chọn bạn bè để chat\n'}
      {filteredFriends.length} bạn bè
      {searchQuery && filteredFriends.length !== friends.length && ` (tìm thấy ${filteredFriends.length}/${friends.length})`}
    </Text>
  </View> 
  );

  /**
   * Render empty state
   */
  const renderEmpty = () => {
    if (loading) return null;

    if(searchQuery && filteredFriends.length === 0){
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>
            Không tìm thấy bạn bè nào với &quot;{searchQuery}&quot;
          </Text>
        </View>
      );
    }

    if (friends.length === 0){
      return (
        <View style={styles.emptyContainer}>
          <Icon
            name="user"
            size={hp(8)}
            strokeWidth={1.5}
            color={theme.colors.textLight}
          />
          <Text style={styles.emptyText}>Chưa có bạn bè nào</Text>
          <Text style={styles.emptySubText}>
            Hãy thêm bạn bè để kết nối với mọi người
          </Text>
        </View>
      );
    }
    return null;
  };

  if(loading) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <Header title="Bạn bè" showBackButton mb={10} />
          {renderSearchBar()}
          <View style={styles.center}>
            <Loading />
          </View>
        </View>
      </ScreenWrapper>
    );
  };

  return (
    <ScreenWrapper>
      <View style={styles.container}>
        {/* Header */}
        <Header title="Bạn bè" showBackButton mb={10} />

        {/* Search bar */}
        {renderSearchBar()}

        {/* Friends list */}
        <FlatList
          data={filteredFriends}
          keyExtractor={(item, index) => item?.id?.toString() || index.toString()}
          renderItem={({ item }) => (
            <FriendCard
              friend={item}
              currentUserId={user.id}
              onPress={() => handleFriendSelect(item)}
              onUnfriend={handleUnfriend}
              showUnfriendButton={selectMode !== 'chat'}
            />
          )}
          ListHeaderComponent={renderListHeader()}
          ListEmptyComponent={renderEmpty()}
          refreshing={refreshing}
          onRefresh={refreshData}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenWrapper>
  );
};

export default FriendsList;

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1),
    marginBottom: hp(2),
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: hp(1.8),
    color: theme.colors.textDark,
    fontWeight: theme.fonts.medium,
  },
  headerContainer: {
    paddingVertical: hp(1),
    paddingHorizontal: wp(1),
  },
  countText: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: hp(2),
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: hp(15),
    gap: 10,
  },
  emptyText: {
    fontSize: hp(2),
    color: theme.colors.text,
    fontWeight: theme.fonts.medium,
    textAlign: "center",
  },
  emptySubText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    textAlign: "center",
    marginTop: 5,
  },
});
