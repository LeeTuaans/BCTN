import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from '../../assets/icons';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import QuestionCard from '../../components/QuestionCard';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { hp, wp } from '../../helpers/common';
import { searchQuestionsByAI } from '../../services/aisearchService';
import { getQuestions } from '../../services/forumService';

const ForumSearch = () => {
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState('ai'); // 'ai' or 'keyword'
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // ============================================================================
  // SEARCH HANDLERS
  // ============================================================================

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      Alert.alert('Thông báo', 'Vui lòng nhập từ khóa tìm kiếm');
      return;
    }

    setLoading(true);
    setHasSearched(true);

    try {
      if (searchMode === 'ai') {
        await performAISearch();
      } else {
        await performKeywordSearch();
      }
    } catch (error) {
      console.log('Search error:', error);
      Alert.alert('Lỗi', 'Không thể tìm kiếm. Vui lòng thử lại.');
    }

    setLoading(false);
  };

  // AI Search
  const performAISearch = async () => {
    console.log('Performing AI search:', searchQuery);

    const res = await searchQuestionsByAI(searchQuery, {
      threshold: 0.4, // Lower threshold for more results
      limit: 20,
    });

    if (res.success) {
      setResults(res.data);
      console.log('Found results:', res.data.length);
    } else {
      Alert.alert('Lỗi AI Search', res.msg);
      setResults([]);
    }
  };

  // Keyword Search (fallback)
  const performKeywordSearch = async () => {
    console.log('Performing keyword search:', searchQuery);

    const res = await getQuestions({
      limit: 20,
      offset: 0,
      search: searchQuery,
    });

    if (res.success) {
      setResults(res.data);
      console.log('Found results:', res.data.length);
    } else {
      Alert.alert('Lỗi', res.msg);
      setResults([]);
    }
  };

  // Toggle search mode
  const toggleSearchMode = () => {
    setSearchMode((prev) => (prev === 'ai' ? 'keyword' : 'ai'));
    // Clear results when switching mode
    if (hasSearched) {
      setResults([]);
      setHasSearched(false);
    }
  };

  // Clear search
  const handleClear = () => {
    setSearchQuery('');
    setResults([]);
    setHasSearched(false);
  };

  // ============================================================================
  // RENDER ITEM
  // ============================================================================

  const renderItem = ({ item }) => {
    return (
      <View style={styles.resultItem}>
        {/* Similarity score (AI search only) */}
        {searchMode === 'ai' && item.similarity !== undefined && (
          <View style={styles.similarityBadge}>
            <Icon name="target" size={hp(1.6)} color={theme.colors.primary} strokeWidth={2.5} />
            <Text style={styles.similarityText}>
              {Math.round(item.similarity * 100)}% liên quan
            </Text>
          </View>
        )}

        <QuestionCard item={item} />
      </View>
    );
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header title="Tìm kiếm" mb={10} showBackButton />

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <View style={styles.searchInputContainer}>
            <Icon name="search" size={hp(2.2)} color={theme.colors.textLight} />
            <TextInput
              style={styles.searchInput}
              placeholder={
                searchMode === 'ai'
                  ? 'Hỏi gì cũng được, AI sẽ tìm...'
                  : 'Tìm kiếm theo từ khóa...'
              }
              placeholderTextColor={theme.colors.textLight}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={handleClear}>
                <Icon name="close" size={hp(2)} color={theme.colors.textLight} />
              </Pressable>
            )}
          </View>

          {/* Search Mode Toggle */}
          <View style={styles.modeToggle}>
            <Pressable
              style={[
                styles.modeButton,
                searchMode === 'keyword' && styles.modeButtonActive,
              ]}
              onPress={() => searchMode !== 'keyword' && toggleSearchMode()}
            >
              <Text
                style={[
                  styles.modeButtonText,
                  searchMode === 'keyword' && styles.modeButtonTextActive,
                ]}
              >
                Từ khóa
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.modeButton,
                styles.modeButtonAI,
                searchMode === 'ai' && styles.modeButtonActive,
              ]}
              onPress={() => searchMode !== 'ai' && toggleSearchMode()}
            >
              <Icon 
                name="sparkles" 
                size={hp(1.8)} 
                color={searchMode === 'ai' ? 'white' : theme.colors.primary}
                strokeWidth={2.5}
              />
              <Text
                style={[
                  styles.modeButtonText,
                  searchMode === 'ai' && styles.modeButtonTextActive,
                ]}
              >
                AI Search
              </Text>
            </Pressable>
          </View>

          {/* Search Button */}
          <Pressable
            style={[styles.searchButton, loading && styles.searchButtonDisabled]}
            onPress={handleSearch}
            disabled={loading}
          >
            {loading ? (
              <Loading />
            ) : (
              <>
                <Icon name="search" size={hp(2.2)} color="white" strokeWidth={2.5} />
                <Text style={styles.searchButtonText}>Tìm kiếm</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Info Box */}
        {searchMode === 'ai' && !hasSearched && (
          <View style={styles.infoBox}>
            <View style={styles.infoHeader}>
              <Icon name="lightbulb" size={hp(2)} color={theme.colors.primary} strokeWidth={2.5} />
              <Text style={styles.infoTitle}>AI Search hoạt động thế nào?</Text>
            </View>
            <Text style={styles.infoText}>
              • Hiểu ngữ nghĩa câu hỏi của bạn{'\n'}
              • Tìm câu hỏi tương tự dù dùng từ khác{'\n'}
              • Cho kết quả chính xác hơn từ khóa{'\n'}
              • Ví dụ: &quot;Cách học RN&quot; tìm được &quot;React Native tutorial&quot;
            </Text>
          </View>
        )}

        {/* Results */}
        {hasSearched && (
          <View style={styles.resultsContainer}>
            <Text style={styles.resultsHeader}>
              {loading
                ? 'Đang tìm kiếm...'
                : `Tìm thấy ${results.length} kết quả`}
            </Text>

            <FlatList
              data={results}
              renderItem={renderItem}
              keyExtractor={(item) => item.id.toString()}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.resultsList}
              ListEmptyComponent={
                !loading && (
                  <View style={styles.emptyContainer}>
                    <Icon 
                      name="search" 
                      size={hp(10)} 
                      color={theme.colors.gray} 
                      strokeWidth={1.5}
                    />
                    <Text style={styles.emptyTitle}>Không tìm thấy kết quả</Text>
                    <Text style={styles.emptyText}>
                      {searchMode === 'ai'
                        ? 'Thử đổi sang tìm kiếm từ khóa hoặc thay đổi câu hỏi'
                        : 'Thử đổi sang AI Search hoặc dùng từ khóa khác'}
                    </Text>
                  </View>
                )
              }
            />
          </View>
        )}

        {/* Initial State (chưa search) */}
        {!hasSearched && !loading && (
          <View style={styles.initialState}>
            <Icon 
              name="search" 
              size={hp(12)} 
              color={theme.colors.gray} 
              strokeWidth={1.5}
            />
            <Text style={styles.initialTitle}>
              {searchMode === 'ai' ? 'Tìm kiếm thông minh với AI' : 'Tìm kiếm theo từ khóa'}
            </Text>
            <Text style={styles.initialText}>
              {searchMode === 'ai'
                ? 'Nhập câu hỏi của bạn, AI sẽ tìm câu hỏi tương tự'
                : 'Nhập từ khóa để tìm kiếm trong tiêu đề và nội dung'}
            </Text>
          </View>
        )}
      </View>
    </ScreenWrapper>
  );
};

export default ForumSearch;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  searchContainer: {
    gap: hp(1.5),
    marginBottom: hp(2),
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderRadius: theme.radius.xl,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: hp(1.8),
    color: theme.colors.textDark,
  },
  modeToggle: {
    flexDirection: 'row',
    gap: 10,
  },
  modeButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: hp(1.2),
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.gray,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  modeButtonAI: {
    // Special styling for AI button
  },
  modeButtonActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  modeButtonText: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
  },
  modeButtonTextActive: {
    color: 'white',
  },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    paddingVertical: hp(1.8),
    borderRadius: theme.radius.xl,
  },
  searchButtonDisabled: {
    opacity: 0.6,
  },
  searchButtonText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: 'white',
  },
  infoBox: {
    backgroundColor: theme.colors.primary + '10',
    padding: wp(4),
    borderRadius: theme.radius.xl,
    marginBottom: hp(2),
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: hp(1),
  },
  infoTitle: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  infoText: {
    fontSize: hp(1.5),
    color: theme.colors.text,
    lineHeight: hp(2.2),
  },
  resultsContainer: {
    flex: 1,
  },
  resultsHeader: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginBottom: hp(1.5),
  },
  resultsList: {
    paddingBottom: hp(2),
  },
  resultItem: {
    marginBottom: hp(1),
  },
  similarityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary + '20',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
    alignSelf: 'flex-start',
    marginBottom: hp(0.5),
  },
  similarityText: {
    fontSize: hp(1.4),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: hp(10),
    paddingHorizontal: wp(8),
  },
  emptyTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginTop: hp(2),
    marginBottom: hp(1),
  },
  emptyText: {
    fontSize: hp(1.7),
    color: theme.colors.textLight,
    textAlign: 'center',
    lineHeight: hp(2.4),
  },
  initialState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: wp(8),
  },
  initialTitle: {
    fontSize: hp(2.4),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginTop: hp(2),
    marginBottom: hp(1),
    textAlign: 'center',
  },
  initialText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
    textAlign: 'center',
    lineHeight: hp(2.6),
  },
});