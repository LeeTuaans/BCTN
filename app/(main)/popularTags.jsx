import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { hp, wp } from '../../helpers/common';
import { getPopularTags } from '../../services/forumService';

const PopularTags = () => {
  const router = useRouter();
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTags();
  }, []);

  const loadTags = async () => {
    setLoading(true);
    const res = await getPopularTags(50); // Top 50 tags
    
    if (res.success) {
      setTags(res.data);
    }
    
    setLoading(false);
  };

  const handleTagPress = (tag) => {
    router.push({
      pathname: '/tagQuestions',
      params: { 
        tagId: tag.id,
        tagName: tag.name
      }
    });
  };

  const renderTag = ({ item }) => (
    <Pressable 
      style={({ pressed }) => [
        styles.tagCard,
        { 
          backgroundColor: (item.color || theme.colors.primary) + '10',
          opacity: pressed ? 0.7 : 1 
        }
      ]}
      onPress={() => handleTagPress(item)}
    >
      <View style={styles.tagHeader}>
        <Text 
          style={[
            styles.tagName,
            { color: item.color || theme.colors.primary }
          ]}
        >
          #{item.name}
        </Text>
        <View 
          style={[
            styles.countBadge,
            { backgroundColor: item.color || theme.colors.primary }
          ]}
        >
          <Text style={styles.countText}>{item.question_count}</Text>
        </View>
      </View>
      
      {item.description && (
        <Text style={styles.tagDescription} numberOfLines={2}>
          {item.description}
        </Text>
      )}
    </Pressable>
  );

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header title="Tags phổ biến" showBackButton mb={10} />

        <View style={styles.description}>
          <Text style={styles.descriptionText}>
            Khám phá các chủ đề được thảo luận nhiều nhất
          </Text>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <Loading />
          </View>
        ) : (
          <FlatList
            data={tags}
            renderItem={renderTag}
            keyExtractor={(item) => item.id.toString()}
            numColumns={2}
            columnWrapperStyle={styles.row}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>Chưa có tags nào</Text>
              </View>
            }
          />
        )}
      </View>
    </ScreenWrapper>
  );
};

export default PopularTags;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  description: {
    backgroundColor: theme.colors.primary + '10',
    padding: wp(3),
    borderRadius: theme.radius.lg,
    marginBottom: hp(2),
  },
  descriptionText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: hp(2),
  },
  row: {
    justifyContent: 'space-between',
    marginBottom: hp(1.5),
  },
  tagCard: {
    width: '48%',
    padding: wp(3),
    borderRadius: theme.radius.xl,
    minHeight: hp(10),
    justifyContent: 'space-between',
  },
  tagHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: hp(0.5),
  },
  tagName: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.bold,
    flex: 1,
  },
  countBadge: {
    paddingHorizontal: wp(2),
    paddingVertical: hp(0.3),
    borderRadius: theme.radius.sm,
    minWidth: hp(3),
    alignItems: 'center',
  },
  countText: {
    fontSize: hp(1.3),
    fontWeight: theme.fonts.bold,
    color: 'white',
  },
  tagDescription: {
    fontSize: hp(1.4),
    color: theme.colors.text,
    marginTop: hp(0.5),
  },
  emptyContainer: {
    paddingTop: hp(10),
    alignItems: 'center',
  },
  emptyText: {
    fontSize: hp(2),
    color: theme.colors.textLight,
  },
});