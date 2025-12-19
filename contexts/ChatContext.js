import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { getConversations, getMessages, getTotalUnreadCount, markMessagesAsRead, sendMessage, updateTypingStatus } from "../services/chatService";
import { useAuth } from "./AuthContext";
import { useRealtime } from "./RealtimeContext";

const ChatContext = createContext();

// Generate unique instance ID để track multiple mounts
let instanceCounter = 0;

export const ChatProvider = ({ children}) => {
  const instanceIdRef = useRef(++instanceCounter);
  const instanceId = instanceIdRef.current;
  
  const {user} = useAuth();
  const { setupChannel, cleanupChannel } = useRealtime();
  const isMountedRef = useRef(true);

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

  // Log instance creation
  useEffect(() => {
    return () => {
      console.log(` [ChatContext #${instanceId}] Destroyed`);
    };
  }, [instanceId]);

   // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      //  Cleanup all typing timeouts
      Object.values(typingTimeoutsRef.current).forEach(timeout => {
        if (timeout) clearTimeout(timeout);
      });
      typingTimeoutsRef.current = {};
    };
  }, []);

  /**
   * Load conversations list
   */
  const loadConversations = useCallback(async () =>{
    if(!user?.id || !isMountedRef.current) return;

    if(isMountedRef.current) setConversationsLoading(true);
    const res = await getConversations(user.id);
    if(isMountedRef.current) setConversationsLoading(false);

    if(res.success && isMountedRef.current){
      setConversations(res.data);
    } else {
      console.log('loadConversations error:', res.msg);
    }
  },[user?.id]);

  /**
   * Load messages trong conversation
   */
  const loadMessages = useCallback(async (conversationId, loadMore = false) => {
    if(!conversationId || !isMountedRef.current) return;

    if(isMountedRef.current) setMessagesLoading(true);

    const before = loadMore && messages.length > 0 ? messages[messages.length - 1].created_at : null;
    // ✅ Giới hạn 50 messages/lần để tránh OOM
    const res = await getMessages(conversationId, 50, before);
    if(isMountedRef.current) setMessagesLoading(false);

    if(res.success && isMountedRef.current) {
      const newMessages = res.data;
      if(loadMore) {
        // ✅ Giới hạn tổng messages trong memory (max 200)
        setMessages(prev => {
          const combined = [...prev, ...newMessages];
          return combined.slice(0, 200); // Chỉ giữ 200 messages mới nhất
        });
      } else {
        setMessages(newMessages);
      }
      setHasMoreMessages(newMessages.length === 50);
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
   * Send message (with optional attachment)
   */
  const handleSendMessage = useCallback(async (conversationId, content, attachmentType = null, attachmentUrl = null) => {
    if(!user?.id || !conversationId) return { success: false, msg: 'Missing data' };
    
    // Require either content or attachment
    if(!content?.trim() && !attachmentType) return { success: false, msg: 'Message cannot be empty' };

    // Prepare display content for optimistic UI
    let displayContent = content?.trim() || '';
    if (attachmentType && !displayContent) {
      displayContent = attachmentType === 'image' ? 'Hình ảnh' : 'Video';
    }

    const tempMessage ={
      id: `temp-${Date.now()}`,
      conversation_id: conversationId,
      sender_id: user.id,
      content: displayContent,
      attachment_type: attachmentType,
      attachment_url: attachmentUrl,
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
      content: content?.trim() || '',
      attachmentType,
      attachmentUrl,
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

  // Tìm message cần edit để lấy conversation_id
  const targetMessage = messages.find(msg => msg.id === messageId);
  const conversationId = targetMessage?.conversation_id || currentConversationId;
  
  // Kiểm tra xem đây có phải tin nhắn mới nhất không (messages[0] là mới nhất)
  const isLatestMessage = messages.length > 0 && messages[0].id === messageId;

   // Optimistic update messages
  const originalMessages = [...messages];
  setMessages(prev => prev.map(msg => msg.id === messageId ? {
     ...msg, 
    content: newContent.trim(), 
    is_edited: true, 
    edited_at: new Date().toISOString()
  }
  : msg
));

  // Optimistic update conversations nếu đây là tin nhắn cuối cùng
  const originalConversations = [...conversations];
  if (conversationId && isLatestMessage) {
    setConversations(prev => prev.map(conv => {
      if (conv.id === conversationId) {
        return {
          ...conv,
          last_message_content: newContent.trim(),
        };
      }
      return conv;
    }));
  }

  // Call API
  const { editMessage: editMessageAPI } = await import('../services/chatService');
  const res = await editMessageAPI(messageId, newContent, user.id);

  if(!res.success) {
    // Rollback on error
    setMessages(originalMessages);
    setConversations(originalConversations);
    console.log('handleEditMessage error:', res.msg);
    return { success: false, msg: res.msg };
  }
  return { success: true };

},[user?.id, messages, conversations, currentConversationId]);


/**
 * Delete message
 */
const handleDeleteMessage = useCallback(async (messageId) => {
  if (!user?.id || !messageId) return { success: false, msg: 'Missing data' };

  // Tìm message cần delete để lấy conversation_id
  const targetMessage = messages.find(msg => msg.id === messageId);
  const conversationId = targetMessage?.conversation_id || currentConversationId;
  
  // Kiểm tra xem đây có phải tin nhắn mới nhất không (messages[0] là mới nhất)
  const isLatestMessage = messages.length > 0 && messages[0].id === messageId;

  // Optimistic update messages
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

  // Optimistic update conversations nếu đây là tin nhắn cuối cùng
  const originalConversations = [...conversations];
  if (conversationId && isLatestMessage) {
    setConversations(prev => prev.map(conv => {
      if (conv.id === conversationId) {
        return {
          ...conv,
          last_message_content: '[Tin nhắn đã bị xóa]',
        };
      }
      return conv;
    }));
  }

  // Call API
  const { deleteMessage: deleteMessageAPI } = await import('../services/chatService');
  const res = await deleteMessageAPI(messageId, user.id);
  
  if (!res.success) {
    // Rollback on error
    setMessages(originalMessages);
    setConversations(originalConversations);
    console.log('handleDeleteMessage error:', res.msg);
    return { success: false, msg: res.msg };
  }
  
  return { success: true };
}, [user?.id, messages, conversations, currentConversationId]);







  // ============================================================================
  // REALTIME - CONVERSATIONS CHANNEL
  // ============================================================================
  /**
   * Handle realtime events cho conversations
   */
  const handleConversationEvent = useCallback(async (payload) => {
    if (!isMountedRef.current) return;

    const conversation = payload.new || payload.old;
      if (conversation && user?.id) {
      const isRelevant = 
        conversation.user1_id === user.id || 
        conversation.user2_id === user.id;
      
        if (!isRelevant) {
         // console.log('📬 [Chat] Ignoring irrelevant conversation event');
          return;
        }
      }

     // UPDATE STATE TRỰC TIẾP thay vì gọi loadConversations()
    if(payload.eventType === 'INSERT') {
      //  KHÔNG check exists ở đây - chỉ check trong setState với prev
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

      //console.log(`📬 [Chat #${instanceId}] INSERT fetched conversation:`, newConv?.id, newConv?.last_message_content);
      
      if (newConv) {
        const otherUser = newConv.user1_id === user.id ? newConv.user2 : newConv.user1;
        const unreadCount = newConv.user1_id === user.id ? newConv.user1_unread : newConv.user2_unread;

        setConversations(prev => {
          // Double-check trong setState (race condition prevention)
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
      // USE PAYLOAD DATA DIRECTLY - Không fetch lại để tránh race condition
      const updatedData = payload.new;
      const oldData = payload.old;
      // console.log(`📬 [Chat #${instanceId}] UPDATE received:`, updatedData.id, 'last_msg:', updatedData.last_message_content, 'unread:', updatedData.user1_unread, updatedData.user2_unread);
      
      setConversations(prev => {
        const index = prev.findIndex(conv => conv.id === updatedData.id);
        
        // Nếu conversation chưa có trong list, bỏ qua (không fetch mới)
        if (index === -1) {
          console.log(`📬 [Chat #${instanceId}] Conversation not in list, ignoring UPDATE`);
          return prev;
        }

        const existingConv = prev[index];
        const newUnreadCount = updatedData.user1_id === user.id ? updatedData.user1_unread : updatedData.user2_unread;
        const oldUnreadCount = existingConv.unreadCount || 0;

        // ✅ CHỈ UPDATE totalUnread NẾU unread THỰC SỰ THAY ĐỔI so với STATE hiện tại
        // Không dùng oldData từ payload vì có thể có race condition
        if ((newUnreadCount || 0) !== oldUnreadCount) {
          const delta = (newUnreadCount || 0) - oldUnreadCount;
          // console.log(`📬 [Chat #${instanceId}] Unread changed from ${oldUnreadCount} to ${newUnreadCount}, delta: ${delta}`);
          setTotalUnreadCount(prevTotal => Math.max(0, prevTotal + delta));
        } 
        // else {
        //   console.log(`[Chat #${instanceId}] Unread unchanged: ${oldUnreadCount}`);
        // }

        // Merge updated data với existing conversation (giữ otherUser, chỉ update các field thay đổi)
        const updatedConv = {
          ...existingConv, // Giữ otherUser và các field khác
          ...updatedData, // Override với data mới từ payload
          otherUser: existingConv.otherUser, // Force giữ otherUser cũ (đã có full info)
          unreadCount: newUnreadCount,
        };
        
        //console.log(`📬 [Chat #${instanceId}] Updated conversation:`, updatedConv.id, 'last_msg:', updatedConv.last_message_content, 'unread:', updatedConv.unreadCount);

        //  SORT: Move updated conversation to top if last_message_at changed
        const next = [...prev];
        next.splice(index, 1); // Remove from current position
        next.unshift(updatedConv); // Add to top
        
        // Sort by last_message_at (newest first)
        next.sort((a, b) => {
          const timeA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
          const timeB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
          return timeB - timeA;
        });

        return next;
      });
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
  },[user?.id, instanceId]);

  //  Use ref for handlers to avoid recreating channels
  const handleConversationEventRef = useRef(handleConversationEvent);
  useEffect(() => {
    handleConversationEventRef.current = handleConversationEvent;
  }, [handleConversationEvent]);

  /**
   * Setup conversations realtime channel
   */
  useEffect(() => {
    if(!user?.id) return;

   // console.log(`💬 [Chat #${instanceId}] Setting up conversations channel`);

    // Stable handler
    const stableHandler = (payload) => {
      if (handleConversationEventRef.current) {
        handleConversationEventRef.current(payload);
      }
    };

    setupChannel({
      name: 'conversations',
      table: 'conversations',
      event: '*',
      onChange: stableHandler,
      onInsert: stableHandler,
      onUpdate: stableHandler,
      onDelete: stableHandler,
    });

    //  CLEANUP: Xóa instance nhưng giữ config
    return () => {
      console.log(`🧹 [Chat #${instanceId}] Cleaning up conversations channel (config preserved)`);
      cleanupChannel('conversations');
    };
  },[user?.id, setupChannel, cleanupChannel, instanceId]);

  // ============================================================================
  // REALTIME - MESSAGES CHANNEL (Current conversation)
  // ============================================================================

  /**
   * Handle realtime events cho messages
   */
  const handleMessageEvent = useCallback(async (payload) => {
    if (!isMountedRef.current) return;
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
       //  UPDATE conversations state - CHỈ UPDATE last_message, KHÔNG TOUCH unread
        // Unread count được xử lý bởi conversation UPDATE event từ backend
        setConversations(prev => {
          const next = prev.map(conv => {
            if (conv.id === newMessage.conversation_id) {
              // Chỉ update last message info, GIỮ NGUYÊN unreadCount
              return {
                ...conv,
                last_message_id: newMessage.id,
                last_message_at: newMessage.created_at,
                last_message_content: newMessage.content,
                // unreadCount được update bởi conversation UPDATE event
              };
            }
            return conv;
          });

          // SORT: Sort conversations by last_message_at after update
          next.sort((a, b) => {
            const timeA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
            const timeB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
            return timeB - timeA;
          });

          return next;
        });
    }

    if(payload.eventType === 'UPDATE' && payload.new) {
       // Update message (edit, mark as read, delete)
       setMessages(prev => prev.map(msg => msg.id === payload.new.id ? {...msg, ...payload.new} : msg));
       
       //  NẾU MESSAGE UPDATE LÀ LAST MESSAGE → update conversation
       setConversations(prev => {
         return prev.map(conv => {
           if (conv.id === payload.new.conversation_id && conv.last_message_id === payload.new.id) {
             return {
               ...conv,
               last_message_content: payload.new.content,
               // Nếu message được edit, có thể update edited flag
             };
           }
           return conv;
         });
       });
    }

    if(payload.eventType === 'DELETE' && payload.old) {
      // remove message
      setMessages(prev => prev.filter(msg => msg.id !== payload.old.id));
    }
    },[currentConversationId, user?.id]);

  // Use ref for message handler
  const handleMessageEventRef = useRef(handleMessageEvent);
  useEffect(() => {
    handleMessageEventRef.current = handleMessageEvent;
  }, [handleMessageEvent]);

  /**
   * Setup messages realtime channel cho current conversation
   */
  useEffect(() => {
    if (!user?.id || !currentConversationId) return;

    console.log('[Chat] Setting up messages channel:', currentConversationId);

    // Stable handler
    const stableHandler = (payload) => {
      if (handleMessageEventRef.current) {
        handleMessageEventRef.current(payload);
      }
    };

    setupChannel({
      name: `messages_${currentConversationId}`,
      table: 'messages',
      event: '*',
      filter: `conversation_id=eq.${currentConversationId}`,
      onChange: stableHandler,
      onInsert: stableHandler,
      onUpdate: stableHandler,
      onDelete: stableHandler,
    });

    return () => {
      console.log('[Chat] Cleanup messages channel');
      cleanupChannel(`messages_${currentConversationId}`);
    };
  },[user?.id, currentConversationId, setupChannel, cleanupChannel]);

  // ============================================================================
  // REALTIME - TYPING STATUS CHANNEL
  // ============================================================================

  /**
   * Handle typing status events
   */
  // Store typing timeouts để cleanup
  const typingTimeoutsRef = useRef({});

  const handleTypingEvent = useCallback((payload) => {
    if (!isMountedRef.current) return;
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
        // ✅ Clear old timeout
        const timeoutKey = `${conversation_id}_${user_id}`;
        if (typingTimeoutsRef.current[timeoutKey]) {
          clearTimeout(typingTimeoutsRef.current[timeoutKey]);
        }

        // ✅ Set new timeout và store reference
        typingTimeoutsRef.current[timeoutKey] = setTimeout(() => {
          if (!isMountedRef.current) return;
          setTypingUsers(prev => {
            const convTyping = prev[conversation_id] || {};
            const { [user_id]: removed, ...rest} = convTyping;
            return {
              ...prev,
              [conversation_id]: rest,
            };
          });
          delete typingTimeoutsRef.current[timeoutKey];
        }, 5000);
      }
    }
  },[user?.id]);

  // ✅ Use ref for typing handler
  const handleTypingEventRef = useRef(handleTypingEvent);
  useEffect(() => {
    handleTypingEventRef.current = handleTypingEvent;
  }, [handleTypingEvent]);

  /**
   * Setup typing status channel
   */
  useEffect(() => {
    if (!user?.id) return;

    // Stable handler
    const stableHandler = (payload) => {
      if (handleTypingEventRef.current) {
        handleTypingEventRef.current(payload);
      }
    };

    setupChannel({
      name: 'typing_status',
      table: 'typing_status',
      event: '*',
      onChange: stableHandler,
      onInsert: stableHandler,
      onUpdate: stableHandler,
    });

    //  CLEANUP: Xóa instance nhưng giữ config
    return () => {
      console.log('🧹 [Chat] Cleaning up typing status channel (config preserved)');
      cleanupChannel('typing_status');
    };
  }, [user?.id, setupChannel, cleanupChannel]);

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