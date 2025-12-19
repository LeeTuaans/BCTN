import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Icon from "../assets/icons";
import { theme } from "../constants/theme";
import { useReport } from "../contexts/ReportContext";
import { hp } from "../helpers/common";
import {
  extractMentionedUserIds,
  getMentionedUsers,
} from "../services/mentionService";
import {
  createCommentLike,
  createReplyLike,
  removeComment,
  removeCommentLike,
  removeCommentReply,
  removeReplyLike,
  updateComment,
  updateCommentReply,
} from "../services/postService";
import Avatar from "./Avatar";
import CommentDetails from "./CommentDetails";
import MentionText from "./MentionText";
import { frommatTime } from "./PostCard";

const CommentItem = ({
  item,
  currentUser,
  canDelete = false,
  onDelete = () => {},
  isReply = false, // đây có phải là cmt reply ko
  parentCommentId = null, // id của cmt cha
  onReplyPress = () => {}, // callback khi click Reply button
}) => {
  const REPLIES_INITIAL_BATCH = 3;
  const REPLIES_LOAD_STEP = 10;
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(item?.likes?.length || 0);
  const [replies, setReplies] = useState(item?.replies || []); // danh sách reply của cmt.
  const [visibleRepliesCount, setVisibleRepliesCount] = useState(REPLIES_INITIAL_BATCH);
  const createdAt = frommatTime(item?.created_at);

  const [showContextMenu, setShowContextMenu] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(item?.text || "");
  const { openReport } = useReport();

  // Mentions support
  const [mentionedUsers, setMentionedUsers] = useState([]);

  const scaleAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const router = useRouter();

  const isOwner = currentUser?.id === item?.userId;
  const canDeleteComment = canDelete || isOwner;
  const canReport = currentUser?.id && currentUser?.id !== item?.userId;

  // Load mentioned users
  useEffect(() => {
    const loadMentionedUsers = async () => {
      if (item?.mentionedUserIds && item.mentionedUserIds.length > 0) {
        const res = await getMentionedUsers(item.mentionedUserIds);
        if (res.success) {
          setMentionedUsers(res.data || []);
        }
      }
    };
    loadMentionedUsers();
  }, [item?.mentionedUserIds]);

  useEffect(() => {
    // Chỉ cập nhật liked nếu data từ server thực sự thay đổi
    const isLikedByCurrentUser = item?.likes?.some(
      (like) => like.userId === currentUser?.id
    );
    setLiked(isLikedByCurrentUser);
    setLikesCount(item?.likes?.length || 0);

    // Reply hiển thị theo thứ tự cuộc hội thoại
    const sortedReplies = [...(item?.replies || [])].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at)
    );
    setReplies(sortedReplies);
    setVisibleRepliesCount(REPLIES_INITIAL_BATCH);
  }, [item?.likes, item?.replies, currentUser?.id]);

  // Animation effect
  useEffect(() => {
    if (showContextMenu) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0);
      slideAnim.setValue(50);
    }
  }, [showContextMenu, scaleAnim, slideAnim]);

  const onLike = async () => {
    // Ngăn chặn like reply tạm thời (tmp-)
    if (item?.id?.toString().startsWith("tmp-")) return;

    // nếu là cmt reply thì dùng api reply (createReplyLike, removeReplyLike) và ngược lại
    const likeAPI = isReply
      ? { create: createReplyLike, remove: removeReplyLike }
      : { create: createCommentLike, remove: removeCommentLike };

    if (liked) {
      setLiked(false);
      setLikesCount(likesCount - 1);

      const res = await likeAPI.remove(item?.id, currentUser?.id);
      if (!res.success) {
        // Rollback nếu thất bại
        setLiked(true);
        setLikesCount(likesCount);
      }
    } else {
      setLiked(true);
      setLikesCount(likesCount + 1);

      const res = await likeAPI.create(item?.id, currentUser?.id);
      if (!res.success) {
        // Rollback nếu thất bại
        setLiked(false);
        setLikesCount(likesCount);
      }
    }
  };

  // long press handler
  const handleLongPress = () => {
    if (!currentUser?.id) return;
    setShowContextMenu(true);
  };

  // context menu handlers
  const handleReplyFromMenu = () => {
    setShowContextMenu(false);
    // Trigger reply mode in parent (postDetails)
    onReplyPress(item, isReply);
  };

  const handleEdit = () => {
    if (!isOwner) return;
    setShowContextMenu(false);
    setIsEditing(true);
    setEditText(item?.text || "");
  };

  const handleSaveEdit = async () => {
    // Extract mentioned user IDs
    const mentionsRes = await extractMentionedUserIds(editText);
    const mentionedUserIds = mentionsRes.success ? mentionsRes.data : [];

    const updateAPI = isReply ? updateCommentReply : updateComment;
    const res = await updateAPI(item?.id, editText.trim(), mentionedUserIds);

    if (res.success) {
      setIsEditing(false);
      // Update local state
      item.text = editText.trim();
      item.mentionedUserIds = mentionedUserIds;
    } else {
      Alert.alert("Lỗi", res.msg || "Không thể cập nhật");
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditText(item?.text || "");
  };

  const visibleReplies = replies.slice(0, visibleRepliesCount);
  const hasMoreReplies = replies.length > visibleRepliesCount;
  const repliesRemaining = Math.max(replies.length - visibleRepliesCount, 0);
  // const canCollapseReplies =
  //   visibleRepliesCount > REPLIES_INITIAL_BATCH &&
  //   replies.length > REPLIES_INITIAL_BATCH;
  const canCollapseReplies =
    replies.length > REPLIES_INITIAL_BATCH && // Có nhiều hơn 5 replies
    !hasMoreReplies; // Đã xem hết (không còn nút "Xem thêm")
  const shouldRenderReplies = !isReply && replies.length > 0;

  const handleLoadMoreReplies = () => {
    setVisibleRepliesCount((prev) => prev + REPLIES_LOAD_STEP);
  };

  const handleCollapseReplies = () => {
    setVisibleRepliesCount(REPLIES_INITIAL_BATCH);
  };

  // remove comment
  const handleDeleteFromMenu = () => {
    if (!canDeleteComment) return;
    setShowContextMenu(false);
    Alert.alert("Xác nhận xóa", "Bạn có chắc chắn muốn xóa bình luận này?", [
      {
        text: "Hủy",
        style: "cancel",
      },
      {
        text: "Xóa",
        onPress: async () => {
          const deleteAPI = isReply ? removeCommentReply : removeComment;
          const res = await deleteAPI(item?.id);
          if (res.success) {
            // Call parent's onDelete to remove from UI
            onDelete(item);
          } else {
            Alert.alert("Lỗi", res.msg || "Không thể xóa bình luận");
          }
        },
        style: "destructive",
      },
    ]);
  };

  const handleReport = () => {
    if (!canReport || !item?.id) return;
    setShowContextMenu(false);
    openReport({
      contentType: "comment",
      contentId: item.id,
      targetLabel: isReply ? "phản hồi" : "bình luận",
      metadata: {
        subtitle: item?.user?.name ? `Bởi ${item.user.name}` : undefined,
        preview: item?.text?.slice(0, 160),
      },
    });
  };

  const handleAuthorClick = () => {
    if (!item?.userId) return;
    if (currentUser?.id && item.userId === currentUser.id) {
      router.push("/profile");
    } else {
      router.push(`/userProfile?userId=${item.userId}`);
    }
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={1}
        onLongPress={handleLongPress}
        delayLongPress={500}
      >
        <View
          style={[
            styles.container,
            isReply ? styles.replyContainer : styles.commentContainer,
          ]}
        >
          <TouchableOpacity onPress={handleAuthorClick}>
            <Avatar
              uri={item?.user?.image}
              size={isReply ? hp(3.6) : hp(3.2)}
              style={isReply ? styles.replyAvatar : styles.avatar}
            />
          </TouchableOpacity>

          <View style={styles.content}>
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={handleAuthorClick}>
                <Text style={styles.username}>{item?.user?.name}</Text>
              </TouchableOpacity>
              <Text>.</Text>
              <Text style={styles.time}> {createdAt}</Text>
            </View>

            {/* Edit mode or normal text */}
            {isEditing ? (
              <View style={styles.editContainer}>
                <TextInput
                  style={styles.editInput}
                  value={editText}
                  onChangeText={setEditText}
                  multiline
                  autoFocus
                />
                <View style={styles.editActions}>
                  <TouchableOpacity
                    onPress={handleCancelEdit}
                    style={styles.editButton}
                  >
                    <Text style={styles.cancelText}>Hủy</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleSaveEdit}
                    style={[styles.editButton, styles.saveButton]}
                  >
                    <Text style={styles.saveText}>Lưu</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              // <Text style={styles.commentText}>{item?.text}</Text>
              <MentionText
                text={item?.text}
                style={styles.commentText}
                mentionedUsers={mentionedUsers}
              />
            )}

            {!isEditing && (
              <>
                <View
                  style={[
                    styles.actionRow,
                    isReply ? styles.replyActions : styles.commentActions,
                  ]}
                >
                <TouchableOpacity onPress={() => onReplyPress(item, isReply)}>
                    <Text style={styles.replyText}>Trả lời</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.likeButton} onPress={onLike}>
                    <Icon
                      name="heart"
                      size={hp(2)}
                      strokeWidth={2}
                      fill={liked ? theme.colors.rose : "transparent"}
                      color={liked ? theme.colors.rose : theme.colors.textLight}
                      style={{ marginRight: 3 }}
                    />
                    <Text style={styles.likeCount}>{likesCount}</Text>
                  </TouchableOpacity>
                </View>
                {shouldRenderReplies && (
                  <View style={styles.repliesWrapper}>
                    {visibleReplies.map((r) => (
                      <CommentItem
                        key={`${r.id}`}
                        item={r}
                        currentUser={currentUser}
                        isReply={true}
                        parentCommentId={isReply ? parentCommentId : item?.id}
                        onReplyPress={onReplyPress}
                        canDelete={currentUser?.id === r.userId}
                      />
                    ))}

                    {hasMoreReplies && (
                      <TouchableOpacity
                        style={styles.moreRepliesButton}
                        onPress={handleLoadMoreReplies}
                      >
                        <Icon
                          name="arrowDown"
                          size={hp(2)}
                          color="#5d6167ff"
                        />
                        <Text style={styles.moreRepliesText}>
                          Xem thêm {repliesRemaining} phản hồi
                        </Text>
                      </TouchableOpacity>
                    )}

                    {!hasMoreReplies && canCollapseReplies && (
                      <TouchableOpacity
                        style={styles.moreRepliesButton}
                        onPress={handleCollapseReplies}
                      >
                        <Icon
                          name="arrowUp"
                          size={hp(2)}
                          color="#5d6167ff"
                        />
                        <Text style={styles.moreRepliesText}>Ẩn bớt phản hồi</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </TouchableOpacity>

      {/* Context Menu */}
      <CommentDetails
        visible={showContextMenu}
        item={item}
        createdAt={createdAt}
        scaleAnim={scaleAnim}
        slideAnim={slideAnim}
        onClose={() => setShowContextMenu(false)}
        onEdit={handleEdit}
        onDelete={handleDeleteFromMenu}
        onReply={handleReplyFromMenu}
        onReport={canReport ? handleReport : undefined}
        canEdit={isOwner}
        canDelete={canDeleteComment}
        canReply={true}
      />
    </>
  );
};

export default CommentItem;

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginVertical: 6,
    paddingRight: 10,
    position: "relative",
  },
  commentContainer: {
    paddingHorizontal: 0,
  },
  replyContainer: {
    marginVertical: 4,
    paddingRight: 0,
  },
  avatar: {
    marginRight: 12,
  },
  replyAvatar: {
    marginRight: 10,
  },
  content: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  username: {
    fontWeight: "600",
    fontSize: 14,
    color: "#000",
  },
  time: {
    fontSize: 12,
    color: "#999",
  },
  commentText: {
    color: "#222",
    fontSize: 14,
    marginTop: 2,
    marginBottom: 4,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 4,
  },
  commentActions: {
    marginLeft: 0,
  },
  replyActions: {
    marginLeft: 0,
  },
  replyText: {
    color: "#6B7280",
    fontSize: 13,
    fontWeight: "500",
  },
  likeButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  likeCount: {
    color: "#888",
    fontSize: 13,
  },
  editContainer: {
    marginTop: 4,
    marginBottom: 8,
  },
  editInput: {
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 8,
    padding: 8,
    fontSize: 14,
    color: "#222",
    backgroundColor: "white",
    minHeight: 60,
  },
  editActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  editButton: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 6,
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
  },
  cancelText: {
    color: "#888",
    fontSize: 14,
    fontWeight: "500",
  },
  saveText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
  },
  repliesWrapper: {
    marginTop: 12,
    marginLeft: 30,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: "#E5E7EB",
    gap: 8,
  },
  moreRepliesButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
  },
  moreRepliesText: {
    fontSize: 13,
    color: "#5d6167ff",
    fontWeight: "500",
  },
});