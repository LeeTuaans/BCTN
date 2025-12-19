import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import QuestionCard from '../../components/QuestionCard';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { hp, wp } from '../../helpers/common';
import { getQuestionsByTag, getTagById } from '../../services/forumService';

const TagQuestions = () => {
  const params = useLocalSearchParams();
  const tagId = params.tagId;
  const tagName = params.tagName; // For display in header

  const [questions, setQuestions] = useState([]);
  const [tag, setTag] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  
  const offset = useRef(0);
  const flatListRef = useRef(null);

  useEffect(() => {
    if (tagId) {
      loadTagInfo();
      loadQuestions();
    }
  }, [tagId]);

  const loadTagInfo = async () => {
    const res = await getTagById(tagId);
    if (res.success) {
      setTag(res.data);
    }
  };

  const loadQuestions = async () => {
    if (!hasMore && offset.current > 0) return;

    const res = await getQuestionsByTag(tagId, {
      limit: 20,
      offset: offset.current,
      sort: 'recent',
    });

    if (res.success) {
      if (offset.current === 0) {
        setQuestions(res.data);
      } else {
        setQuestions(prev => [...prev, ...res.data]);
      }

      offset.current += res.data.length;
      setHasMore(res.data.length === 20);
    } else {
      Alert.alert('Lỗi', res.msg);
    }

    setLoading(false);
    setRefreshing(false);
  };

  const refreshQuestions = async () => {
    setRefreshing(true);
    offset.current = 0;
    setHasMore(true);
    await loadQuestions();
  };

  const handleQuestionPress = (item) => {
    router.push({
      pathname: '/questionDetail',
      params: { questionId: item.id }
    });
  };

  const renderQuestion = ({ item }) => (
    <QuestionCard 
      item={item} 
      onPress={() => handleQuestionPress(item)}
    />
  );

  if (!tagId) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <Header title="Tag không hợp lệ" showBackButton />
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header 
          title={`#${tagName || 'Tag'}`} 
          showBackButton 
          mb={10} 
        />

        {/* Tag info */}
        {tag && (
          <View 
            style={[
              styles.tagInfo,
              { backgroundColor: (tag.color || theme.colors.primary) + '10' }
            ]}
          >
            <View style={styles.tagHeader}>
              <Text 
                style={[
                  styles.tagTitle,
                  { color: tag.color || theme.colors.primary }
                ]}
              >
                #{tag.name}
              </Text>
              <View 
                style={[
                  styles.countBadge,
                  { backgroundColor: tag.color || theme.colors.primary }
                ]}
              >
                <Text style={styles.countText}>{tag.question_count}</Text>
              </View>
            </View>
            
            {tag.description && (
              <Text style={styles.tagDescription}>
                {tag.description}
              </Text>
            )}
          </View>
        )}

        {/* Questions list */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <Loading />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={questions}
            renderItem={renderQuestion}
            keyExtractor={(item) => item.id.toString()}
            refreshing={refreshing}
            onRefresh={refreshQuestions}
            onEndReached={loadQuestions}
            onEndReachedThreshold={0.5}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  Chưa có câu hỏi nào với tag này
                </Text>
              </View>
            }
            ListFooterComponent={
              hasMore && questions.length > 0 ? (
                <View style={styles.footerLoader}>
                  <Loading />
                </View>
              ) : questions.length > 0 ? (
                <View style={styles.footer}>
                  <Text style={styles.footerText}>Không còn câu hỏi nào</Text>
                </View>
              ) : null
            }
          />
        )}
      </View>
    </ScreenWrapper>
  );
};

export default TagQuestions;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  tagInfo: {
    padding: wp(4),
    borderRadius: theme.radius.xl,
    marginBottom: hp(2),
  },
  tagHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: hp(0.5),
  },
  tagTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    flex: 1,
  },
  countBadge: {
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.5),
    borderRadius: theme.radius.md,
    minWidth: hp(4),
    alignItems: 'center',
  },
  countText: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.bold,
    color: 'white',
  },
  tagDescription: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    marginTop: hp(0.5),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: hp(2),
  },
  emptyContainer: {
    paddingTop: hp(10),
    alignItems: 'center',
  },
  emptyText: {
    fontSize: hp(2),
    color: theme.colors.textLight,
  },
  footerLoader: {
    marginVertical: hp(2),
  },
  footer: {
    marginVertical: hp(3),
    alignItems: 'center',
  },
  footerText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
});