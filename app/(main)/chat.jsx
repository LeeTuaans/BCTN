import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from '../../assets/icons';
import ConversationCard from '../../components/ConversationCard';
import Loading from '../../components/Loading';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useChat } from '../../contexts/ChatContext';
import { hp, wp } from '../../helpers/common';
import usePresence from '../../hooks/usePresence';

const Chat = () => {
  const router = useRouter();
  const {user} = useAuth();
  const {
    conversations,
    conversationsLoading,
    refreshConversations,
  } = useChat();
  const { presenceMap, getBatchPresence } = usePresence();

  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // ============================================================================
  // HANDLERS
  // ============================================================================

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshConversations();
    setRefreshing(false);
  },[refreshConversations]);

  const handleNewChat = () => {
    router.push('/friendsList?selectMode=chat');
  }

  // ============================================================================
  // SEARCH FILTER
  // ============================================================================

  const filteredConversations = conversations.filter((conv) => {
    if(!searchQuery.trim()) return true;
    
    const otherUser = conv.otherUser || {};
    return otherUser.name?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  useEffect(() => {
    const fetchPresence = async () => {
      const ids = conversations
        .map(conv => conv.otherUser?.id)
        .filter(Boolean);

      if (ids.length > 0) {
        await getBatchPresence(ids);
      }
    };

    fetchPresence();
  }, [conversations, getBatchPresence]);

  // ============================================================================
  // RENDER
  // ============================================================================
  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <Text style={styles.title}>Chat</Text>
        <TouchableOpacity
          style={styles.newChatButton}
          onPress={handleNewChat}
          activeOpacity={0.7}
        >
          <Icon name="edit" size={hp(2.8)} color={theme.colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Search bar */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={hp(2.2)} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm kiếm..."
          placeholderTextColor={theme.colors.textLight}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close" size={hp(2)} color={theme.colors.textLight} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (conversationsLoading) {
      return (
        <View style={styles.emptyContainer}>
          <Loading />
        </View>
      );
    }

    if (searchQuery.trim() && filteredConversations.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Icon name="search" size={hp(8)} color={theme.colors.gray} />
          <Text style={styles.emptyText}>Không tìm thấy cuộc trò chuyện</Text>
          <Text style={styles.emptySubtext}>
            Thử tìm kiếm với từ khóa khác
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Icon name="message" size={hp(8)} color={theme.colors.gray} />
        <Text style={styles.emptyText}>Chưa có cuộc trò chuyện</Text>
        <Text style={styles.emptySubtext}>
          Nhấn nút để bắt đầu chat với bạn bè
        </Text>
        <TouchableOpacity
          style={styles.startChatButton}
          onPress={handleNewChat}
        >
          <Text style={styles.startChatButtonText}>Bắt đầu chat</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderItem = ({ item }) => (
    <ConversationCard
      item={item}
      currentUserId={user?.id}
      presenceMap={presenceMap}
    />
  );

  return (
    <ScreenWrapper bg="white">
      <View style={[styles.container]}>
        {renderHeader()}

        <FlatList
          data={filteredConversations}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[theme.colors.primary]}
            />
          }
          contentContainerStyle={
            filteredConversations.length === 0 && styles.emptyList
          }
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenWrapper>
  )
}

export default Chat

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  header: {
    paddingHorizontal: wp(4),
    paddingBottom: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray + '30',
    backgroundColor: 'white',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp(1.5),
  },
  title: {
    fontSize: hp(3.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  newChatButton: {
    width: hp(4.5),
    height: hp(4.5),
    borderRadius: hp(2.25),
    backgroundColor: theme.colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray + '40',
    borderRadius: 20,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: hp(1.85),
    color: theme.colors.textDark,
  },
  emptyList: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(10),
    gap: 12,
  },
  emptyText: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginTop: hp(2),
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: hp(1.75),
    color: theme.colors.textLight,
    textAlign: 'center',
    lineHeight: hp(2.5),
  },
  startChatButton: {
    marginTop: hp(2),
    backgroundColor: theme.colors.primary,
    paddingHorizontal: wp(8),
    paddingVertical: hp(1.5),
    borderRadius: theme.radius.xl,
  },
  startChatButtonText: {
    color: 'white',
    fontSize: hp(1.85),
    fontWeight: theme.fonts.semibold,
  },
})