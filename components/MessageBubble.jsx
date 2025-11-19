import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { OnlineDot } from '../hooks/usePresence';
import Avatar from './Avatar';

const MessageBubble = ({ 
  message, 
  isOwn = false, 
  showAvatar = false,
  showTimestamp = false,
  onLongPress,
  isSenderOnline = false,
}) => {
  // Format time
  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Check if deleted
  const isDeleted = message.is_deleted;
  const isEdited = message.is_edited && !isDeleted;

  const handleLongPress = () => {
    if (onLongPress) {
      onLongPress(message);
    }
  };


  return (
  //   <View style={[styles.container, isOwn && styles.ownContainer]}>
  //   {/* Avatar (chỉ hiện cho message từ người khác) */}
  //   {showAvatar && !isOwn && (
  //     <View style={styles.avatarWrapper}>
  //       <Avatar
  //         uri={message.sender?.image}
  //         size={hp(3.5)}
  //         style={styles.avatar}
  //       />
  //     </View>
  //   )}

  //   {/* Placeholder khi không có avatar */}
  //   {!showAvatar && !isOwn && <View style={styles.avatarPlaceholder} />}

  //   {/* Message bubble */}
  //   <View
  //     style={[
  //       styles.bubble,
  //       isOwn ? styles.ownBubble : styles.otherBubble,
  //       isDeleted && styles.deletedBubble,
  //     ]}
  //   >
  //     {/* Message content */}
  //     <Text
  //       style={[
  //         styles.text,
  //         isOwn ? styles.ownText : styles.otherText,
  //         isDeleted && styles.deletedText,
  //       ]}
  //     >
  //       {isDeleted ? '[Tin nhắn đã bị xóa]' : message.content}
  //     </Text>

  //     {/* Timestamp + Read status */}
  //     {showTimestamp && (
  //       <View style={styles.footer}>
  //         <Text style={[styles.timestamp, isOwn && styles.ownTimestamp]}>
  //           {formatTime(message.created_at)}
  //         </Text>

  //         {/* Read status (chỉ cho message của mình) */}
  //         {isOwn && !isDeleted && (
  //           <View style={styles.readStatus}>
  //             {message.is_read ? (
  //               // Double check mark (đã đọc)
  //               <Text style={styles.checkmark}>✓✓</Text>
  //             ) : (
  //               // Single check mark (đã gửi)
  //               <Text style={styles.checkmark}>✓</Text>
  //             )}
  //           </View>
  //         )}
  //       </View>
  //     )}
  //   </View>

  //   {/* Optimistic indicator */}
  //   {message._isOptimistic && (
  //     <View style={styles.sendingIndicator}>
  //       <Text style={styles.sendingText}>Đang gửi...</Text>
  //     </View>
  //   )}
  // </View>
  <TouchableOpacity
      style={[styles.container, isOwn && styles.ownContainer]}
      onLongPress={handleLongPress}
      delayLongPress={500}
      activeOpacity={0.8}
      disabled={!onLongPress}
    >
      {/* Avatar (chỉ hiện cho message từ người khác) */}
      {showAvatar && !isOwn && (
        <View style={styles.avatarWrapper}>
          <Avatar
            uri={message.sender?.image}
            size={hp(3.5)}
            style={styles.avatar}
          />
          <OnlineDot
            isOnline={isSenderOnline}
            size={10}
            style={styles.inlineOnlineDot}
          />
        </View>
      )}

      {/* Placeholder khi không có avatar */}
      {!showAvatar && !isOwn && <View style={styles.avatarPlaceholder} />}

      {/* Message bubble */}
      <View
        style={[
          styles.bubble,
          isOwn ? styles.ownBubble : styles.otherBubble,
          isDeleted && styles.deletedBubble,
        ]}
      >
        {/* Message content */}
        <Text
          style={[
            styles.text,
            isOwn ? styles.ownText : styles.otherText,
            isDeleted && styles.deletedText,
          ]}
        >
          {isDeleted ? '[Tin nhắn đã bị xóa]' : message.content}
        </Text>

        {/* Edited indicator */}
        {isEdited && (
          <Text style={[styles.editedText, isOwn && styles.editedTextOwn]}>
            (đã chỉnh sửa)
          </Text>
        )}

        {/* Timestamp + Read status */}
        {showTimestamp && (
          <View style={styles.footer}>
            <Text style={[styles.timestamp, isOwn && styles.ownTimestamp]}>
              {formatTime(message.created_at)}
            </Text>

            {/* Read status (chỉ cho message của mình) */}
            {isOwn && !isDeleted && (
              <View style={styles.readStatus}>
                {message.is_read ? (
                  // Double check mark (đã đọc)
                  <Text style={styles.checkmark}>✓✓</Text>
                ) : (
                  // Single check mark (đã gửi)
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </View>
            )}
          </View>
        )}
      </View>

      {/* Optimistic indicator */}
      {message._isOptimistic && (
        <View style={styles.sendingIndicator}>
          <Text style={styles.sendingText}>Đang gửi...</Text>
        </View>
      )}
    </TouchableOpacity>
  )
}

export default MessageBubble

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 2,
    paddingHorizontal: wp(4),
  },
  ownContainer: {
    flexDirection: 'row-reverse',
  },
  avatarWrapper: {
    marginRight: wp(2),
    marginBottom: 4,
    position: 'relative',
  },
  avatar: {
    // Avatar styles
  },
  avatarPlaceholder: {
    width: hp(3.5) + wp(2), // Avatar size + margin
  },
  bubble: {
    maxWidth: '75%',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    borderRadius: 18,
    // Shadow
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    elevation: 1,
  },
  ownBubble: {
    backgroundColor: theme.colors.primary,
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    backgroundColor: theme.colors.gray + '60',
    borderBottomLeftRadius: 4,
  },
  deletedBubble: {
    backgroundColor: theme.colors.gray + '40',
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: theme.colors.textLight,
  },
  text: {
    fontSize: hp(1.85),
    lineHeight: hp(2.4),
  },
  ownText: {
    color: 'white',
  },
  otherText: {
    color: theme.colors.textDark,
  },
  deletedText: {
    color: theme.colors.textLight,
    fontStyle: 'italic',
  },
  editedText: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
    fontStyle: 'italic',
    marginTop: 2,
  },
  editedTextOwn: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 4,
  },
  timestamp: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  ownTimestamp: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  readStatus: {
    marginLeft: 2,
  },
  checkmark: {
    fontSize: hp(1.4),
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: 'bold',
  },
  sendingIndicator: {
    marginLeft: wp(2),
    marginBottom: 4,
  },
  sendingText: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
    fontStyle: 'italic',
  },
  inlineOnlineDot: {
    bottom: -2,
    right: -2,
  },
})