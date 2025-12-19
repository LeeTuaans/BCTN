import { useRouter } from "expo-router";
import moment from "moment";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Animated,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { theme } from "../constants/theme";
import { useReport } from "../contexts/ReportContext";
import { hp } from "../helpers/common";
import {
    deleteAnswerComment,
    updateAnswerComment,
} from "../services/forumService";
import Avatar from "./Avatar";
import CommentDetails from "./CommentDetails";

const AnswerCommentItem = ({
  item,
  currentUser,
  onDelete = () => {},
  onUpdate = () => {},
}) => {
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(item?.body || "");
  const { openReport } = useReport();

  const scaleAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const router = useRouter();

  const isOwner = currentUser?.id === item?.user_id;
  const canReport = currentUser?.id && currentUser.id !== item?.user_id;
  const createdAt = moment(item?.created_at).fromNow();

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

  const hasChanges = editText.trim() !== item?.body?.trim();
  const hasMenuActions = isOwner || canReport;

  const handleLongPress = () => {
    if (!currentUser?.id || !hasMenuActions) return;
    setShowContextMenu(true);
  };

  const handleEdit = () => {
    if (!isOwner) return;
    setShowContextMenu(false);
    setIsEditing(true);
    setEditText(item?.body || "");
  };

  const handleSaveEdit = async () => {
    if (!editText.trim() || !hasChanges) return;

    const res = await updateAnswerComment(item?.id, editText.trim());
    if (res.success) {
      setIsEditing(false);
      const updatedComment = res.data
        ? { ...item, ...res.data }
        : { ...item, body: editText.trim() };
      onUpdate(updatedComment);
      setEditText(updatedComment.body || "");
    } else {
      Alert.alert("Lỗi", res.msg || "Không thể cập nhật");
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditText(item?.body || "");
  };

  // Delete handler
  const handleDeleteFromMenu = () => {
    setShowContextMenu(false);
    Alert.alert("Xác nhận xóa", "Bạn có chắc chắn muốn xóa bình luận này?", [
      {
        text: "Hủy",
        style: "cancel",
      },
      {
        text: "Xóa",
        onPress: async () => {
          const res = await deleteAnswerComment(item?.id);
          if (res.success) {
            onDelete(item);
          } else {
            Alert.alert("Lỗi", res.msg || "Không thể xóa bình luận");
          }
        },
        style: "destructive",
      },
    ]);
  };

  const handleAuthorClick = () => {
    if (item.user_id === currentUser?.id) {
      router.push("/profile");
    } else {
      router.push(`/userProfile?userId=${item.user_id}`);
    }
  };

  const handleReport = () => {
    if (!canReport || !item?.id) return;
    setShowContextMenu(false);
    openReport({
      contentType: "answer_comment",
      contentId: item.id,
      targetLabel: "bình luận câu trả lời",
      metadata: {
        subtitle: item?.user?.name ? `Bởi ${item.user.name}` : undefined,
        preview: item?.body?.slice(0, 200),
      },
    });
  };

  const previewItem = useMemo(() => {
    if (item?.body && !item?.text) {
      return { ...item, text: item.body };
    }
    return item;
  }, [item]);

  return (
    <>
      <TouchableOpacity
        activeOpacity={1}
        onLongPress={handleLongPress}
        delayLongPress={500}
      >
        <View style={styles.container}>
          <TouchableOpacity onPress={handleAuthorClick}>
            <Avatar uri={item?.user?.image} size={hp(2.5)} />
          </TouchableOpacity>

          <View style={styles.content}>
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={handleAuthorClick}>
                <Text style={styles.username}>{item?.user?.name}</Text>
              </TouchableOpacity>
              <Text style={styles.dot}>•</Text>
              <Text style={styles.time}>{createdAt}</Text>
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
                  placeholder="Viết bình luận..."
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
                    style={[
                      styles.editButton,
                      styles.saveButton,
                      (!hasChanges || !editText.trim()) && styles.saveButtonDisabled
                    ]}
                    disabled={!hasChanges || !editText.trim()}
                  >
                    <Text style={styles.saveText}>Lưu</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <Text style={styles.commentText}>{item?.body}</Text>
            )}
          </View>
        </View>
      </TouchableOpacity>

      <CommentDetails
        visible={showContextMenu && hasMenuActions}
        item={previewItem}
        createdAt={createdAt}
        scaleAnim={scaleAnim}
        slideAnim={slideAnim}
        onClose={() => setShowContextMenu(false)}
        onEdit={isOwner ? handleEdit : undefined}
        onDelete={isOwner ? handleDeleteFromMenu : undefined}
        onReport={canReport ? handleReport : undefined}
        canEdit={isOwner}
        canDelete={isOwner}
        canReply={false}
      />
    </>
  );
};

export default AnswerCommentItem;

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginVertical: 6,
    paddingRight: 10,
  },
  content: {
    flex: 1,
    marginLeft: 8,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  username: {
    fontWeight: "600",
    fontSize: hp(1.5),
    color: theme.colors.textDark,
  },
  dot: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  time: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  commentText: {
    color: theme.colors.text,
    fontSize: hp(1.5),
    lineHeight: hp(2),
  },
  editContainer: {
    marginTop: 4,
  },
  editInput: {
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 8,
    padding: 8,
    fontSize: hp(1.5),
    color: theme.colors.text,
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
  },
  saveButtonDisabled: {
    backgroundColor: theme.colors.gray,
    opacity: 0.5,
  },
  cancelText: {
    color: theme.colors.textLight,
    fontSize: hp(1.4),
    fontWeight: "500",
  },
  saveText: {
    color: "white",
    fontSize: hp(1.4),
    fontWeight: "600",
  },
});