import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from 'react-native';
import Icon from '../../assets/icons';
import Avatar from '../../components/Avatar';
import GroupCard from '../../components/GroupCard';
import Loading from '../../components/Loading';
import ScreenWrapper from '../../components/ScreenWrapper';
import UserCard from '../../components/UserCard';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { hp, wp } from '../../helpers/common';
import {
  clearSearchHistory,
  deleteSearchHistoryItem,
  getSearchHistory,
  saveClickedItem,
  searchAll
} from '../../services/searchService';

const Search = () => {
  const { user } = useAuth();
  const router = useRouter();

  // ===== STATES =====
  const [query, setQuery] = useState(''); // Từ khóa tìm kiếm
  const [allUsers, setAllUsers] = useState([]); // Tất cả users tìm được
  const [allGroups, setAllGroups] = useState([]); // Tất cả groups tìm được
  const [history, setHistory] = useState([]); // Lịch sử tìm kiếm
  const [loading, setLoading] = useState(false); // Trạng thái loading
  
  // ✅ 3 Tabs: 'all' | 'users' | 'groups'
  const [activeTab, setActiveTab] = useState('all'); // Tab mặc định: Tất cả

  // ===== LOAD DỮ LIỆU BAN ĐẦU =====
  useEffect(() => {
    loadHistory(); // Load lịch sử tìm kiếm
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [])
  );

  // ===== DEBOUNCED SEARCH =====
  // Tự động tìm kiếm sau 300ms khi user ngừng gõ
  useEffect(() => {
    const delaySearch = setTimeout(() => {
      if (query.trim()) {
        handleSearch();
      } else {
        // Clear results khi xóa query
        setAllUsers([]);
        setAllGroups([]);
        loadHistory();
      }
    }, 300);

    // Cleanup: Hủy timeout cũ khi query thay đổi
    return () => clearTimeout(delaySearch);
  }, [query]);

  /**
   * Load lịch sử tìm kiếm từ database
   */
  const loadHistory = async () => {
    const res = await getSearchHistory(user.id);
    if (res.success) {
      setHistory(res.data);
    }
  };

  /**
   * Xử lý tìm kiếm - Tìm CẢ users VÀ groups cùng lúc
   */
  const handleSearch = async () => {
    if (!query.trim()) return;

    setLoading(true);

    // ✅ Gọi searchAll - tìm cả 2 loại cùng lúc
    const res = await searchAll(query, user.id);

    if (res.success) {
      setAllUsers(res.users || []);
      setAllGroups(res.groups || []);
      // Reload lịch sử để cập nhật query mới
      loadHistory();
    } else {
      Alert.alert('Lỗi', res.msg || 'Không thể tìm kiếm');
    }
    
    setLoading(false);
  };

  /**
   * Click vào history item → điền vào search box
   */
  const handleHistoryItemClick = (historyQuery) => {
    setQuery(historyQuery);
  };

  /**
   * Xóa 1 item trong lịch sử
   */
  const handleDeleteHistoryItem = async (historyId) => {
    const res = await deleteSearchHistoryItem(historyId);
    if (res.success) {
      setHistory(prev => prev.filter(h => h.id !== historyId));
    }
  };

  /**
   * Xóa toàn bộ lịch sử tìm kiếm
   */
  const handleClearHistory = async () => {
    Alert.alert(
      'Xác nhận',
      'Bạn có chắc muốn xóa toàn bộ lịch sử tìm kiếm?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            const res = await clearSearchHistory(user.id);
            if (res.success) {
              setHistory([]);
            }
          }
        }
      ]
    );
  };

  /**
   * Click vào user → Lưu history → Navigate to profile
   */
  const handleUserPress = async (clickedUser) => {
    await saveClickedItem(
      user.id,
      query,
      {
        type: 'user',
        id: clickedUser.id,
        name: clickedUser.name,
        image: clickedUser.image
      }
    );

    // Navigate to profile
    router.push(`/userProfile?userId=${clickedUser.id}`);
  };

  /**
   * Click vào group → Lưu history → Navigate to group page
   */
  const handleGroupPress = async (clickedGroup) => {
    //Lưu clicked item vào history
    await saveClickedItem(
          user.id,
          query,
          {
            type: 'group',
            id: clickedGroup.id,
            name: clickedGroup.name,
            image: clickedGroup.image
          }
        );

        // TODO: Navigate khi có group feature
            Alert.alert('Coming Soon', 'Tính năng Nhóm đang được phát triển');
            // router.push(`/groupProfile?groupId=${clickedGroup.id}`);
  };

  /**
 * Click vào user từ HISTORY → Update timestamp → Navigate
 */
const handleHistoryUserClick = async (historyItem) => {
  await saveClickedItem(
    user.id,
    historyItem.searchQuery || '',
    {
      type: 'user',
      id: historyItem.clickedItemId,
      name: historyItem.clickedItemName,
      image: historyItem.clickedItemImage
    }
  );
  router.push(`/userProfile?userId=${historyItem.clickedItemId}`);
};

/**
 * Click vào group từ HISTORY → Update timestamp → Navigate
 */
const handleHistoryGroupClick = async (historyItem) => {
  await saveClickedItem(
    user.id,
    historyItem.searchQuery || '',
    {
      type: 'group',
      id: historyItem.clickedItemId,
      name: historyItem.clickedItemName,
      image: historyItem.clickedItemImage
    }
  );
  Alert.alert('Coming Soon', 'Tính năng Nhóm đang được phát triển');
};

  // ===== RENDER COMPONENTS =====

  /**
   * Render header với search bar
   */
  const renderHeader = () => (
    <View style={styles.header}>
      {/* Back button */}
      <TouchableOpacity 
        onPress={() => router.back()}
        style={styles.backButton}
      >
        <Icon name="arrowLeft" size={hp(3)} strokeWidth={2.5} color={theme.colors.text} />
      </TouchableOpacity>

      {/* Search input */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={hp(2.2)} strokeWidth={2.5} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm kiếm..."
          placeholderTextColor={theme.colors.textLight}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoFocus
          returnKeyType="search"
          onSubmitEditing={Keyboard.dismiss}
          blurOnSubmit={true}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')}>
            <Icon name="close" size={hp(2.2)} strokeWidth={2.5} color={theme.colors.textLight} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  /**
   * Render 3 tabs: Tất cả | Người dùng | Nhóm
   */
  const renderTabs = () => (
    <View style={styles.tabsContainer}>
      <TouchableOpacity
        style={[styles.tab, activeTab === 'all' && styles.tabActive]}
        onPress={() => setActiveTab('all')}
      >
        <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
          Tất cả
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.tab, activeTab === 'users' && styles.tabActive]}
        onPress={() => setActiveTab('users')}
      >
        <Text style={[styles.tabText, activeTab === 'users' && styles.tabTextActive]}>
          Người dùng
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.tab, activeTab === 'groups' && styles.tabActive]}
        onPress={() => setActiveTab('groups')}
      >
        <Text style={[styles.tabText, activeTab === 'groups' && styles.tabTextActive]}>
          Nhóm
        </Text>
      </TouchableOpacity>
    </View>
  );

  /**
   * Render history item - Có thể là query hoặc clicked item
   */
  const renderHistoryItem = ({item}) => {
    // Nếu là CLICKED ITEM (có clickedItemId)
    if(item.clickedItemId){
      return (
        <View style={styles.historyItem}>
          <TouchableOpacity
            style={styles.historyItemContent}
            onPress={() => {
              // Navigate lại đến profile/group
              if (item.clickedItemType === 'user') {
                handleHistoryUserClick(item);
              } else {
                handleHistoryGroupClick(item);
              }
            }}
          >
            {/* Avatar */}
            <Avatar
              uri={item.clickedItemImage}
              size={hp(5)}
              rounded={theme.radius.md}
            />
            
            <View style={styles.historyItemTextContainer}>
              <Text style={styles.historyItemText}>{item.clickedItemName}</Text>
              <Text style={styles.historyItemMeta}>
                {item.clickedItemType === 'user' ? 'Hồ sơ' : 'Nhóm'}
                {item.searchQuery && ` · Từ "${item.searchQuery}"`}
              </Text>
            </View>
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => handleDeleteHistoryItem(item.id)}>
            <Icon name="close" size={hp(2)} strokeWidth={2} color={theme.colors.textLight} />
          </TouchableOpacity>
        </View>
      );
    }

    // Nếu là SEARCH QUERY (không có clickedItemId)
    return (
      <View style={styles.historyItem}>
        <TouchableOpacity
          style={styles.historyItemContent}
          onPress={() => handleHistoryItemClick(item.searchQuery)}
        >
          <Icon name="search" size={hp(2)} strokeWidth={2} color={theme.colors.textLight} />
          <View style={styles.historyItemTextContainer}>
            <Text style={styles.historyItemText}>{item.searchQuery}</Text>
            <Text style={styles.historyItemMeta}>
              {item.resultCount} kết quả
            </Text>
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity onPress={() => handleDeleteHistoryItem(item.id)}>
          <Icon name="close" size={hp(2)} strokeWidth={2} color={theme.colors.textLight} />
        </TouchableOpacity>
      </View>
    );
  };

  /**
   * Render lịch sử tìm kiếm (khi chưa nhập gì)
   */
  const renderHistory = () => (
    <View style={styles.historyContainer}>
      <View style={styles.historyHeader}>
        <Text style={styles.historyTitle}>Tìm kiếm gần đây</Text>
        {history.length > 0 && (
          <TouchableOpacity onPress={handleClearHistory}>
            <Text style={styles.clearButton}>Xóa tất cả</Text>
          </TouchableOpacity>
        )}
      </View>

      {history.length === 0 ? (
        <Text style={styles.emptyText}>Chưa có lịch sử</Text>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderHistoryItem}
          onScrollBeginDrag={() => Keyboard.dismiss()}
        />
      )}
    </View>
  );

  /**
   * Render TAB "TẤT CẢ" - Show cả Users và Groups theo sections
   */
  const renderAllTab = () => {
    const hasUsers = allUsers.length > 0;
    const hasGroups = allGroups.length > 0;

    if (!hasUsers && !hasGroups) {
      return renderEmptyState();
    }

    // Show top 3 của mỗi loại
    const topUsers = allUsers.slice(0, 3);
    const topGroups = allGroups.slice(0, 3);

    return (
      <View style={styles.allTabContainer}>
        {/* Section: NGƯỜI DÙNG */}
        {hasUsers && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                NGƯỜI DÙNG ({allUsers.length})
              </Text>
              {allUsers.length > 3 && (
                <TouchableOpacity onPress={() => setActiveTab('users')}>
                  <Text style={styles.seeAllButton}>Xem tất cả</Text>
                </TouchableOpacity>
              )}
            </View>
            {topUsers.map((item) => (
              <UserCard
                key={item.id}
                user={item}
                onPress={() => handleUserPress(item)}
              />
            ))}
          </View>
        )}

        {/* Section: NHÓM */}
        {hasGroups && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                NHÓM ({allGroups.length})
              </Text>
              {allGroups.length > 3 && (
                <TouchableOpacity onPress={() => setActiveTab('groups')}>
                  <Text style={styles.seeAllButton}>Xem tất cả</Text>
                </TouchableOpacity>
              )}
            </View>
            {topGroups.map((item) => (
              <GroupCard
                key={item.id}
                group={item}
                onPress={() => handleGroupPress(item)}
              />
            ))}
          </View>
        )}
      </View>
    );
  };

  /**
   * Render TAB "NGƯỜI DÙNG" - Chỉ show users
   */
  const renderUsersTab = () => {
    if (allUsers.length === 0) {
      return renderEmptyState();
    }

    return (
      <View style={styles.resultsContainer}>
        <Text style={styles.resultsCount}>
          {allUsers.length} kết quả
        </Text>
        <FlatList
          data={allUsers}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <UserCard
              user={item}
              onPress={() => handleUserPress(item)}
            />
          )}
          showsVerticalScrollIndicator={false}
          onScrollBeginDrag={() => Keyboard.dismiss()}
        />
      </View>
    );
  };

  /**
   * Render TAB "NHÓM" - Show "Coming soon" message
   */
  const renderGroupsTab = () => {
    // Groups feature chưa làm
    if (allGroups.length === 0) {
      return (
        <View style={styles.comingSoonContainer}>
          <Icon name="user" size={hp(8)} strokeWidth={1.5} color={theme.colors.textLight} />
          <Text style={styles.comingSoonTitle}>Tính năng Nhóm</Text>
          <Text style={styles.comingSoonText}>
            Đang được phát triển và sẽ ra mắt sớm
          </Text>
        </View>
      );
    }

    // Nếu có groups (tương lai)
    return (
      <View style={styles.resultsContainer}>
        <Text style={styles.resultsCount}>
          {allGroups.length} kết quả
        </Text>
        <FlatList
          data={allGroups}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <GroupCard
              group={item}
              onPress={() => handleGroupPress(item)}
            />
          )}
          showsVerticalScrollIndicator={false}
          onScrollBeginDrag={() => Keyboard.dismiss()}
        />
      </View>
    );
  };

  /**
   * Render empty state (không có kết quả)
   */
  const renderEmptyState = () => (
    <View style={styles.emptyStateContainer}>
      <Icon name="search" size={hp(8)} strokeWidth={1.5} color={theme.colors.textLight} />
      <Text style={styles.emptyStateText}>
        Không tìm thấy kết quả cho &quot;{query}&quot;
      </Text>
    </View>
  );

  /**
   * Render content dựa theo activeTab
   */
  const renderContent = () => {
    // Loading state
    if (loading) {
      return (
        <View style={styles.centerContainer}>
          <Loading />
        </View>
      );
    }

    // Chưa search → Show history
    if (!query.trim()) {
      return renderHistory();
    }

    // Đã search → Show results theo tab
    switch (activeTab) {
      case 'all':
        return renderAllTab();
      case 'users':
        return renderUsersTab();
      case 'groups':
        return renderGroupsTab();
      default:
        return null;
    }
  };

  // ===== MAIN RENDER =====
  return (
    <ScreenWrapper bg="white">
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.container}>
          {/* Header với Search Bar */}
          {renderHeader()}
          
          {/* Tabs - Chỉ hiện khi đã search */}
          {query.trim() && renderTabs()}
          
          {/* Content */}
          {renderContent()}
        </View>
      </TouchableWithoutFeedback>
    </ScreenWrapper>
  );
};

export default Search;

// ===== STYLES =====
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    gap: wp(2),
  },
  backButton: {
    padding: hp(0.5),
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray,
    paddingHorizontal: wp(3),
    paddingVertical: hp(1),
    borderRadius: theme.radius.xl,
    gap: wp(2),
  },
  searchInput: {
    flex: 1,
    fontSize: hp(1.8),
    color: theme.colors.text,
  },

  // Tabs
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: wp(4),
    marginBottom: hp(2),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  tab: {
    flex: 1,
    paddingVertical: hp(1.2),
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: theme.colors.primary,
  },
  tabText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.medium,
  },
  tabTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.fonts.semibold,
  },

  // History
  historyContainer: {
    paddingHorizontal: wp(4),
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: hp(2),
  },
  historyTitle: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  clearButton: {
    fontSize: hp(1.6),
    color: theme.colors.rose,
    fontWeight: theme.fonts.medium,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  historyItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(3),
  },
  historyItemTextContainer: {
    flex: 1,
  },
  historyItemText: {
    fontSize: hp(1.8),
    color: theme.colors.text,
  },
  historyItemMeta: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginTop: hp(0.3),
  },

  // Tab "Tất cả" - Sections
  allTabContainer: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  section: {
    marginBottom: hp(3),
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: hp(1.5),
  },
  sectionTitle: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    letterSpacing: 0.5,
  },
  seeAllButton: {
    fontSize: hp(1.6),
    color: theme.colors.primary,
    fontWeight: theme.fonts.medium,
  },

  // Results
  resultsContainer: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  resultsCount: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    marginBottom: hp(1.5),
  },

  // Empty States
  emptyText: {
    fontSize: hp(1.8),
    textAlign: 'center',
    color: theme.colors.textLight,
    marginTop: hp(2),
  },
  emptyStateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(8),
  },
  emptyStateText: {
    fontSize: hp(2),
    textAlign: 'center',
    color: theme.colors.textLight,
    marginTop: hp(2),
  },

  // Coming Soon
  comingSoonContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(8),
  },
  comingSoonTitle: {
    fontSize: hp(2.5),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginTop: hp(2),
  },
  comingSoonText: {
    fontSize: hp(1.8),
    textAlign: 'center',
    color: theme.colors.textLight,
    marginTop: hp(1),
  },
});