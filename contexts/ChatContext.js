import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { getConversations, getMessages, getTotalUnreadCount, markMessagesAsRead, sendMessage, updateTypingStatus } from "../services/chatService";
import { useAuth } from "./AuthContext";
import { useRealtime } from "./RealtimeContext";

const ChatContext = createContext();

export const ChatProvider = ({ children}) => {
  const {user} = useAuth();
  const { setupChannel, cleanupChannel } = useRealtime();

  // Conversations list
  const [conversations, setConversations] = useState([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);

  // Current conversation messages
  const [currentConversationId, setCurrentConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(true);

  // Typing status
  const [typingUsers, setTypingUsers] = useState({});

  // Unread count (for badge)
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);

   /**
   * Load conversations list
   */
  const loadConversations = useCallback(async () =>{
    if(!user?.id) return;

    setConversationsLoading(true);
    const res = await getConversations(user.id);
    setConversationsLoading(false);

    if(res.success){
      setConversations(res.data);
    } else {
      console.log('loadConversations error:', res.msg);
    }
  },[user?.id]);

  /**
   * Load messages trong conversation
   */
  const loadMessages = useCallback(async (conversationId, loadMore = false) => {
    if(!conversationId) return;

    setMessagesLoading(true);

    const before = loadMore && messages.length > 0 ? messages[messages.length - 1].created_at : null;
    const res = await getMessages(conversationId, 20, before);
    setMessagesLoading(false);

    if(res.success) {
      const newMessages = res.data;
      if(loadMore) {
        // show các tin nhắn cũ hơn
        setMessages(prev => [...prev,...newMessages]);
      } else {
        setMessages(newMessages);
      }
      setHasMoreMessages(newMessages.length === 20);
    } else {
      console.log('loadMessages error:', res.msg);
    }
  },[messages]);
  

  /**
   * Load total unread count
   */
  const loadUnreadCount = useCallback(async () => {
    if(!user?.id) return;

    const res = await getTotalUnreadCount(user.id);
    if(res.success) {
      setTotalUnreadCount(res.data);
    }
  },[user?.id]);

  /**
   * Refresh conversations (pull to refresh)
   */
  const refreshConversations = useCallback(async () => {
    await loadConversations();
    await loadUnreadCount();

  },[loadConversations, loadUnreadCount]);
  
  /**
   * Refresh messages (pull to refresh)
   */
  const refreshMessages = useCallback(async () => {
    if(currentConversationId) {
      await loadMessages(currentConversationId, false);
    }
  },[currentConversationId, loadMessages]);

  // ============================================================================
  // MESSAGE ACTIONS
  // ============================================================================
  /**
   * Send message
   */
  const handleSendMessage = useCallback(async (conversationId, content) => {
    if(!user?.id || !conversationId || !content?.trim()) return;

    const tempMessage ={
      id: `temp-${Date.now()}`,
      conversation_id: conversationId,
      sender_id: user.id,
      content: content.trim(),
      created_at: new Date().toISOString(),
      is_read: false,
      is_delete: false,
      sender: {
        id: user.id,
        name: user.name,
        image: user.image,
      },
      _isOptimistic: true, // Kỹ thuật Optimistic UI: hiển thị kết quả lên UI ngay lập tức, trc khi sever trả về phản hồi thật
    };

    // add to message array immediately
    setMessages(prev => [tempMessage, ...prev]);

    // send to sever
    const res = await sendMessage({
      conversationId,
      sender_id: user.id,
      content: content.trim(),
    });

    if(res.success) {
      // Replace temp message with real message from server
      setMessages(prev => prev.map(msg => msg.id === tempMessage.id ? {...res.data, _isOptimistic: false} : msg));
    } else {
      setMessages(prev => prev.filter(msg => msg.id !== tempMessage.id));
      console.log('handleSendMessage error:', res.msg);
      return { success: false, msg: res.msg };
    }
    return { success: true };
  },[user]);

  /**
   * Mark messages as read
   */
  const handleMarkAsRead = useCallback(async (conversationId) => {
    if(!user?.id || !conversationId) return;

    // Optimistic update - Mark local messages as read
    setMessages(prev => 
      prev.map(msg => 
        msg.sender_id !== user.id && !msg.is_read 
        ? {...msg, is_read: true, read_at: new Date().toISOString()} : msg));

    // Update conversation unread count
    setConversations(prev => {
      let unreadToClear = 0;
      const next = prev.map(conv => {
        if (conv.id === conversationId) {
          unreadToClear = conv.unreadCount || 0;
          if (unreadToClear === 0) {
            return conv;
          }
          return { ...conv, unreadCount: 0 };
        }
        return conv;
      });

      if (unreadToClear > 0) {
        setTotalUnreadCount(prevTotal => Math.max(0, prevTotal - unreadToClear));
      }

      return next;
    });

    // Call API
    const res = await markMessagesAsRead(conversationId, user.id);
    if (!res.success) {
      console.log('handleMarkAsRead error:', res.msg);
      // Rollback có thể làm sau nếu cần
    }
  },[user?.id]);

  const handleTypingStatus = useCallback(async (conversationId, isTyping) => {
    if (!user?.id || !conversationId) return;

    await updateTypingStatus(conversationId, user.id, isTyping);
  }, [user?.id]);

/**
 * Edit message
 */
const handleEditMessage = useCallback(async (messageId, newContent) => {
  if(!user?.id || !messageId || !newContent?.trim()) {
    return { success: false, msg: 'Missing data' };
  }

   // Optimistic update
  const originalMessages = [...messages];
  setMessages(prev => prev.map(msg => msg.id === messageId ? {
     ...msg, 
    content: newContent.trim(), 
    is_edited: true, 
    edited_at: new Date().toISOString()
  }
  : msg
));

  // Call API
  const { editMessage: editMessageAPI } = await import('../services/chatService');
  const res = await editMessageAPI(messageId, newContent, user.id);

  if(!res.success) {
    // Rollback on error
    setMessages(originalMessages);
    console.log('handleEditMessage error:', res.msg);
    return { success: false, msg: res.msg };
  }
  return { success: true };

},[user?.id, messages]);


/**
 * Delete message
 */
const handleDeleteMessage = useCallback(async (messageId) => {
  if (!user?.id || !messageId) return { success: false, msg: 'Missing data' };

  // Optimistic update
  const originalMessages = [...messages];
  setMessages(prev => prev.map(msg => 
    msg.id === messageId 
      ? { 
          ...msg, 
          is_deleted: true, 
          deleted_at: new Date().toISOString(),
          content: '[Tin nhắn đã bị xóa]' 
        }
      : msg
  ));

  // Call API
  const { deleteMessage: deleteMessageAPI } = await import('../services/chatService');
  const res = await deleteMessageAPI(messageId, user.id);
  
  if (!res.success) {
    // Rollback on error
    setMessages(originalMessages);
    console.log('handleDeleteMessage error:', res.msg);
    return { success: false, msg: res.msg };
  }
  
  return { success: true };
}, [user?.id, messages]);







  // ============================================================================
  // REALTIME - CONVERSATIONS CHANNEL
  // ============================================================================
  /**
   * Handle realtime events cho conversations
   */
  const handleConversationEvent = useCallback(async (payload) => {
    console.log('[Chat] Conversation event: ', payload.eventType);

    const conversation = payload.new || payload.old;
      if (conversation && user?.id) {
      const isRelevant = 
        conversation.user1_id === user.id || 
        conversation.user2_id === user.id;
      
        if (!isRelevant) {
          console.log('[Chat] Ignoring irrelevant conversation event');
          return;
        }
      }

     // UPDATE STATE TRỰC TIẾP thay vì gọi loadConversations()
    if(payload.eventType === 'INSERT') {
      // Fetch conversation với user info
      const { data: newConv } = await supabase
        .from('conversations')
        .select(`
          *,
          user1: user1_id(id, name, image),
          user2: user2_id(id, name, image)
        `)
        .eq('id', payload.new.id)
        .single();

      if (newConv) {
        const otherUser = newConv.user1_id === user.id ? newConv.user2 : newConv.user1;
        const unreadCount = newConv.user1_id === user.id ? newConv.user1_unread : newConv.user2_unread;

        setConversations(prev => {
          const exists = prev.some(conv => conv.id === newConv.id);
          if (exists) return prev;

          if (unreadCount && unreadCount > 0) {
            setTotalUnreadCount(prevTotal => prevTotal + unreadCount);
          }

          return [{
            ...newConv,
            otherUser,
            unreadCount,
          }, ...prev];
        });
      }
    }

    if(payload.eventType === 'UPDATE') {
      // Update existing conversation
      const { data: updatedConv } = await supabase
        .from('conversations')
        .select(`
          *,
          user1: user1_id(id, name, image),
          user2: user2_id(id, name, image)
        `)
        .eq('id', payload.new.id)
        .single();

      if (updatedConv) {
        const otherUser = updatedConv.user1_id === user.id ? updatedConv.user2 : updatedConv.user1;
        const unreadCount = updatedConv.user1_id === user.id ? updatedConv.user1_unread : updatedConv.user2_unread;

        setConversations(prev => {
          const index = prev.findIndex(conv => conv.id === updatedConv.id);

          if (index === -1) {
            if (unreadCount && unreadCount > 0) {
              setTotalUnreadCount(prevTotal => prevTotal + unreadCount);
            }

            return [{
              ...updatedConv,
              otherUser,
              unreadCount,
            }, ...prev];
          }

          const oldUnread = prev[index].unreadCount || 0;

          if ((unreadCount || 0) !== oldUnread) {
            setTotalUnreadCount(prevTotal => Math.max(0, prevTotal - oldUnread + (unreadCount || 0)));
          }

          const next = [...prev];
          next[index] = {
            ...updatedConv,
            otherUser,
            unreadCount,
          };

          return next;
        });
      }
    }

    if(payload.eventType === 'DELETE') {
      // remove conversation from list 
      setConversations(prev => {
        const removed = prev.find(conv => conv.id === payload.old.id);
        if (removed?.unreadCount) {
          setTotalUnreadCount(prevTotal => Math.max(0, prevTotal - removed.unreadCount));
        }
        return prev.filter(conv => conv.id !== payload.old.id);
      });
    }
  },[user?.id]);

  /**
   * Setup conversations realtime channel
   */
  useEffect(() => {
    if(!user?.id) return;

    console.log('[Chat] Setting up conversations channel');

    setupChannel({
      name: 'conversations',
      table: 'conversations',
      event: '*',
      onChange: handleConversationEvent, //ios
      onInsert: handleConversationEvent,
      onUpdate: handleConversationEvent,
      onDelete: handleConversationEvent,
    });

    return () => {
      console.log('[Chat] Cleanup conversations channel');
      cleanupChannel('conversations');
    };
  },[user?.id, handleConversationEvent, setupChannel, cleanupChannel]);

  // ============================================================================
  // REALTIME - MESSAGES CHANNEL (Current conversation)
  // ============================================================================

  /**
   * Handle realtime events cho messages
   */
  const handleMessageEvent = useCallback(async (payload) => {
    console.log('[Chat] Message event:', payload.eventType, payload.new?.id);

    if(payload.eventType === 'INSERT' && payload.new) {
      let newMessage = { ...payload.new };

      // FETCH SENDER INFO nếu chưa có
      if (!newMessage.sender && newMessage.sender_id) {
        const { data: senderData } = await supabase
          .from('users')
          .select('id, name, image')
          .eq('id', newMessage.sender_id)
          .single();
        
        if (senderData) {
          newMessage.sender = senderData;
        }
      }

      // Chỉ thêm nếu thuộc current conversation
      if(newMessage.conversation_id === currentConversationId) {
        // Check nếu là message của mình (đã có optimistic update)
        const isOwnMessage = newMessage.sender_id === user?.id;
        if(isOwnMessage){
          // Replace optimistic message với real message
          setMessages(prev => {
            const optimisticIndex = prev.findIndex(m => m._isOptimistic);
            if(optimisticIndex !== -1) {
              // Replace optimistic message
              const updated = [...prev];
              updated[optimisticIndex] = newMessage;
              return updated;
            }
            return prev; // Không tìm thấy optimistic → Skip (đã được xử lý)
          });
        } else {
          // Message từ người khác → Add vào đầu list
          setMessages(prev => {
            const exists = prev.some(m => m.id === newMessage.id);
            if(exists) return prev;
            return [newMessage, ...prev];
          });
            // Auto mark as read nếu đang ở trong chat screen
          // (Sẽ call từ ChatDetail screen)
        }
      }
       // UPDATE conversations state TRỰC TIẾP (không gọi loadConversations)
        let shouldIncrementUnread = false;

        setConversations(prev => {
          const next = prev.map(conv => {
            if (conv.id === newMessage.conversation_id) {
              const isOwnMessage = newMessage.sender_id === user?.id;
              const alreadyLatest = conv.last_message_id === newMessage.id;

              const nextUnread = isOwnMessage
                ? conv.unreadCount
                : alreadyLatest
                  ? conv.unreadCount
                  : (conv.unreadCount || 0) + 1;

              if (!isOwnMessage && !alreadyLatest && newMessage.conversation_id !== currentConversationId) {
                shouldIncrementUnread = true;
              }

              return {
                ...conv,
                last_message_id: newMessage.id,
                last_message_at: newMessage.created_at,
                last_message_content: newMessage.content,
                unreadCount: nextUnread,
              };
            }
            return conv;
          });

          // If conversation not found trong danh sách, giữ nguyên list
          return next;
        });

        if (shouldIncrementUnread) {
          setTotalUnreadCount(prev => prev + 1);
        }
    }

    if(payload.eventType === 'UPDATE' && payload.new) {
       // Update message (edit, mark as read, delete)
       setMessages(prev => prev.map(msg => msg.id === payload.new.id ? {...msg, ...payload.new} : msg));  
    }

    if(payload.eventType === 'DELETE' && payload.old) {
      // remove message
      setMessages(prev => prev.filter(msg => msg.id !== payload.old.id));
    }
    },[currentConversationId, user?.id]);

  /**
   * Setup messages realtime channel cho current conversation
   */
  useEffect(() => {
    if (!user?.id || !currentConversationId) return;

    console.log('[Chat] Setting up messages channel:', currentConversationId);

    setupChannel({
      name: `messages_${currentConversationId}`,
      table: 'messages',
      event: '*',
      filter: `conversation_id=eq.${currentConversationId}`,
      onChange: handleMessageEvent, // iOS
      onInsert: handleMessageEvent, // Android
      onUpdate: handleMessageEvent,
      onDelete: handleMessageEvent,
    });

    return () => {
      console.log('[Chat] Cleanup messages channel');
      cleanupChannel(`messages_${currentConversationId}`);
    };
  },[user?.id, currentConversationId, handleMessageEvent, setupChannel, cleanupChannel]);

  // ============================================================================
  // REALTIME - TYPING STATUS CHANNEL
  // ============================================================================

  /**
   * Handle typing status events
   */
  const handleTypingEvent = useCallback((payload) => {
    if(payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      const {conversation_id, user_id, is_typing} = payload.new;

      // Ignore own typing
      if (user_id === user?.id) return;

      setTypingUsers(prev => {
        const convTyping = prev[conversation_id] || [];

        if(is_typing) {
          // add/update typing user với timestamp
          return {
            ...prev,
            [conversation_id]: {
              ...convTyping,
              [user_id]: Date.now(),
            },
          };
        } else {
          // remove typing user
          const { [user_id]: removed, ...rest} = convTyping;
          return {
            ...prev,
            [conversation_id]: rest,
          };
        }
      });

      if(is_typing) {
        setTimeout(() => {
          setTypingUsers(prev => {
            const convTyping = prev[conversation_id] || {};
            const { [user_id]: removed, ...rest} = convTyping;
            return {
              ...prev,
              [conversation_id]: rest,
            };
          });
        }, 5000);
      }
    }
  },[user?.id]);

  /**
   * Setup typing status channel
   */
  useEffect(() => {
    if (!user?.id) return;

    console.log('[Chat] Setting up typing status channel');

    setupChannel({
      name: 'typing_status',
      table: 'typing_status',
      event: '*',
      onChange: handleTypingEvent, // iOS
      onInsert: handleTypingEvent, // Android
      onUpdate: handleTypingEvent,
    });

    return () => {
      console.log('[Chat] Cleanup typing status channel');
      cleanupChannel('typing_status');
    };
  }, [user?.id, handleTypingEvent, setupChannel, cleanupChannel]);

  // ============================================================================
  // INITIAL LOAD
  // ============================================================================

  useEffect(() => {
    if (user?.id) {
      loadConversations();
      loadUnreadCount();
    } else {
      // Reset state khi user logout
      setConversations([]);
      setMessages([]);
      setCurrentConversationId(null);
      setTypingUsers({});
      setTotalUnreadCount(0);
    }
  }, [user?.id, loadConversations, loadUnreadCount]);

  // ============================================================================
  // CONTEXT VALUE
  // ============================================================================

  const value = {
    // State
    conversations,
    conversationsLoading,
    messages,
    messagesLoading,
    hasMoreMessages,
    currentConversationId,
    typingUsers,
    totalUnreadCount,

    // Setters
    setCurrentConversationId,

    // Actions
    loadConversations,
    loadMessages,
    loadUnreadCount,
    refreshConversations,
    refreshMessages,
    handleSendMessage,
    handleMarkAsRead,
    handleTypingStatus,
    handleEditMessage,
    handleDeleteMessage,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;

};

// ============================================================================
// HOOK
// ============================================================================

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within ChatProvider');
  }
  return context;
};