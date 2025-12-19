import moment from 'moment';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import RenderHTML from 'react-native-render-html';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { useReport } from '../contexts/ReportContext';
import { hp, wp } from '../helpers/common';
import { extractPlainText } from '../helpers/text';
import { addAnswerComment } from '../services/forumService';
import AnswerCommentItem from './AnswerCommentItem';
import Avatar from './Avatar';
import VoteButtons from './VoteButtons';

const AnswerCard = ({
  item,
  currentUser,
  questionAuthorId,
  onVote,
  onAccept,
  // onReply,
}) => {
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [localComments, setLocalComments] = useState(item.comments || []);
  const { openReport } = useReport();

  // Sync localComments when item.comments changes (from realtime updates)
  useEffect(() => {
    setLocalComments(item.comments || []);
  }, [item.comments]);

  // check if current user is question author (can accept)
  const canAccept = currentUser?.id === questionAuthorId;
  const canReportAnswer = currentUser?.id && currentUser.id !== item.user_id;

  // Check if current user voted - use userVote from prop (already loaded)
  const userVote = item.userVote ?? 0; // null/undefined -> 0

  //Format time
  const createdAt = moment(item?.created_at).fromNow();

  //Handle vote
  const handleVote = (voteType) => {
    if(!currentUser) return;

    onVote && onVote(item.id, voteType); // hoặc có thể viết onVote?.(item.id, voteType);
  };

  //Handle accept
  const handleAccept = () => {
    if (!canAccept) {
      Alert.alert('Lỗi', 'Chỉ tác giả câu hỏi mới có thể chấp nhận câu trả lời');
      return;
    }

    Alert.alert(
      item.is_accepted ? 'Bỏ chấp nhận' : 'Chấp nhận câu trả lời',
      item.is_accepted
        ? 'Bỏ đánh dấu câu trả lời này là đúng?'
        : 'Đánh dấu câu trả lời này là đúng?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'OK',
          onPress: () => {
            onAccept && onAccept(item.id, !item.is_accepted);
          },
        },
      ]
    );
  };

  const handleAddComment = async () => {
    if(!commentText.trim() || !currentUser) return;

    setIsAddingComment(true);

    const res = await addAnswerComment(item.id,currentUser.id, commentText);

    if(res.success) {
      // Add to local state
      setLocalComments([...localComments, res.data]);
      setCommentText('');
      setShowComments(true);
    } else {
      Alert.alert('Lỗi', res.msg);
    }
    setIsAddingComment(false);
  };

  // Handle delete comment 
  const handleDeleteComment = (deletedComment) => {
    setLocalComments(localComments.filter(c => c.id !== deletedComment.id));
  };

  // Handle update comment
  const handleUpdateComment = (updatedComment) => {
    setLocalComments(localComments.map(c => 
      c.id === updatedComment.id ? updatedComment : c
    ));
  };

  const handleReportAnswer = () => {
    if (!canReportAnswer || !item?.id) return;
    const preview = extractPlainText(item.body || '');
    openReport({
      contentType: 'answer',
      contentId: item.id,
      targetLabel: 'câu trả lời',
      metadata: {
        subtitle: item.user?.name ? `Bởi ${item.user.name}` : undefined,
        preview: preview?.slice(0, 200),
      },
    });
  };

  return (
    <View style={[styles.container, item.is_accepted && styles.containerAccepted]}>
      {/* Accepted badge */}
      {item.is_accepted && (
        <View style={styles.acceptedBadge}>
          <Text style={styles.acceptedText}>ĐÃ CHẤP NHẬN</Text>
        </View>
      )}

      <View style={styles.content}>
        {/* Left: Vote buttons */}
        <View style={styles.leftSection}>
          <VoteButtons
            netScore={item.net_score || 0}
            userVote={userVote}
            onUpvote={() => handleVote(1)}
            onDownvote={() => handleVote(-1)}
            size="medium"
          />

          {/* Accept button (if can accept) */}
          {canAccept && (
            <Pressable
              style={[styles.acceptButton, item.is_accepted && styles.acceptButtonActive]}
              onPress={handleAccept}
            >
              <Icon 
                name="check" 
                size={hp(2)} 
                color={item.is_accepted ? 'white' : theme.colors.textLight}
                strokeWidth={3}
              />
            </Pressable>
          )}
        </View>

        {/* Right: Answer content */}
        <View style={styles.rightSection}>
          <View style={styles.answerHeader}>
            {canReportAnswer && (
              <TouchableOpacity onPress={handleReportAnswer}>
                <Icon name="flag" size={hp(2)} color={theme.colors.textLight} />
              </TouchableOpacity>
            )}
          </View>
          {/* Answer body */}
          <View style={styles.body}>
            <RenderHTML
              contentWidth={wp(80)}
              source={{ html: item.body || '<p></p>' }}
              tagsStyles={{
                body: { color: theme.colors.text, fontSize: hp(1.8) },
                p: { marginTop: 0, marginBottom: 8 },
                code: {
                  backgroundColor: theme.colors.gray,
                  padding: 4,
                  borderRadius: 4,
                  fontFamily: 'monospace',
                },
                pre: {
                  backgroundColor: theme.colors.gray,
                  padding: 10,
                  borderRadius: 8,
                  overflow: 'scroll',
                },
              }}
            />
          </View>

          {/* Author & Actions */}
          <View style={styles.footer}>
            <View style={styles.author}>
              <Avatar uri={item.user?.image} size={hp(3.5)} />
              <View>
                <Text style={styles.authorName}>{item.user?.name}</Text>
                {item.user?.role && (
                  <Text style={styles.authorRole}>{item.user.role}</Text>
                )}
              </View>
            </View>

            <View style={styles.actions}>
              <Text style={styles.time}>{createdAt}</Text>
            </View>
          </View>
          <View style={styles.commentsSection}>
            {/* Comment Input */}
            <View style={styles.commentInputContainer}>
              <TextInput
                style={styles.commentInput}
                placeholder="Viết bình luận..."
                placeholderTextColor={theme.colors.textLight}
                value={commentText}
                onChangeText={setCommentText}
                multiline
                maxLength={500}
              />
              <Pressable
                onPress={handleAddComment}
                style={[
                  styles.sendButton,
                  (!commentText.trim() || isAddingComment) && styles.sendButtonDisabled
                ]}
                disabled={!commentText.trim() || isAddingComment}
              >
                <Icon
                  name="send"
                  size={hp(2)}
                  color={commentText.trim() && !isAddingComment ? theme.colors.primary : theme.colors.textLight}
                  strokeWidth={2.5}
                />
              </Pressable>
            </View>

            {/* Comments List */}
            {localComments && localComments.length > 0 && (
              <>
                <Pressable
                  style={styles.commentsToggle}
                  onPress={() => setShowComments(!showComments)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon 
                      name={showComments ? 'arrowDown' : 'arrowUp'} 
                      size={hp(1.4)} 
                      color={theme.colors.primary}
                      strokeWidth={2.5}
                    />
                    <Text style={styles.commentsToggleText}>
                      {localComments.length} bình luận
                    </Text>
                  </View>
                </Pressable>

                {showComments && (
                  <View style={styles.commentsList}>
                    {localComments.map((comment) => (
                      <AnswerCommentItem
                        key={comment.id}
                        item={comment}
                        currentUser={currentUser}
                        onDelete={handleDeleteComment}
                        onUpdate={handleUpdateComment}
                      />
                    ))}
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

export default AnswerCard

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    padding: wp(4),
    marginBottom: hp(1.5),
    borderWidth: 1,
    borderColor: theme.colors.gray,
  },
  containerAccepted: {
    borderColor: theme.colors.primary,
    borderWidth: 2,
    backgroundColor: theme.colors.primary + '05',
  },
  acceptedBadge: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  acceptedText: {
    color: 'white',
    fontSize: hp(1.4),
    fontWeight: theme.fonts.bold,
  },
  content: {
    flexDirection: 'row',
    gap: 12,
  },
  leftSection: {
    alignItems: 'center',
    gap: 8,
  },
  acceptButton: {
    width: hp(4),
    height: hp(4),
    borderRadius: hp(2),
    backgroundColor: theme.colors.gray,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  acceptButtonActive: {
    backgroundColor: theme.colors.primary,
  },
  rightSection: {
    flex: 1,
    gap: 10,
  },
  answerHeader: {
    width: '100%',
    alignItems: 'flex-end',
  },
  body: {
    // RenderHtml handles its own styling
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  authorName: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  authorRole: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  time: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },
  replyButton: {
    fontSize: hp(1.5),
    color: theme.colors.primary,
    fontWeight: theme.fonts.medium,
  },
  commentsSection: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
  },
  commentsToggle: {
    paddingVertical: 4,
  },
  commentsToggleText: {
    fontSize: hp(1.5),
    color: theme.colors.primary,
    fontWeight: theme.fonts.medium,
  },
  commentsList: {
    marginTop: 8,
    gap: 8,
  },
  comment: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  commentContent: {
    flex: 1,
  },
  commentText: {
    fontSize: hp(1.5),
    color: theme.colors.text,
    lineHeight: hp(2),
  },
  commentAuthor: {
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  commentTime: {
    fontSize: hp(1.2),
    color: theme.colors.textLight,
    marginTop: 2,
  },
  commentInputContainer: {
  flexDirection: 'row',
  alignItems: 'flex-end',
  gap: 8,
  paddingTop: 10,
  borderTopWidth: 1,
  borderTopColor: theme.colors.gray,
},
commentInput: {
  flex: 1,
  borderWidth: 1,
  borderColor: theme.colors.gray,
  borderRadius: theme.radius.md,
  paddingHorizontal: 12,
  paddingVertical: 8,
  fontSize: hp(1.5),
  color: theme.colors.text,
  maxHeight: 80,
},
sendButton: {
  padding: 8,
  justifyContent: 'center',
  alignItems: 'center',
},
sendButtonDisabled: {
  opacity: 0.5,
},
})