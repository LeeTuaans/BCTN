import React from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import Avatar from './Avatar';

const CommentDetails = ({
  visible,
  item,
  createdAt,
  scaleAnim,
  slideAnim,
  onClose,
  onEdit,
  onDelete,
  onReply,
  onReport,
  canEdit = false,
  canDelete = false,
  canReply = true,
}) => {
  if (!item) return null;

  const commentText = item?.text ?? item?.body ?? '';

  const actions = [
    canReply && {
      key: 'reply',
      label: 'Trả lời',
      icon: 'send',
      onPress: onReply,
      color: theme.colors.text,
    },
    canEdit && {
      key: 'edit',
      label: 'Chỉnh sửa',
      icon: 'edit',
      onPress: onEdit,
      color: theme.colors.text,
    },
    canDelete && {
      key: 'delete',
      label: 'Xóa',
      icon: 'delete',
      onPress: onDelete,
      color: theme.colors.rose,
    },
    onReport && {
      key: 'report',
      label: 'Báo cáo',
      icon: 'flag',
      onPress: onReport,
      color: theme.colors.text,
    },
  ].filter(Boolean)

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.container}>
              {/* Comment Preview */}
              <Animated.View
                style={[
                  styles.commentBox,
                  { transform: [{ scale: scaleAnim }] },
                ]}
              >
                <View style={styles.userInfo}>
                  <Avatar
                    uri={item?.user?.image}
                    style={styles.avatar}
                  />
                  <View>
                    <Text style={styles.userName}>{item?.user?.name}</Text>
                    <Text style={styles.timeText}>{createdAt}</Text>
                  </View>
                </View>
                <Text style={styles.commentText}>{commentText}</Text>
              </Animated.View>

              {/* Action Menu */}
              <Animated.View
                style={[
                  styles.menuBox,
                  {
                    transform: [
                      { translateY: slideAnim },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
              >
                {actions.map((action, index) => (
                  <React.Fragment key={action.key}>
                    <TouchableOpacity
                      onPress={action.onPress}
                      style={styles.menuItem}
                      activeOpacity={0.7}
                    >
                      <Icon name={action.icon} size={22} color={action.color} />
                      <Text
                        style={[
                          styles.menuText,
                          action.color === theme.colors.rose && styles.dangerText,
                        ]}
                      >
                        {action.label}
                      </Text>
                    </TouchableOpacity>
                    {index < actions.length - 1 && <View style={styles.divider} />}
                  </React.Fragment>
                ))}
              </Animated.View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export default CommentDetails;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    width: "85%",
    maxWidth: 400,
  },
  commentBox: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 10,
  },
  userName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#222",
  },
  timeText: {
    fontSize: 12,
    color: "#999",
  },
  commentText: {
    fontSize: 14,
    color: "#333",
    lineHeight: 20,
  },
  menuBox: {
    backgroundColor: "white",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 5,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  menuText: {
    fontSize: 16,
    color: "#111",
    fontWeight: "500",
  },
  dangerText: {
    color: theme.colors.rose,
  },
  divider: {
    height: 1,
    backgroundColor: "#f0f0f0",
  },
});