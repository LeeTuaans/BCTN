import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { OnlineDot } from '../hooks/usePresence';
import { getSupabaseFileUrl } from '../services/imageService';
import Avatar from './Avatar';
import MediaViewer from './MediaViewer';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const MAX_MEDIA_WIDTH = SCREEN_WIDTH * 0.65;
const MAX_MEDIA_HEIGHT = SCREEN_WIDTH * 0.5;

const MessageBubble = ({ 
  message, 
  isOwn = false, 
  showAvatar = false,
  showTimestamp = false,
  onLongPress,
  isSenderOnline = false,
}) => {
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaViewerVisible, setMediaViewerVisible] = useState(false);

  // Check for attachments
  const hasAttachment = message.attachment_type && message.attachment_url;
  const isImage = message.attachment_type === 'image';
  const isVideo = message.attachment_type === 'video';
  const isDeleted = message.is_deleted;

  // Build media URL from path (attachment_url stores path like "chat_media/123.png")
  const getMediaUrl = () => {
    if (!message.attachment_url) return null;
    // If already a full URL, use it directly (for backward compatibility)
    if (message.attachment_url.startsWith('http')) {
      return message.attachment_url;
    }
    // Otherwise, build URL from path
    const fileUrl = getSupabaseFileUrl(message.attachment_url);
    return fileUrl?.uri || null;
  };

  const mediaUrl = getMediaUrl();

  // Format time
  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Check if deleted and edited
  const isEdited = message.is_edited && !isDeleted;

  const handleLongPress = () => {
    if (onLongPress) {
      onLongPress(message);
    }
  };

  const handleMediaPress = () => {
    if (hasAttachment && !isDeleted) {
      setMediaViewerVisible(true);
    }
  };

  // Render attachment content
  const renderAttachment = () => {
    if (!hasAttachment || isDeleted) return null;

    if (isImage) {
      return (
        <TouchableOpacity 
          onPress={handleMediaPress}
          activeOpacity={0.9}
          style={styles.mediaContainer}
        >
          {mediaLoading && (
            <View style={styles.mediaLoading}>
              <ActivityIndicator size="small" color={isOwn ? 'white' : theme.colors.primary} />
            </View>
          )}
          <Image
            source={{ uri: mediaUrl }}
            style={styles.mediaImage}
            contentFit="cover"
            transition={200}
            onLoadEnd={() => setMediaLoading(false)}
          />
          {/* Zoom hint */}
          <View style={styles.zoomHint}>
            <Icon name="search" size={hp(1.5)} color="white" />
          </View>
        </TouchableOpacity>
      );
    }

    if (isVideo) {
      // For video thumbnail in chat list, use a static placeholder with play button
      // Video will only play when opened in MediaViewer (fullscreen)
      return (
        <TouchableOpacity 
          onPress={handleMediaPress}
          activeOpacity={0.9}
          style={styles.mediaContainer}
        >
          {/* Video thumbnail placeholder */}
          <View style={[styles.mediaVideo, styles.videoPlaceholder]}>
            <Icon name="video" size={hp(4)} color="rgba(255,255,255,0.7)" />
          </View>
          {/* Play button overlay */}
          <View style={styles.playOverlay}>
            <View style={styles.playButton}>
              <Icon name="play" size={hp(3)} color="white" />
            </View>
          </View>
        </TouchableOpacity>
      );
    }

    return null;
  };


  return (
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
          hasAttachment && !isDeleted && styles.mediaBubble,
        ]}
      >
        {/* Attachment (image/video) */}
        {renderAttachment()}

        {/* Message content - only show if there's text content or deleted */}
        {(isDeleted || (!hasAttachment || (hasAttachment && message.content && !['Hình ảnh', 'Video'].includes(message.content)))) && (
          <Text
            style={[
              styles.text,
              isOwn ? styles.ownText : styles.otherText,
              isDeleted && styles.deletedText,
              hasAttachment && !isDeleted && styles.mediaText,
            ]}
          >
            {isDeleted ? '[Tin nhắn đã bị xóa]' : message.content}
          </Text>
        )}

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
                  <Icon name="check" size={hp(1.6)} color="rgba(255, 255, 255, 0.9)" strokeWidth={2.5} />
                ) : (
                  // Single check mark (đã gửi)
                  <Icon name="checkSingle" size={hp(1.6)} color="rgba(255, 255, 255, 0.9)" strokeWidth={2.5} />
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

      {/* Media Viewer Modal */}
      <MediaViewer
        visible={mediaViewerVisible}
        mediaUri={mediaUrl}
        mediaType={message.attachment_type}
        onClose={() => setMediaViewerVisible(false)}
      />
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
  // Media styles
  mediaBubble: {
    padding: 4,
    overflow: 'hidden',
  },
  mediaContainer: {
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  mediaImage: {
    width: MAX_MEDIA_WIDTH,
    height: MAX_MEDIA_HEIGHT,
    borderRadius: 14,
  },
  mediaVideo: {
    width: MAX_MEDIA_WIDTH,
    height: MAX_MEDIA_HEIGHT,
    borderRadius: 14,
    backgroundColor: '#000',
  },
  mediaLoading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.1)',
    zIndex: 1,
    borderRadius: 14,
  },
  zoomHint: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    padding: 4,
  },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playButton: {
    width: hp(6),
    height: hp(6),
    borderRadius: hp(3),
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoPlaceholder: {
    backgroundColor: '#1a1a2e',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaText: {
    marginTop: 6,
    paddingHorizontal: wp(2),
  },
})