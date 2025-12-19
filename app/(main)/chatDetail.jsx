import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../assets/icons';
import Avatar from '../../components/Avatar';
import Loading from '../../components/Loading';
import MessageActionSheet from '../../components/MessageActionSheet';
import MessageBubble from '../../components/MessageBubble';
import ScreenWrapper from '../../components/ScreenWrapper';
import TypingIndicator from '../../components/TypingIndicator';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useChat } from '../../contexts/ChatContext';
import { hp, wp } from '../../helpers/common';
import usePresence, { formatLastSeen, OnlineDot } from '../../hooks/usePresence';
import { getOrCreateConversation } from '../../services/chatService';
import { uploadFile } from '../../services/imageService';



const ChatDetail = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    messages,
    messagesLoading,
    hasMoreMessages,
    typingUsers,
    setCurrentConversationId,
    loadMessages,
    handleSendMessage,
    handleMarkAsRead,
    handleTypingStatus,
    handleEditMessage,
    handleDeleteMessage, 
  } = useChat();
  const { presenceMap, getPresence } = usePresence();

  // ============================================================================
  // STATE
  // ============================================================================
  const [conversationId, setConversationId] = useState(
    params.conversationId || null
  );
  const [inputText, setInputText] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [initializing, setInitializing] = useState(true);

  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [onlineStatus, setOnlineStatus] = useState({
    is_online: false,
    last_seen: null,
  });
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  // Refs
  const flatListRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const loadMessagesRef = useRef(loadMessages);
  const handleTypingStatusRef = useRef(handleTypingStatus);
  const handleMarkAsReadRef = useRef(handleMarkAsRead);
  const initKeyRef = useRef(null);
  useEffect(() => {
    loadMessagesRef.current = loadMessages;
  }, [loadMessages]);

  useEffect(() => {
    handleTypingStatusRef.current = handleTypingStatus;
  }, [handleTypingStatus]);

  useEffect(() => {
    handleMarkAsReadRef.current = handleMarkAsRead;
  }, [handleMarkAsRead]);

  // Other user info from params
  const otherUser = {
    id: params.otherUserId,
    name: params.otherUserName,
    image: params.otherUserImage,
  };

  // ============================================================================
  // INITIALIZE CONVERSATION
  // ============================================================================
  const initKey = `${params.conversationId || ''}-${params.otherUserId || ''}`;

  useEffect(() => {
    if (!user?.id) return;
    if (!params.conversationId && !params.otherUserId) return;
    if (initKeyRef.current === initKey) return;

    initKeyRef.current = initKey;

    let isMounted = true;
    let activeConversationId = null;

    const initConversation = async () => {
      setInitializing(true);

      let convId = params.conversationId || null;

      if(!convId && params.otherUserId) {
        const res = await getOrCreateConversation(user.id, params.otherUserId);
        if(res.success) {
          convId = res.data.id;
          setConversationId(convId);
        } else {
          Alert.alert('Lỗi', 'Không thể tạo cuộc trò chuyện mới.');
          router.back();
          return;
        }
      } else if (convId) {
        setConversationId(convId);
      }

      if (!convId) return;

      activeConversationId = convId;
      setCurrentConversationId(convId);

      await loadMessagesRef.current(convId);

      if (isMounted) {
        setInitializing(false);
      }
    };

    initConversation();

    return () => {
      isMounted = false;
      initKeyRef.current = null;
      setCurrentConversationId(null);

      if(typingTimeoutRef.current && activeConversationId) {
        handleTypingStatusRef.current(activeConversationId, false);
        clearTimeout(typingTimeoutRef.current);
      }
    };
  },[user?.id, initKey, router, params.conversationId, params.otherUserId, setCurrentConversationId]);

  // ============================================================================
  // MARK AS READ
  // ============================================================================
  useEffect(() => {
     // Mark messages as read khi vào chat screen
      if(conversationId) {
      handleMarkAsReadRef.current(conversationId);
     }
    },[conversationId]);

  // Mark as read khi có message mới
  useEffect(() => {
    if(conversationId && messages.length > 0) {
      const hasUnreadMessages = messages.some(
        (msg) => msg.sender_id !== user?.id && !msg.is_read
      );
      if(hasUnreadMessages) {
        handleMarkAsReadRef.current(conversationId);
      }
    }
  },[messages, conversationId,user?.id]);


  useEffect(() => {
    let isMounted = true;

    const loadPresence = async () => {
      if (!params.otherUserId) return;
      const res = await getPresence(params.otherUserId);
      if (res && isMounted) {
        setOnlineStatus(res);
      }
    };

    loadPresence();

    return () => {
      isMounted = false;
    };
  }, [params.otherUserId, getPresence]);

  useEffect(() => {
    if (!params.otherUserId) return;
    const presence = presenceMap[params.otherUserId];
    if (presence) {
      setOnlineStatus(presence);
    }
  }, [presenceMap, params.otherUserId]);

  // ============================================================================
  // HANDLERS
  // ============================================================================
  const handleSend = async () => {
    if (!inputText.trim() || !conversationId) return;

    const messageContent = inputText.trim();
    setInputText(''); // clear input ngay lập tức

    // Stop typing indicator
    if(typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    handleTypingStatus(conversationId, false);

    // // Send message
    // const res = await handleSendMessage(conversationId, messageContent);
    // if(!res || !res.success) {
    //   Alert.alert('Lỗi', res?.msg || 'Không thể gửi tin nhắn.');
    //   setInputText(messageContent); // Restore text nếu fail
    // }

    // Check if editing
  if (isEditing && editingMessageId) {
    // Edit existing message
    setInputText(''); // Clear immediately
    setIsEditing(false);
    
    const res = await handleEditMessage(editingMessageId, messageContent);
    if (!res || !res.success) {
      Alert.alert('Lỗi', res?.msg || 'Không thể chỉnh sửa tin nhắn');
      setInputText(messageContent); // Restore
      setIsEditing(true);
    } else {
      setEditingMessageId(null);
    }
  } else {
    // Send new message
    setInputText(''); // Clear immediately
    
    const res = await handleSendMessage(conversationId, messageContent);
    if (!res || !res.success) {
      Alert.alert('Lỗi', res?.msg || 'Không thể gửi tin nhắn');
      setInputText(messageContent); // Restore
    }
  }

    //Scroll to bottom
    setTimeout(() => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    }, 100);
  };

  const handleChangeText = (text) => {
    setInputText(text);

    if(!conversationId) return;

    // Update typing status
    handleTypingStatusRef.current(conversationId, true);

    //Clear previous timeout
    if(typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    //Set new timeout (3s)
    typingTimeoutRef.current = setTimeout(() => {
      handleTypingStatusRef.current(conversationId, false);
    }, 3000);
  };

  const handleLoadMore = async () => {
    if(!hasMoreMessages || loadingMore || messagesLoading) return;

    setLoadingMore(true);
    await loadMessages(conversationId, true); // loadMore = true
    setLoadingMore(false);
  };

  const handleMessageLongPress = (message) => {
    setSelectedMessage(message);
    setActionSheetVisible(true);
  };

  const handleEditAction = () => {
    if (!selectedMessage) return;
    
    setIsEditing(true);
    setEditingMessageId(selectedMessage.id);
    setInputText(selectedMessage.content);
    setActionSheetVisible(false);
  };

  const handleDeleteAction = () => {
    if (!selectedMessage) return;

    Alert.alert(
      'Xóa tin nhắn',
      'Tin nhắn sẽ bị xóa với mọi người. Bạn có chắc chắn?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            const res = await handleDeleteMessage(selectedMessage.id);
            if (!res || !res.success) {
              Alert.alert('Lỗi', res?.msg || 'Không thể xóa tin nhắn');
            }
            setActionSheetVisible(false);
          },
        },
      ]
    );
  };

  const handleCopyAction = async () => {
    if (!selectedMessage) return;

    await Clipboard.setStringAsync(selectedMessage.content);
    Alert.alert('Đã sao chép', 'Tin nhắn đã được sao chép');
    setActionSheetVisible(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditingMessageId(null);
    setInputText('');
  };

  // ============================================================================
  // MEDIA PICKER HANDLERS
  // ============================================================================
  const handlePickMedia = async () => {
    // Show options to pick image or video
    Alert.alert(
      'Gửi media',
      'Chọn loại media bạn muốn gửi',
      [
        { text: 'Hủy', style: 'cancel' },
        { 
          text: 'Ảnh', 
          onPress: () => pickMedia('image')
        },
        { 
          text: 'Video', 
          onPress: () => pickMedia('video')
        },
      ]
    );
  };

  const pickMedia = async (mediaType) => {
    try {
      // Request permissions
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Lỗi', 'Cần cấp quyền truy cập thư viện ảnh');
        return;
      }

      // Configure picker options
      const pickerOptions = {
        mediaTypes: mediaType === 'image' 
          ? ImagePicker.MediaTypeOptions.Images 
          : ImagePicker.MediaTypeOptions.Videos,
        allowsEditing: false,
        quality: mediaType === 'image' ? 0.8 : 1,
        // For videos, we don't limit duration (user requested no limit)
      };

      const result = await ImagePicker.launchImageLibraryAsync(pickerOptions);

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        await handleSendMedia(asset.uri, mediaType);
      }
    } catch (error) {
      console.log('pickMedia error:', error);
      Alert.alert('Lỗi', 'Không thể chọn media');
    }
  };

  const handleSendMedia = async (uri, mediaType) => {
    if (!conversationId || !user?.id) return;

    try {
      setIsUploadingMedia(true);

      // Upload media to Supabase Storage
      const isImage = mediaType === 'image';
      const folderName = 'chat_media';
      
      const uploadResult = await uploadFile(folderName, uri, isImage);
      
      if (!uploadResult.success) {
        Alert.alert('Lỗi', uploadResult.msg || 'Không thể tải lên media');
        return;
      }

      // Store the file path (not full URL) - same as posts
      // uploadResult.data is the path like "chat_media/123456.png"
      const attachmentPath = uploadResult.data;

      // Send message with attachment path
      const res = await handleSendMessage(
        conversationId, 
        '', // No text content
        mediaType,
        attachmentPath
      );

      if (!res || !res.success) {
        Alert.alert('Lỗi', res?.msg || 'Không thể gửi tin nhắn');
      } else {
        // Scroll to bottom
        setTimeout(() => {
          flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
        }, 100);
      }
    } catch (error) {
      console.log('handleSendMedia error:', error);
      Alert.alert('Lỗi', 'Không thể gửi media');
    } finally {
      setIsUploadingMedia(false);
    }
  };

  // ============================================================================
  // RENDER
  // ============================================================================
  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
        activeOpacity={0.7}
      >
        <Icon name="arrowLeft" size={hp(2.8)} color={theme.colors.text} />
      </TouchableOpacity>

      <View style={styles.headerCenter}>
        {/* ✅ Avatar with online dot */}
        <View style={{ position: 'relative' }}>
          <Avatar uri={otherUser.image} size={hp(4.5)} />
          {onlineStatus.is_online && (
            <OnlineDot isOnline={true} size={12} style={{ bottom: 0, right: 0 }} />
          )}
        </View>
        
        <View style={styles.headerText}>
          <Text style={styles.headerName} numberOfLines={1}>
            {otherUser.name || 'Unknown'}
          </Text>
          {/* Online status text */}
          <Text style={styles.headerStatus}>
            {onlineStatus.is_online 
              ? 'Đang hoạt động' 
              : `Hoạt động ${formatLastSeen(onlineStatus.last_seen)}`}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderMessage = ({ item, index }) => {
    const isOwn = item.sender_id === user?.id;
    const prevMessage = messages[index + 1];
    const nextMessage = messages[index - 1];

    // Show avatar nếu:
    // - Là message đầu tiên của người gửi (prevMessage khác người)
    const showAvatar =
      !isOwn &&
      (!prevMessage || prevMessage.sender_id !== item.sender_id);

    // Show timestamp nếu:
    // - Là message cuối của người gửi (nextMessage khác người)
    // - Hoặc khoảng cách > 5 phút
    const showTimestamp =
      !nextMessage ||
      nextMessage.sender_id !== item.sender_id ||
      new Date(item.created_at) - new Date(nextMessage.created_at) > 300000;

    return (
      <MessageBubble
        message={item}
        isOwn={isOwn}
        showAvatar={showAvatar}
        showTimestamp={showTimestamp}
        onLongPress={handleMessageLongPress}
        isSenderOnline={!isOwn ? onlineStatus.is_online : undefined}
      />
    );
  };

  const renderFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.loadingMore}>
          <Loading />
        </View>
      );
    }
    return null;
  };

  const renderEmpty = () => {
    if (initializing || messagesLoading) {
      return (
        <View style={styles.emptyContainer}>
          <Loading />
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Icon name="message" size={hp(8)} color={theme.colors.gray} />
        <Text style={styles.emptyText}>Chưa có tin nhắn</Text>
        <Text style={styles.emptySubtext}>
          Gửi tin nhắn để bắt đầu cuộc trò chuyện
        </Text>
      </View>
    );
  };

  // Check typing status
  const typingUsersInConv = typingUsers[conversationId] || {};
  const isOtherUserTyping = Object.keys(typingUsersInConv).some(
    (userId) => userId !== user?.id
  );
  
  return (
    <ScreenWrapper bg="white">
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        {/* Header */}
        {/* , { paddingTop: insets.top } */}
        <View style={[styles.headerWrapper]}>
          {renderHeader()}
        </View>

        {/* Messages list */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={renderFooter}
          inverted // Đảo ngược để message mới nhất ở dưới
          contentContainerStyle={[
            styles.messagesList,
            messages.length === 0 && styles.emptyList,
          ]}
          showsVerticalScrollIndicator={false}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
        />

        {/* Typing indicator */}
        {isOtherUserTyping && (
          <TypingIndicator
            userName={otherUser.name}
            userImage={otherUser.image}
            showAvatar={true}
          />
        )}

        {/* Input box */}
        <View style={[styles.inputWrapper, { paddingBottom: insets.bottom }]}>
          {isEditing && (
            <View style={styles.editingIndicator}>
              <View style={styles.editingTextContainer}>
                <Icon name="edit" size={hp(1.8)} color={theme.colors.primary} />
                <Text style={styles.editingText}>Đang chỉnh sửa tin nhắn</Text>
              </View>
              <TouchableOpacity onPress={handleCancelEdit}>
                <Icon name="close" size={hp(2)} color={theme.colors.textLight} />
              </TouchableOpacity>
            </View>
          )}
          <View style={styles.inputContainer}>
            {/* Media picker button */}
            <TouchableOpacity
              style={styles.mediaButton}
              onPress={handlePickMedia}
              disabled={isUploadingMedia || isEditing}
              activeOpacity={0.7}
            >
              {isUploadingMedia ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Icon 
                  name="image" 
                  size={hp(2.5)} 
                  color={isEditing ? theme.colors.textLight : theme.colors.primary} 
                />
              )}
            </TouchableOpacity>

            {/* Text input */}
            <TextInput
              style={styles.input}
              placeholder="Nhắn tin..."
              placeholderTextColor={theme.colors.textLight}
              value={inputText}
              onChangeText={handleChangeText}
              multiline
              maxLength={5000}
            />

            {/* Send button */}
            <TouchableOpacity
              style={[
                styles.sendButton,
                !inputText.trim() && styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={!inputText.trim()}
              activeOpacity={0.7}
            >
              <Icon
                name="send"
                size={hp(2.5)}
                color={inputText.trim() ? theme.colors.primary : theme.colors.textLight}
              />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
      <MessageActionSheet
        visible={actionSheetVisible}
        onClose={() => setActionSheetVisible(false)}
        onEdit={handleEditAction}
        onDelete={handleDeleteAction}
        onCopy={handleCopyAction}
        message={selectedMessage}
        isOwnMessage={selectedMessage?.sender_id === user?.id}
      />
    </ScreenWrapper>
  )
}

export default ChatDetail

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  headerWrapper: {
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray + '30',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    gap: 12,
  },
  backButton: {
    padding: 4,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  headerName: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  headerStatus: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  headerButton: {
    padding: 4,
  },
  messagesList: {
    paddingTop: hp(2),
  },
  emptyList: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(10),
    gap: 12,
    transform: [{ scaleY: -1 }], // Flip back vì FlatList inverted
  },
  emptyText: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: hp(1.75),
    color: theme.colors.textLight,
    textAlign: 'center',
  },
  loadingMore: {
    paddingVertical: hp(2),
    alignItems: 'center',
  },
  inputWrapper: {
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray + '30',
    paddingHorizontal: wp(4),
    paddingTop: hp(1),
    paddingBottom: hp(1),
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.gray + '30',
    borderRadius: 24,
    paddingHorizontal: wp(3),
    paddingVertical: hp(1),
    gap: 8,
  },
  mediaButton: {
    width: hp(4),
    height: hp(4),
    borderRadius: hp(2),
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    fontSize: hp(1.85),
    color: theme.colors.textDark,
    maxHeight: hp(12),
    paddingVertical: 0,
  },
  sendButton: {
    width: hp(4),
    height: hp(4),
    borderRadius: hp(2),
    backgroundColor: theme.colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: 'transparent',
  },
  editingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1),
    backgroundColor: theme.colors.primary + '10',
    borderRadius: 12,
    marginBottom: hp(1),
  },
  editingTextContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editingText: {
    fontSize: hp(1.75),
    color: theme.colors.primary,
    fontWeight: theme.fonts.medium,
  },
})