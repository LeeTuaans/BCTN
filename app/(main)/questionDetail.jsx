import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import moment from 'moment';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import RenderHTML from 'react-native-render-html';
import Icon from '../../assets/icons';
import AnswerCard from '../../components/AnswerCard';
import Avatar from '../../components/Avatar';
import BackButton from '../../components/BackButton';
import ImageViewer from '../../components/ImageViewer';
import Loading from '../../components/Loading';
import ScreenWrapper from '../../components/ScreenWrapper';
import VoteButtons from '../../components/VoteButtons';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useForum } from '../../contexts/ForumContext';
import { useRealtime } from '../../contexts/RealtimeContext';
import { useReport } from '../../contexts/ReportContext';
import { hp, wp } from '../../helpers/common';
import { extractPlainText } from '../../helpers/text';
import { calculateNewScore, deleteQuestion, getAnswersByQuestionId, getNewUserVote, getQuestionById, getUserQuestionVote, isQuestionSaved, saveQuestion, toggleAcceptAnswer, unsaveQuestion, voteAnswer, voteQuestion } from '../../services/forumService';
import { getSupabaseFileUrl } from '../../services/imageService';
import { createNotification } from '../../services/notificationService';

const QuestionDetail = () => {
  const { questionId } = useLocalSearchParams();
  const { user } = useAuth();
  const router = useRouter();
  const { currentQuestion, setCurrentQuestion, currentAnswers, setCurrentAnswers } = useForum();
  const { setupChannel, cleanupChannel } = useRealtime();
  const { openReport } = useReport();

  const [loading, setLoading] = useState(true);
  const [userQuestionVote, setUserQuestionVote] = useState(0);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  // ============================================================================
  // LOAD DATA
  // ============================================================================
  useEffect(() => {
    if(questionId) {
      loadQuestion();
      loadAnswers();
      loadUserVotes();
    } 
  },[questionId, loadQuestion, loadAnswers, loadUserVotes]);

  const loadQuestion = useCallback(async () => {
    setLoading(true);
    const res = await getQuestionById(questionId, user?.id);
    if(res.success) {
      setCurrentQuestion(res.data);
    } else {
      Alert.alert('Lỗi', res.msg);
      router.back();
    }
    setLoading(false);
  }, [questionId, user?.id, router, setCurrentQuestion]);

  const loadAnswers = useCallback(async () => {
    const res = await getAnswersByQuestionId(questionId);
    if(res.success) {
      // Sort answers: accepted -> top voted -> newest
      const sorted = sortAnswers(res.data);
      setCurrentAnswers(sorted);
    }
  }, [questionId, setCurrentAnswers]);

  const loadUserVotes = useCallback(async () => {
    if(!user?.id) return;

    //Load user's vote on question
    const qVote = await getUserQuestionVote(questionId, user.id);
    setUserQuestionVote(qVote);
    
    // Load saved status
    const savedRes = await isQuestionSaved(user.id, questionId);
    if(savedRes.success) {
      setIsSaved(savedRes.isSaved);
    }
  }, [questionId, user?.id]);

   // ============================================================================
  // SORTING
  // ============================================================================
  const sortAnswers = (answers) => {
    return [...answers].sort((a,b) => {
      // 1. Accepted answer ALWAYS first
      if (a.is_accepted) return -1;
      if (b.is_accepted) return 1;

      // 2. Sort by net_score DESC
      if (b.net_score !== a.net_score) {
        return b.net_score - a.net_score;
      }

      // 3. Newest first
      return new Date(b.created_at) - new Date(a.created_at);
    });
  };

  // ============================================================================
  // REAL-TIME UPDATES
  // ============================================================================
  useEffect(() => {
  if (!user?.id || !questionId) return;

  //  Subscribe to ANSWERS changes
  setupChannel({
    name: `answers_${questionId}`,
    table: 'forum_answers',
    filter: `question_id=eq.${questionId}`,
    event: '*',
    onChange: handleAnswerEvent,
  });

  //  Subscribe to QUESTION VOTES
  setupChannel({
    name: `question_votes_${questionId}`,
    table: 'question_votes',
    filter: `question_id=eq.${questionId}`,
    event: '*',
    onChange: handleQuestionVoteEvent,
  });

  //  Subscribe to ANSWER VOTES
  // Note: Không thể filter theo question_id vì answer_votes không có field đó
  // Nên phải subscribe tất cả và filter trong handler
  setupChannel({
    name: `answer_votes_${questionId}`,
    table: 'answer_votes',
    event: '*',
    onChange: handleAnswerVoteEvent,
  });

  // Subscribe to ANSWER COMMENTS
  setupChannel({
    name: `answer_comments_${questionId}`,
    table: 'answer_comments',
    event: '*',
    onChange: handleAnswerCommentEvent,
  });

  return () => {
    cleanupChannel(`answers_${questionId}`);
    cleanupChannel(`question_votes_${questionId}`);
    cleanupChannel(`answer_votes_${questionId}`);
    cleanupChannel(`answer_comments_${questionId}`);
  };
  // IMPORTANT: Do NOT include handler functions in dependencies
  // They are already wrapped in useCallback with their own dependencies
  // Including them here causes infinite re-subscription
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [user?.id, questionId, setupChannel, cleanupChannel]);

  const handleAnswerEvent = useCallback( async (payload) => {
    if(payload.eventType === 'INSERT') {
      // Reload answers to get full data
      await loadAnswers();
      // IMPORTANT: Reload question to update answer_count (updated by trigger)
      await loadQuestion();
    }

    if (payload.eventType === 'DELETE' && payload.old?.id) {
        setCurrentAnswers((prev) => prev.filter((a) => a.id !== payload.old.id));
        // Reload question to update answer_count
        await loadQuestion();
      }

    if (payload.eventType === 'UPDATE' && payload.new?.id) {
      setCurrentAnswers((prev) => {
        const updated = prev.map((a) =>
          a.id === payload.new.id ? { ...a, ...payload.new } : a
        );
        return sortAnswers(updated);
      });
    }
  },[setCurrentAnswers, loadAnswers, loadQuestion]);


  // Handle realtime question vote events
const handleQuestionVoteEvent = useCallback(async (payload) => {
  // Skip if it's current user's own vote (already updated optimistically)
  const voteUserId = payload.new?.user_id || payload.old?.user_id;
  if (voteUserId === user?.id) {
    return;
  }
  // This is another user's vote - update the score
  const res = await getQuestionById(questionId, user?.id);
  if (res.success) {
    setCurrentQuestion(res.data);
  }
}, [questionId, user?.id, setCurrentQuestion]);

// Handle realtime answer vote events
const handleAnswerVoteEvent = useCallback(async (payload) => {
  // Skip if it's current user's own vote (already updated optimistically)
  const voteUserId = payload.new?.user_id || payload.old?.user_id;
  if (voteUserId === user?.id) {
    return;
  }
  const answerId = payload.new?.answer_id || payload.old?.answer_id;
  if (!answerId) return;
  // Check if this answer belongs to current question
  const answerBelongsToQuestion = currentAnswers.some(a => a.id === answerId);
  if (!answerBelongsToQuestion) {
    return;
  }

  // This is another user's vote - update the scores
  await loadAnswers();
}, [currentAnswers, user?.id, loadAnswers]);

const handleAnswerCommentEvent = useCallback(async (payload) => {
  console.log('[QuestionDetail] Comment event received:', payload.eventType);
  console.log('  Comment answer_id:', payload.new?.answer_id || payload.old?.answer_id);
  
  // Always reload answers when comment changes
  // The query will filter by question_id automatically
  console.log('  Reloading answers to get updated comments...');
  await loadAnswers();
}, [loadAnswers]);

  // ============================================================================
  // HANDLERS
  // ============================================================================

  // Vote on question
  const handleQuestionVote = async (voteType) => {
  if (!user?.id) {
    Alert.alert('Lỗi', 'Bạn cần đăng nhập để vote');
    return;
  }

  const previousVote = userQuestionVote;
  const previousScore = currentQuestion.net_score;

  //  OPTIMISTIC UPDATE - Update UI ngay lập tức
  const optimisticAction = 
    previousVote === null ? 'created' :
    previousVote === voteType ? 'removed' : 'updated';
  
  const optimisticNewVote = getNewUserVote(previousVote, voteType, optimisticAction);
  const optimisticNewScore = calculateNewScore(
    previousScore, 
    previousVote, 
    voteType, 
    optimisticAction
  );

  // Update state ngay
  setUserQuestionVote(optimisticNewVote);
  setCurrentQuestion((prev) => ({
    ...prev,
    net_score: optimisticNewScore,
  }));

  // CALL API ở background
  const res = await voteQuestion(questionId, user.id, voteType);
  
  if (!res.success) {
    // API LỖI - ROLLBACK
    Alert.alert('Lỗi', res.msg || 'Không thể vote');
    
    // Rollback về state cũ
    setUserQuestionVote(previousVote);
    setCurrentQuestion((prev) => ({
      ...prev,
      net_score: previousScore,
    }));
  } else {
    // Notification: Question Upvote Milestone
    if (voteType === 1 && optimisticAction === 'created' && currentQuestion.user_id !== user.id) {
      const milestones = [5, 10, 20, 50];
      const newScore = optimisticNewScore;
      
      if (milestones.includes(newScore)) {
        await createNotification({
          senderId: user.id,
          receiverId: currentQuestion.user_id,
          title: `Câu hỏi của bạn đạt ${newScore} upvotes!`,
          data: JSON.stringify({ 
            questionId: currentQuestion.id,
            milestone: newScore,
            questionTitle: currentQuestion.title
          }),
        });
      }
    }
  }
};

  // Vote on answer
   const handleAnswerVote = async (answerId, voteType) => {
    if (!user?.id) {
      Alert.alert('Lỗi', 'Bạn cần đăng nhập để vote');
      return;
    }

    // Tìm answer trong state
    const answer = currentAnswers.find(a => a.id === answerId);
    if (!answer) return;

    const previousVote = answer.userVote || null;
    const previousScore = answer.net_score;

    // OPTIMISTIC UPDATE
    const optimisticAction = 
      previousVote === null ? 'created' :
      previousVote === voteType ? 'removed' : 'updated';
    
    const optimisticNewVote = getNewUserVote(previousVote, voteType, optimisticAction);
    const optimisticNewScore = calculateNewScore(
      previousScore, 
      previousVote, 
      voteType, 
      optimisticAction
    );

    // Update state ngay
    setCurrentAnswers((prev) =>
      prev.map((a) =>
        a.id === answerId
          ? {
              ...a,
              userVote: optimisticNewVote,
              net_score: optimisticNewScore,
            }
          : a
      )
    );

    // CALL API ở background
    const res = await voteAnswer(answerId, user.id, voteType);

    if (!res.success) {
      // API LỖI - ROLLBACK
      Alert.alert('Lỗi', res.msg || 'Không thể vote');
      
      // Rollback về state cũ
      setCurrentAnswers((prev) =>
        prev.map((a) =>
          a.id === answerId
            ? {
                ...a,
                userVote: previousVote,
                net_score: previousScore,
              }
            : a
        )
      );
    } else {
      // NOTIFICATION: Answer Upvote Milestone (only UPVOTE, not downvote)
      if (voteType === 1 && optimisticAction === 'created' && answer.user_id !== user.id) {
        const milestones = [5, 10, 20, 50];
        const newScore = optimisticNewScore;
        
        // Check if hit milestone
        if (milestones.includes(newScore)) {
          await createNotification({
            senderId: user.id,
            receiverId: answer.user_id,
            title: `Câu trả lời của bạn đạt ${newScore} upvotes!`,
            data: JSON.stringify({ 
              questionId: currentQuestion.id,
              answerId: answerId,
              milestone: newScore,
              questionTitle: currentQuestion.title
            }),
          });
        }
      }
    }
  };

  // Accept/unaccept answer
  const handleAcceptAnswer = async (answerId, isAccepted) => {
    if (user?.id !== currentQuestion?.user_id) {
      Alert.alert('Lỗi', 'Chỉ tác giả câu hỏi mới có thể chấp nhận câu trả lời');
      return;
    }
    
    const res = await toggleAcceptAnswer(answerId, isAccepted);
    
    if (res.success) {
      // NOTIFICATION: Answer Accepted (only when accepting, not unaccept)
      if (isAccepted) {
        const answer = currentAnswers.find(a => a.id === answerId);
        if (answer && answer.user_id !== user.id) {
          await createNotification({
            senderId: user.id,
            receiverId: answer.user_id,
            title: "đã chấp nhận câu trả lời của bạn",
            data: JSON.stringify({ 
              questionId: currentQuestion.id,
              answerId: answerId,
              questionTitle: currentQuestion.title
            }),
          });
        }
      }
      
      await loadAnswers();
      await loadQuestion(); // Update question is_answered status
    } else {
      Alert.alert('Lỗi', res.msg);
    }
  };

  // Navigate to write answer
  const handleWriteAnswer = () => {
    router.push({
      pathname: '/writeAnswer',
      params: { questionId },
    });
  };

  // Navigate to tag questions
  const handleTagPress = (tag) => {
    router.push({
      pathname: '/tagQuestions',
      params: { tagId: tag.id, tagName: tag.name }
    });
  };

  // Delete question
  const handleDeleteQuestion = () => {
    Alert.alert(
      'Xóa câu hỏi',
      'Bạn có chắc muốn xóa câu hỏi này? Hành động này không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteQuestion(questionId);
            if (res.success) {
              Alert.alert('Thành công', 'Câu hỏi đã được xóa', [
                { text: 'OK', onPress: () => router.back() }
              ]);
            } else {
              Alert.alert('Lỗi', res.msg);
            }
          }
        }
      ]
    );
  };

  const handleReportQuestion = () => {
    if (!currentQuestion?.id || user?.id === currentQuestion?.user_id) {
      return;
    }
    const preview = extractPlainText(currentQuestion.body || '');
    openReport({
      contentType: 'question',
      contentId: currentQuestion.id,
      targetLabel: 'câu hỏi',
      metadata: {
        subtitle: currentQuestion.user?.name ? `Đăng bởi ${currentQuestion.user.name}` : undefined,
        preview: preview?.slice(0, 200),
      },
    });
  };

  // Toggle save/unsave question
  const handleToggleSave = async () => {
    if (!user?.id) {
      Alert.alert('Lỗi', 'Bạn cần đăng nhập để lưu câu hỏi');
      return;
    }

    const previousSaved = isSaved;
    
    // Optimistic update
    setIsSaved(!isSaved);

    const res = isSaved 
      ? await unsaveQuestion(user.id, questionId)
      : await saveQuestion(user.id, questionId);

    if (!res.success) {
      // Rollback on error
      setIsSaved(previousSaved);
      Alert.alert('Lỗi', res.msg);
    }
  };

  // ============================================================================
  // VIDEO PLAYER HOOK (Must be before any return statements)
  // ============================================================================
  // Video player for question file (ALWAYS call hook, even if no video)
  // Pass empty string instead of null to avoid conditional rendering issues
  const hasVideo = currentQuestion?.file && currentQuestion.file.includes('questionVideos');
  const questionFileUri = hasVideo ? getSupabaseFileUrl(currentQuestion.file)?.uri : '';
  
  const videoPlayer = useVideoPlayer(questionFileUri || '', (player) => {
    if (player && hasVideo) {
      player.loop = false;
    }
  });

  // ============================================================================
  // RENDER
  // ============================================================================
  if (loading) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <BackButton router={router} size={hp(5)} />
          <Loading />
        </View>
      </ScreenWrapper>
    );
  }

  if (!currentQuestion) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <BackButton router={router} size={hp(5)}/>
          <Text style={styles.errorText}>Câu hỏi không tồn tại</Text>
        </View>
      </ScreenWrapper>
    );
  }

  const category = currentQuestion.category || {};
  const createdAt = moment(currentQuestion.created_at).fromNow();

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <BackButton router={router} size={hp(5)}/>

        <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
          {/* Category Badge */}
          <View
            style={[styles.categoryBadge, { backgroundColor: category.color + '20' }]}
          >
            
            <Text style={[styles.categoryText, { color: category.color }]}>
              {category.name}
            </Text>
          </View>

          {/* Title */}
          <Text style={styles.title}>{currentQuestion.title}</Text>

          {/* Author & Time + Actions */}
          <View style={styles.authorRow}>
            <Avatar uri={currentQuestion.user?.image} size={hp(4)} />
            <View style={styles.authorInfo}>
              <Text style={styles.authorName}>{currentQuestion.user?.name}</Text>
              <Text style={styles.time}>{createdAt}</Text>
            </View>

            {/* Action buttons */}
            <View style={styles.actionButtons}>
              {user?.id !== currentQuestion.user_id && (
                <TouchableOpacity
                  onPress={handleReportQuestion}
                  style={styles.reportButton}
                >
                  <Icon name="flag" size={hp(2.2)} color={theme.colors.textLight} />
                </TouchableOpacity>
              )}
              {/* Bookmark button (all users) */}
              <TouchableOpacity 
                onPress={handleToggleSave}
                style={[styles.bookmarkButton, isSaved && styles.bookmarkButtonSaved]}
              >
                <Icon 
                  name="save" 
                  size={hp(2.5)} 
                  color={isSaved ? theme.colors.primary : theme.colors.textLight}
                  strokeWidth={isSaved ? 2.5 : 2}
                />
              </TouchableOpacity>
              
              {/* Delete button (owner only) */}
              {user?.id === currentQuestion.user_id && (
                <TouchableOpacity 
                  onPress={handleDeleteQuestion}
                  style={styles.deleteButton}
                >
                  <Icon name="delete" size={hp(2.5)} color={theme.colors.rose} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Question Content */}
          <View style={styles.contentRow}>
            {/* Vote Buttons */}
            <VoteButtons
              netScore={currentQuestion.net_score || 0}
              userVote={userQuestionVote}
              onUpvote={() => handleQuestionVote(1)}
              onDownvote={() => handleQuestionVote(-1)}
              size="large"
            />

            {/* Body */}
            <View style={styles.bodyContainer}>
              <RenderHTML
                contentWidth={wp(75)}
                source={{ html: currentQuestion.body || '<p></p>' }}
                tagsStyles={{
                  body: { color: theme.colors.text, fontSize: hp(1.9) },
                  p: { marginTop: 0, marginBottom: 10 },
                  code: {
                    backgroundColor: theme.colors.gray,
                    padding: 4,
                    borderRadius: 4,
                    fontFamily: 'monospace',
                  },
                  pre: {
                    backgroundColor: theme.colors.gray,
                    padding: 12,
                    borderRadius: 8,
                    overflow: 'scroll',
                  },
                }}
              />

              {/* Tags */}
              {currentQuestion.tags && currentQuestion.tags.length > 0 && (
                <View style={styles.tagsContainer}>
                  {currentQuestion.tags.map((tag) => (
                    <Pressable
                      key={tag.id}
                      style={({ pressed }) => [
                        styles.tag,
                        { 
                          backgroundColor: (tag.color || theme.colors.primary) + '15',
                          opacity: pressed ? 0.7 : 1 
                        }
                      ]}
                      onPress={() => handleTagPress(tag)}
                    >
                      <Text style={[
                        styles.tagText,
                        { color: tag.color || theme.colors.primary }
                      ]}>
                        #{tag.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {/* Question File (Image or Video) */}
              {currentQuestion.file && (
                <View style={styles.fileContainer}>
                  {currentQuestion.file.includes('questionImages') ? (
                    <Pressable onPress={() => setImageViewerVisible(true)}>
                      <Image
                        source={getSupabaseFileUrl(currentQuestion.file)}
                        style={styles.questionImage}
                        resizeMode="cover"
                      />
                    </Pressable>
                  ) : hasVideo ? (
                    <VideoView
                      style={styles.questionVideo}
                      player={videoPlayer}
                      useNativeControls
                      resizeMode="contain"
                    />
                  ) : null}
                </View>
              )}
            </View>
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Icon name="comment" size={hp(2)} color={theme.colors.textLight} />
              <Text style={styles.statText}>
                {currentQuestion.answer_count || 0} câu trả lời
              </Text>
            </View>
            <View style={styles.statItem}>
              <Icon name="eye" size={hp(2)} color={theme.colors.textLight} />
              <Text style={styles.statText}>{currentQuestion.view_count || 0} lượt xem</Text>
            </View>
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Answers Section */}
          <View style={styles.answersHeader}>
            <Text style={styles.answersTitle}>
              {currentAnswers.length} Câu trả lời
            </Text>
          </View>

          {/* Answers List */}
          {currentAnswers.length === 0 ? (
            <View style={styles.noAnswersContainer}>
              <Text style={styles.noAnswersText}>
                Chưa có câu trả lời nào. Hãy là người đầu tiên!
              </Text>
            </View>
          ) : (
            currentAnswers.map((answer) => (
              <AnswerCard
                key={answer.id}
                item={answer}
                currentUser={user}
                questionAuthorId={currentQuestion.user_id}
                onVote={handleAnswerVote}
                onAccept={handleAcceptAnswer}
              />
            ))
          )}

          {/* Bottom spacing */}
          <View style={{ height: hp(10) }} />
        </ScrollView>

        {/* Write Answer Button (Fixed Bottom) */}
        <View style={styles.bottomBar}>
          <Pressable style={styles.writeButton} onPress={handleWriteAnswer}>
            <Icon name="edit" size={hp(2.2)} color="white" strokeWidth={2.5} />
            <Text style={styles.writeButtonText}>Viết câu trả lời</Text>
          </Pressable>
        </View>
      </View>

      {/* Image Viewer Modal */}
      <ImageViewer
        visible={imageViewerVisible}
        imageUri={currentQuestion.file ? getSupabaseFileUrl(currentQuestion.file)?.uri : null}
        onClose={() => setImageViewerVisible(false)}
      />
    </ScreenWrapper>
  )
}

export default QuestionDetail

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
    gap: 6,
    marginTop: hp(2),
  },
  categoryIcon: {
    fontSize: hp(1.8),
  },
  categoryText: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
  },
  title: {
    fontSize: hp(2.6),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginTop: hp(2),
    lineHeight: hp(3.4),
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: hp(2),
  },
  authorInfo: {
    flex: 1,
    gap: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reportButton: {
    padding: hp(1),
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    backgroundColor: 'white',
  },
  bookmarkButton: {
    padding: hp(1),
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.gray + '40',
  },
  bookmarkButtonSaved: {
    backgroundColor: theme.colors.primary + '20',
  },
  deleteButton: {
    padding: hp(1),
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.rose + '15',
  },
  authorName: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  time: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },
  contentRow: {
    flexDirection: 'row',
    marginTop: hp(2),
    gap: 12,
  },
  bodyContainer: {
    flex: 1,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: hp(1.5),
  },
  tag: {
    backgroundColor: theme.colors.gray,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  tagText: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },
  fileContainer: {
    marginTop: hp(2),
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
  },
  questionImage: {
    width: '100%',
    height: hp(30),
    borderRadius: theme.radius.xl,
  },
  questionVideo: {
    width: '100%',
    height: hp(30),
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.dark,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 20,
    marginTop: hp(2),
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.gray,
    marginVertical: hp(3),
  },
  answersHeader: {
    marginBottom: hp(2),
  },
  answersTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  noAnswersContainer: {
    alignItems: 'center',
    paddingVertical: hp(4),
  },
  noAnswersText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
    textAlign: 'center',
  },
  errorText: {
    fontSize: hp(2),
    color: theme.colors.rose,
    textAlign: 'center',
    marginTop: hp(10),
  },
  bottomBar: {
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
    backgroundColor: 'white',
  },
  writeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    paddingVertical: hp(1.8),
    borderRadius: theme.radius.xl,
  },
  writeButtonText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: 'white',
  },
})