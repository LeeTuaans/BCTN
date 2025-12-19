import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from '../../assets/icons';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import QuestionCard from '../../components/QuestionCard';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useForum } from '../../contexts/ForumContext';
import { useRealtime } from '../../contexts/RealtimeContext';
import { hp, wp } from '../../helpers/common';
import { generateAllMissingEmbeddings } from '../../services/aisearchService';
import { getCategories, getFaculties, getQuestionWithTags, getQuestions } from '../../services/forumService';

const ForumHome = () => {
  const {user} = useAuth();
  const router = useRouter();

  const {
    questions,
    setQuestions,
    hasMore,
    setHasMore,
    hasInitiallyLoaded,
    selectedFaculty,
    setSelectedFaculty,
    selectedCategory,
    setSelectedCategory,
    sortBy,
    setSortBy,
    faculties,
    setFaculties,
    categories,
    setCategories,
  } = useForum();

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showFacultyDropdown, setShowFacultyDropdown] = useState(false);
  const flatListRef = useRef(null);
  const loadingRef = useRef(false); // Track loading state synchronously
  const limitRef = useRef(0); // cap total fetched size
  const { setupChannel, cleanupChannel } = useRealtime();

  const [isGenerating, setIsGenerating] = useState(false);

  // ============================================================================
  // INIT: Load faculties & categories
  // ============================================================================
  useEffect(() => {
    loadFaculties();
    loadCategories();
  },[]);

  const loadFaculties = async () => {
    const res = await getFaculties();
    if(res.success) {
      setFaculties(res.data);
    }
  };

  const loadCategories = async (facultyId = null) => {
    const res = await getCategories(facultyId);
    if(res.success) {
      setCategories(res.data);
    }
  };

  // ============================================================================
  // LOAD QUESTIONS
  // ============================================================================
  useEffect(() => {
    if(!hasInitiallyLoaded.current) {
      loadQuestions(true);
      hasInitiallyLoaded.current = true;
    }
  },[]);

  //Reload when filters change
  useEffect(() => {
    if(hasInitiallyLoaded.current) {
      loadQuestions(true); // force reload when filter changes
    }
  },[selectedFaculty, selectedCategory, sortBy]);

  const loadQuestions = async (isFilterChange = false) => {
    // Dùng ref để check loading (sync) vì state là async
    if (loadingRef.current) return;

    // Nếu là filter change, reset và load lại từ đầu
    if (isFilterChange) {
      limitRef.current = 0;
      setHasMore(true);
      setQuestions([]); // Clear questions ngay để hiện loading
    } else {
      // Load more - check điều kiện hasMore
      if (!hasMore) return;
    }

    loadingRef.current = true;
    setLoading(true);
    // Cap fetched size to avoid ever-growing payloads
    const nextLimit = Math.min(limitRef.current + 5, 80);
    limitRef.current = nextLimit;

    try {
      const res = await getQuestions({
        limit: limitRef.current,
        offset: 0,
        faculty_id: selectedFaculty?.id || null,
        category_id: selectedCategory?.id || null,
        sort: sortBy,
      });

      if(res.success) {
        // Set hasMore dựa trên kết quả trả về
        const noMoreData = res.data.length === 0 || res.data.length < limitRef.current;
        setHasMore(!noMoreData);
        setQuestions(res.data);
      } else {
        setHasMore(false);
        Alert.alert('Lỗi', res.msg);
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  const refreshQuestions = async () => {
    setRefreshing(true);
    limitRef.current = 0;
    await loadQuestions(true);
    setRefreshing(false);
  };

  // ============================================================================
  // REAL-TIME UPDATES
  // ============================================================================
  useEffect(() => {
    setupChannel({
       name: 'forum_questions',
      table: 'forum_questions',
      event: '*',
      onChange: handleRealtimeEvent,
    });

    return () => {
      cleanupChannel('forum_questions');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[user?.id]);

  // Re-load when returning to this screen after it was cleared on blur
  useFocusEffect(
    useCallback(() => {
      if (!hasInitiallyLoaded.current || questions.length === 0) {
        loadQuestions(true);
        hasInitiallyLoaded.current = true;
      }
      return undefined;
    }, [questions.length])
  );

  // Reset state when leaving the screen to release memory
  useFocusEffect(
    useCallback(() => {
      return () => {
        limitRef.current = 0;
        setQuestions([]);
        setHasMore(true);
        hasInitiallyLoaded.current = false;
      };
    }, [setQuestions, setHasMore, hasInitiallyLoaded])
  );

  const upsertQuestionById = useCallback(async (questionId, prepend = true) => {
    const res = await getQuestionWithTags(questionId);
    if (!res.success || !res.data) return;

    setQuestions((prev) => {
      const exists = prev.some((q) => q.id === questionId);
      if (exists) {
        return prev.map((q) => (q.id === questionId ? { ...q, ...res.data } : q));
      }
      return prepend ? [res.data, ...prev] : [...prev, res.data];
    });
  }, [setQuestions]);

  const handleRealtimeEvent = useCallback(
    async (payload) => {
      const { eventType } = payload
      const newQuestion = payload.new
      const oldQuestion = payload.old

      if (eventType === 'INSERT' && newQuestion?.id) {
        if (newQuestion.status !== 'approved') return;
        await upsertQuestionById(newQuestion.id);
        return;
      }

      if (eventType === 'DELETE' && oldQuestion?.id) {
        setQuestions((prev) => prev.filter((q) => q.id !== oldQuestion.id));
        return;
      }

      if (eventType === 'UPDATE' && newQuestion?.id) {
        const newStatus = newQuestion.status
        const oldStatus = oldQuestion?.status

        if (newStatus !== 'approved') {
          if (oldStatus === 'approved') {
            setQuestions((prev) => prev.filter((q) => q.id !== newQuestion.id));
          }
          return;
        }

        if (oldStatus !== 'approved') {
          await upsertQuestionById(newQuestion.id);
          return;
        }

        setQuestions((prev) => prev.map((q) => (q.id === newQuestion.id ? { ...q, ...newQuestion } : q)));
      }
    }, [setQuestions, upsertQuestionById]);

    // ============================================================================
  // HANDLERS
  // ============================================================================
  const handleFacultySelect = (faculty) => {
    setSelectedFaculty(faculty);
    setSelectedCategory(null);
    setShowFacultyDropdown(false);
    loadCategories(faculty?.id || null);
  };

  const handleCategorySelect = (category) => {
    setSelectedCategory(category);
  };

  const handleSortChange = (sort) => {
    setSortBy(sort);
  };

  const handleAskQuestion = () => {
    router.push('/createQuestion');
  };

  const handleSearch = () => {
    router.push('/forumSearch');
  };

  const handleGenerateEmbeddings = async () => {
  setIsGenerating(true);
  console.log(' Bắt đầu generate embeddings...');
  
  try {
    const result = await generateAllMissingEmbeddings();
    console.log(' Kết quả:', result);
    
    if (result.success) {
      Alert.alert(
        'Thành công!', 
        `Đã tạo embeddings cho ${result.processed} questions`,
        [{ text: 'OK' }]
      );
    } else {
      Alert.alert('Lỗi', result.msg);
    }
  } catch (error) {
    console.log(' Lỗi:', error);
    Alert.alert('Lỗi', error.message);
  }
  
  setIsGenerating(false);
};

  // ============================================================================
  // RENDER
  // ============================================================================
  const currentFacultyName = selectedFaculty
    ? ` ${selectedFaculty.name}`
    : ' Tất cả lĩnh vực';

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        {/* Header */}
        <Header title="Diễn đàn" mb={10} />

        {/* Search button */}
        <Pressable style={styles.searchButton} onPress={handleSearch}>
          <Icon name="search" size={hp(2.2)} color={theme.colors.text} strokeWidth={2} />
          <Text style={styles.searchText}>Tìm kiếm bằng AI...</Text>
        </Pressable>

        

        {/* Faculty Dropdown */}
        <Pressable
          style={styles.facultyDropdown}
          onPress={() => setShowFacultyDropdown(!showFacultyDropdown)}
        >
          <Text style={styles.facultyText}>{currentFacultyName}</Text>
          <Icon
            name={showFacultyDropdown ? 'arrowUp' : 'arrowDown'}
            size={hp(2)}
            color={theme.colors.text}
            strokeWidth={2.5}
          />
        </Pressable>

        {/* Faculty Dropdown List */}
        {showFacultyDropdown && (
          <View style={styles.dropdownList}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Pressable
                style={styles.dropdownItem}
                onPress={() => handleFacultySelect(null)}
              >
                <Text style={styles.dropdownItemText}>Tất cả lĩnh vực</Text>
              </Pressable>
              {faculties.map((faculty) => (
                <Pressable
                  key={faculty.id}
                  style={styles.dropdownItem}
                  onPress={() => handleFacultySelect(faculty)}
                >
                  <Text style={styles.dropdownItemText}>
                     {faculty.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Categories Horizontal Scroll */}
        {categories.length > 0 && (
          <View style={styles.categoriesWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoriesContent}
            >
            <Pressable
              style={[
                styles.categoryChip,
                !selectedCategory && styles.categoryChipActive,
              ]}
              onPress={() => handleCategorySelect(null)}
            >
              <Text
                style={[
                  styles.categoryChipText,
                  !selectedCategory && styles.categoryChipTextActive,
                ]}
              >
                Tất cả
              </Text>
            </Pressable>
            {categories.map((category) => {
              const isSelected = selectedCategory?.id === category.id;
              return (
                <Pressable
                  key={category.id}
                  style={[
                    styles.categoryChip,
                    isSelected 
                      ? { backgroundColor: category.color, borderColor: category.color }
                      : { backgroundColor: category.color + '15', borderColor: category.color + '40' },
                    isSelected && styles.categoryChipSelected,
                  ]}
                  onPress={() => handleCategorySelect(category)}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      isSelected 
                        ? { color: 'white', fontWeight: '600' }
                        : { color: category.color },
                    ]}
                  >
                    {category.name}
                  </Text>
                </Pressable>
              );
            })}
            </ScrollView>
          </View>
        )}
        <Pressable 
          style={styles.popularTagsButton}
          onPress={() => router.push('/popularTags')}
        >
          <Icon name="target" size={hp(2)} color={theme.colors.primary} strokeWidth={2.2} />
          <Text style={styles.popularTagsText}>Tags phổ biến</Text>
        </Pressable>

        {/* Sort Tabs */}
        <View style={styles.sortTabs}>
          <Pressable
            style={[styles.sortTab, sortBy === 'recent' && styles.sortTabActive]}
            onPress={() => handleSortChange('recent')}
          >
            <Text
              style={[styles.sortTabText, sortBy === 'recent' && styles.sortTabTextActive]}
            >
              Mới nhất
            </Text>
          </Pressable>
          <Pressable
            style={[styles.sortTab, sortBy === 'top' && styles.sortTabActive]}
            onPress={() => handleSortChange('top')}
          >
            <Text style={[styles.sortTabText, sortBy === 'top' && styles.sortTabTextActive]}>
              Top
            </Text>
          </Pressable>
          <Pressable
            style={[styles.sortTab, sortBy === 'unanswered' && styles.sortTabActive]}
            onPress={() => handleSortChange('unanswered')}
          >
            <Text
              style={[
                styles.sortTabText,
                sortBy === 'unanswered' && styles.sortTabTextActive,
              ]}
            >
              Chưa trả lời
            </Text>
          </Pressable>
        </View>

        {/* Questions List */}
        <FlatList
          ref={flatListRef}
          data={questions}
          refreshing={refreshing}
          onRefresh={refreshQuestions}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => <QuestionCard item={item} />}
          onEndReached={() => {
            // Chỉ load more khi có data và còn có thể load thêm
            if (questions.length > 0 && hasMore && !loadingRef.current) {
              loadQuestions(false);
            }
          }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            loading ? (
              <View style={{ marginVertical: 200 }}>
                <Loading />
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>Chưa có câu hỏi nào</Text>
              </View>
            )
          }
          ListFooterComponent={
            questions.length > 0 && hasMore && !loading ? (
              <View style={{ marginVertical: 30 }}>
                <Loading />
              </View>
            ) : questions.length > 0 && !hasMore ? (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noMoreText}>Không còn câu hỏi nào</Text>
              </View>
            ) : null
          }
        />

        {/* Floating Ask Button */}
        <Pressable style={styles.floatingButton} onPress={handleAskQuestion}>
          <Icon name="plus" size={hp(3)} color="white" strokeWidth={3} />
        </Pressable>

        {/* Floating Saved Questions Button */}
        <Pressable 
          style={styles.floatingSavedButton} 
          onPress={() => router.push('/savedQuestions')}
        >
          <Icon name="save" size={hp(2.5)} color="white" strokeWidth={2.5} />
        </Pressable>
      </View>
    </ScreenWrapper>
  )
}

export default ForumHome

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderRadius: theme.radius.xl,
    marginHorizontal: wp(4),
    marginBottom: hp(1.5),
    gap: 10,
  },
  searchText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
  },
  facultyDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.gray,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderRadius: theme.radius.xl,
    marginHorizontal: wp(4),
    marginBottom: hp(1.5),
  },
  facultyText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  dropdownList: {
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    marginHorizontal: wp(4),
    marginBottom: hp(1.5),
    maxHeight: hp(30),
    borderWidth: 1,
    borderColor: theme.colors.gray,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  dropdownItem: {
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  dropdownItemText: {
    fontSize: hp(1.7),
    color: theme.colors.text,
  },
  categoriesWrapper: {
    marginBottom: hp(1.5),
  },
  categoriesContent: {
    paddingHorizontal: wp(4),
    paddingVertical: hp(0.5),
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.xl,
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  categoryChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  categoryChipSelected: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  categoryIcon: {
    fontSize: hp(1.6),
  },
  categoryChipText: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.medium,
    color: theme.colors.text,
  },
  categoryChipTextActive: {
    color: 'white',
    fontWeight: '600',
  },
  sortTabs: {
    flexDirection: 'row',
    marginHorizontal: wp(4),
    marginBottom: hp(1.5),
    gap: 8,
  },
  sortTab: {
    flex: 1,
    paddingVertical: hp(1),
    alignItems: 'center',
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.gray,
  },
  sortTabActive: {
    backgroundColor: theme.colors.primary,
  },
  sortTabText: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.medium,
    color: theme.colors.text,
  },
  sortTabTextActive: {
    color: 'white',
  },
  listContent: {
    paddingHorizontal: wp(4),
    paddingTop: hp(1),
    paddingBottom: hp(10),
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: hp(10),
  },
  emptyText: {
    fontSize: hp(2),
    color: theme.colors.textLight,
  },
  noMoreText: {
    fontSize: hp(1.8),
    textAlign: 'center',
    color: theme.colors.textLight,
  },
  floatingButton: {
    position: 'absolute',
    bottom: hp(10),
    zIndex: 999,
    right: wp(4),
    width: hp(7),
    height: hp(7),
    borderRadius: hp(3.5),
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  floatingSavedButton: {
    position: 'absolute',
    bottom: hp(19),
    zIndex: 999,
    right: wp(4),
    width: hp(6),
    height: hp(6),
    borderRadius: hp(3),
    backgroundColor: theme.colors.rose,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  popularTagsButton: {
  flexDirection: 'row',
  alignItems: 'center',
  paddingVertical: hp(1.4),
  paddingHorizontal: wp(4),
  backgroundColor: '#F8F9FA',
  marginHorizontal: wp(4),
  borderRadius: theme.radius.lg,
  gap: 10,

  // Shadow nhẹ giúp nổi bật (iOS + Android)
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 6,
  elevation: 3,

  marginBottom: hp(1.5),
},
popularTagsText: {
  fontSize: hp(1.75),
  fontWeight: theme.fonts.medium,
  color: theme.colors.textDark,
},
})