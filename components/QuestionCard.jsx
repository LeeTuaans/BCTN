import { useRouter } from 'expo-router';
import moment from 'moment/moment';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import Avatar from './Avatar';

const QuestionCard = ({ item, onPress }) => {
  const router = useRouter();

  // format time
  const createdAt = moment(item?.created_at).fromNow();

  //Navigate to question detail
  const handlePress = () => {
    if (typeof onPress === 'function') {
      onPress(item);
      return;
    }

    const targetId = item?.id ?? item?.question_id ?? item?.questionId;
    if (!targetId) {
      Alert.alert('Không thể mở câu hỏi', 'Thiếu ID câu hỏi để xem chi tiết.');
      return;
    }

    router.push({
      pathname: '/questionDetail',
      params: { questionId: String(targetId) },
    });
  };

  const handleTagPress = (tagId, tagName) => {
    router.push({
      pathname: '/tagQuestions',
      params: {tagId, tagName}
    });
  };

  // get category info
  const category = item?.category || {};
  const faculty = item?.faculty || {};
  
  return (
    <Pressable style={styles.container} onPress={handlePress}>
      {/* Category badge */}
      <View style={[styles.categoryBadge, { backgroundColor: category.color + '20' }]}>
        <Text style={[styles.categoryText, { color: category.color || theme.colors.primary }]}>
          {category.name}
        </Text>
      </View>

      {/* Title */}
      <Text style={styles.title} numberOfLines={2}>
        {item.title}
      </Text>

      {/* Body preview */}
      <Text style={styles.bodyPreview} numberOfLines={2}>
        {item.body.replace(/<[^>]*>/g, '')}
      </Text>

      {/* Tags - NOW CLICKABLE! */}
      {item.tags && item.tags.length > 0 && (
        <View style={styles.tagsContainer}>
          {item.tags.slice(0, 3).map((tag, index) => (
            <Pressable
              key={tag.id || index}
              style={({ pressed }) => [
                styles.tag,
                { 
                  backgroundColor: (tag.color || theme.colors.primary) + '15',
                  opacity: pressed ? 0.7 : 1 
                }
              ]}
              onPress={(e) => {
                e.stopPropagation(); // Prevent card press
                handleTagPress(tag.id, tag.name);
              }}
            >
              <Text 
                style={[
                  styles.tagText,
                  { color: tag.color || theme.colors.primary }
                ]}
              >
                #{tag.name}
              </Text>
            </Pressable>
          ))}
          {item.tags.length > 3 && (
            <Text style={styles.moreTagsText}>+{item.tags.length - 3}</Text>
          )}
        </View>
      )}

      {/* Stats & Author */}
      <View style={styles.footer}>
        <View style={styles.author}>
          <Avatar uri={item.user?.image} size={hp(3)} />
          <Text style={styles.authorName}>{item.user?.name}</Text>
          <Text style={styles.time}>• {createdAt}</Text>
        </View>

        <View style={styles.stats}>
          {/* Answered badge */}
          {item.is_answered && (
            <View style={styles.answeredBadge}>
              <Icon name="check" size={hp(1.4)} color={theme.colors.primary} strokeWidth={3} />
            </View>
          )}

          {/* Votes */}
          <View style={styles.statItem}>
            <Icon 
              name="arrowUp" 
              size={hp(1.5)} 
              color={item.net_score > 0 ? theme.colors.primary : theme.colors.textLight}
              strokeWidth={2.5}
            />
            <Text style={[styles.statText, item.net_score > 0 && styles.statPositive]}>
              {item.net_score || 0}
            </Text>
          </View>

          {/* Answers */}
          <View style={styles.statItem}>
            <Icon name="comment" size={hp(1.5)} color={theme.colors.textLight} strokeWidth={2} />
            <Text style={styles.statText}>{item.answer_count || 0}</Text>
          </View>

          {/* Views */}
          <View style={styles.statItem}>
            <Icon name="eye" size={hp(1.5)} color={theme.colors.textLight} strokeWidth={2} />
            <Text style={styles.statText}>{item.view_count || 0}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  )
}

const arePropsEqual = (prevProps, nextProps) => {
  return (
    prevProps.item?.id === nextProps.item?.id &&
    prevProps.item?.title === nextProps.item?.title &&
    prevProps.item?.answers?.length === nextProps.item?.answers?.length &&
    prevProps.item?.is_resolved === nextProps.item?.is_resolved
  );
};

export default React.memo(QuestionCard, arePropsEqual)

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    padding: wp(4),
    marginBottom: hp(1.5),
    borderWidth: 1,
    borderColor: theme.colors.gray,
    gap: 10,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.md,
    gap: 4,
  },
  categoryText: {
    fontSize: hp(1.4),
    fontWeight: theme.fonts.semibold,
  },
  title: {
    fontSize: hp(2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    lineHeight: hp(2.6),
  },
  bodyPreview: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    lineHeight: hp(2.2),
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.sm,
  },
  tagText: {
    fontSize: hp(1.3),
    fontWeight: theme.fonts.medium,
  },
  moreTagsText: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  authorName: {
    fontSize: hp(1.5),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },
  time: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  statText: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.medium,
  },
  statPositive: {
    color: theme.colors.primary,
  },
  answeredBadge: {
    backgroundColor: theme.colors.primary + '20',
    width: hp(2.5),
    height: hp(2.5),
    borderRadius: hp(1.25),
    justifyContent: 'center',
    alignItems: 'center',
  },
})