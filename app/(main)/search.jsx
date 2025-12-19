import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
  saveSearchHistory,
  searchUsers,
} from '../../services/searchService';

const Search = () => {
  const { user } = useAuth();
  const router = useRouter();

  // ===== STATES =====
  const [query, setQuery] = useState(''); // Từ khóa tìm kiếm
  const [allUsers, setAllUsers] = useState([]); // Tất cả users tìm được
  const [history, setHistory] = useState([]); // Lịch sử tìm kiếm
  const [loading, setLoading] = useState(false); // Trạng thái loading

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
  const handleSearch = async (shouldSaveHistory = false) => {
    if (!query.trim()) return;

    setLoading(true);
    const res = await searchUsers(query, user.id);
    if (res.success) {
      setAllUsers(res.data || []);
      if (shouldSaveHistory) {
        await saveSearchHistory(user.id, query.trim(), 'user', res.data.length);
      }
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
          // onSubmitEditing={Keyboard.dismiss}
          blurOnSubmit={true}
          onSubmitEditing={() => {
            Keyboard.dismiss();
            handleSearch(true); // truyền true để lưu search history
          }}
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
              // Navigate lại đến profile
              if (item.clickedItemType === 'user') {
                handleHistoryUserClick(item);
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
   * Render kết quả tìm kiếm - Chỉ hiển thị users
   */
  const renderSearchResults = () => {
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

    // Đã search → Show results
    return renderSearchResults();
  };

  // ===== MAIN RENDER =====
  return (
    <ScreenWrapper bg="white">
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.container}>
          {/* Header với Search Bar */}
          {renderHeader()}
          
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
});