import { BlurView } from 'expo-blur';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';

const MessageActionSheet = ({
  visible,
  onClose,
  onEdit,
  onDelete,
  onCopy,
  message,
  isOwnMessage,
}) => {
  const [scaleAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    if(visible) {
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        friction: 8,
      }).start();
    } else {
      scaleAnim.setValue(0);
    }
  },[visible]);

  if(!visible) return null;

  // Check if message can be edited (not deleted, is own message, is text)
  const canEdit = isOwnMessage && !message?.is_deleted;
  const canDelete = isOwnMessage && !message?.is_deleted;




  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      {/* Backdrop */}
      <Pressable style={styles.backdrop} onPress={onClose}>
        <BlurView intensity={20} style={StyleSheet.absoluteFill} />
      </Pressable>

      {/* Action Sheet */}
      <View style={styles.container}>
        <Animated.View
          style={[
            styles.actionSheet,
            {
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          {/* Edit Button */}
          {canEdit && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                onEdit();
                onClose();
              }}
              activeOpacity={0.7}
            >
              <Icon name="edit" size={hp(2.5)} color={theme.colors.text} />
              <Text style={styles.actionText}>Chỉnh sửa</Text>
            </TouchableOpacity>
          )}

          {/* Copy Button */}
          {!message?.is_deleted && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => {
                onCopy();
                onClose();
              }}
              activeOpacity={0.7}
            >
              <Icon name="copy" size={hp(2.5)} color={theme.colors.text} />
              <Text style={styles.actionText}>Sao chép</Text>
            </TouchableOpacity>
          )}

          {/* Delete Button */}
          {canDelete && (
            <TouchableOpacity
              style={[styles.actionButton, styles.deleteButton]}
              onPress={() => {
                onDelete();
                onClose();
              }}
              activeOpacity={0.7}
            >
              <Icon name="delete" size={hp(2.5)} color={theme.colors.rose} />
              <Text style={[styles.actionText, styles.deleteText]}>
                Xóa
              </Text>
            </TouchableOpacity>
          )}

          {/* Divider */}
          <View style={styles.divider} />

          {/* Cancel Button */}
          <TouchableOpacity
            style={[styles.actionButton, styles.cancelButton]}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionText, styles.cancelText]}>Hủy</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  )
}

export default MessageActionSheet

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(10),
  },
  actionSheet: {
    backgroundColor: 'white',
    borderRadius: theme.radius.xxl,
    width: '100%',
    maxWidth: 300,
    overflow: 'hidden',
    // Shadow
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(2),
    paddingHorizontal: wp(6),
    gap: 12,
  },
  actionText: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },
  deleteButton: {
    // No special style needed
  },
  deleteText: {
    color: theme.colors.rose,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.gray + '30',
    marginHorizontal: wp(4),
  },
  cancelButton: {
    justifyContent: 'center',
    paddingVertical: hp(2),
  },
  cancelText: {
    textAlign: 'center',
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
  },
});

export const MessageContextMenu = ({
  visible,
  position, // { x, y }
  onClose,
  onEdit,
  onDelete,
  onCopy,
  message,
  isOwnMessage,
}) => {
  // Similar to above but positioned at message location
  // Implementation similar but with absolute positioning
  // Can add later if needed
};