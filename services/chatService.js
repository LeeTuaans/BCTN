import { supabase } from '../lib/supabase';

export const getOrCreateConversation = async (currentUserId, otherUserId) => {
  try {
    if(!currentUserId || !otherUserId) {
      return {success: false, msg: 'missing user Ids'};
    }
  
    if(currentUserId === otherUserId){
      return {success: false, msg: 'cannot create conversation with yourself'};
    }
  
    const {data, error} = await supabase.rpc("get_or_create_conversation", {
      p_user1_id: currentUserId,
      p_user2_id: otherUserId,
    });
  
    if(error) {
      console.log('getOrCreateConversation error: ', error);
      return {success: false, msg: error.message};
    }

    // Get full conversation details với user info
    const conversationId = data;
    const {data: conversation, error: fetchError} = await supabase
      .from('conversations')
      .select(`*,
        user1: user1_id(id, image, name),
        user2: user2_id(id, image, name)  
      `)
      .eq('id', conversationId)
      .single();

    if(fetchError) {
      console.log('getOrCreateConversation fetchError: ', fetchError);
      return {success: false, msg: fetchError.message};
    }

    return {success: true, data: conversation};
  } catch (error) {
    console.log('getOrCreateConversation error: ', error);
    return {success: false, msg: error.message};
  }
};

// Get all conversations của curentUser

export const getConversations = async (userId, limit = 50) => {
  try {
    if (!userId){
      return {success: false, msg: 'missing user Ids'};
    }

    const {data, error} = await supabase
      .from('conversations')
      .select(`*,
        user1: user1_id(id, image, name),
        user2: user2_id(id, image, name)  
      `)
      .or(`user1_id.eq.${userId}, user2_id.eq.${userId}`)
      .order("last_message_at", {ascending: false, nullsFirst: true})
      .limit(limit);
    
    if(error) {
      console.log('getConversations error: ', error);
      return {success: false, msg: error.message};
    }

    const conversations = (data || []).map((conv) => {
      const otherUser = conv.user1_id === userId ? conv.user2 : conv.user1;
      const unreadCount = conv.user1_id === userId ? conv.user1_unread : conv.user2_unread;
      return {
        ...conv,
        otherUser,
        unreadCount,
      };
    });
    return {success: true, data: conversations};

  } catch (error) {
    console.log('getConversations error: ', error);
    return {success: false, msg: error.message};
  }
};

export const getMessages = async(conversationId, limit=20, before=null) => {
  try {
    if(!conversationId){
      return {success: false, msg: 'missing conversationId'};
    }
    let query = supabase
      .from('messages')
      .select(`*,
        sender: sender_id(id, image,name)  
      `)
      .eq('conversation_id', conversationId)
      .eq('is_deleted', false)
      .order('created_at', {ascending: false})
      .limit(limit);
    
    if(before){
      query = query.lt('created_at', before);
    }

    const {data, error} = await query;

    if(error) {
      console.log('getMessages error: ', error);
      return {success: false, msg: error.message};
    }

    return {success: true, data: data || []};

  } catch (error) {
    console.log('getMessages error: ', error);
    return {success: false, msg: error.message};
  }
};

export const sendMessage = async({conversationId, sender_id, content, attachmentType = null, attachmentUrl = null}) => {
  try {
    if(!conversationId || !sender_id){
      return {success: false, msg: 'Missing required fields'};
    }

    // If no attachment, content is required
    if(!attachmentType && !content){
      return {success: false, msg: 'Message cannot be empty'};
    }

    if(content && content.trim() === '' && !attachmentType){
      return {success: false, msg: 'Message cannot be empty'};
    }

    if(content && content.length > 5000) {
      return {success: false, msg: "Message too long (max 5000 characters)"};
    }

    // Prepare message content
    let messageContent = content?.trim() || '';
    
    // If only attachment, set default content
    if (attachmentType && !messageContent) {
      messageContent = attachmentType === 'image' ? 'Hình ảnh' : 'Video';
    }

    const insertData = {
      conversation_id: conversationId,
      sender_id: sender_id,
      content: messageContent,
    };

    // Add attachment fields if present
    if (attachmentType && attachmentUrl) {
      insertData.attachment_type = attachmentType;
      insertData.attachment_url = attachmentUrl;
    }

    // 1️⃣ Insert message
    const {data, error} = await supabase
      .from('messages')
      .insert(insertData)
      .select(`
        *,
        sender: sender_id(id, image, name)  
      `)
      .single();

    if(error) {
      console.log('sentMessage error: ', error);
      return {success: false, msg: error.message};
    }

    // ✅ KHÔNG CẦN UPDATE conversations thủ công nữa
    // Database trigger sẽ tự động update:
    // - last_message_id, last_message_at, last_message_content
    // - user1_unread hoặc user2_unread (+1)
    // Trigger: update_conversation_on_new_message()

    return {success: true, data};

  } catch (error) {
    console.log('sentMessage catch error: ', error);
    return {success: false, msg: error.message};
  }
};

export const markMessagesAsRead = async(conversationId, userId, messageId =null) => {
  try {
    if(!conversationId || !userId){
      return {success: false, msg: 'Missing required fields'};
    }

    // 1️⃣ Update messages table
    let query = supabase
      .from('messages')
      .update({
        is_read: true,
        read_at: new Date().toISOString()
      })
      .eq('conversation_id', conversationId)
      .neq('sender_id', userId) // chỉ mark message từ người khác
      .eq('is_read', false);

    // nếu có id message, chỉ mark message đó 
    if(messageId){
      query = query.eq('id', messageId);
    }

    const {error} = await query;

    if(error){
      console.log('markMessagesAsRead error: ', error);
      return {success: false, msg: error.message};
    }

    // 2️⃣ ✅ RESET unread count trong conversations table
    // Fetch conversation để biết user này là user1 hay user2
    const { data: conv, error: convError } = await supabase
      .from('conversations')
      .select('user1_id, user2_id')
      .eq('id', conversationId)
      .single();

    if (convError || !conv) {
      console.log('markMessagesAsRead: Cannot fetch conversation', convError);
      // Không return error vì messages đã được mark
    } else {
      // Xác định field cần reset
      const unreadField = conv.user1_id === userId ? 'user1_unread' : 'user2_unread';
      
      // Reset về 0
      const { error: updateError } = await supabase
        .from('conversations')
        .update({ [unreadField]: 0 })
        .eq('id', conversationId);

      if (updateError) {
        console.log('markMessagesAsRead: Cannot update conversation unread count', updateError);
      }
    }

    return {success: true};
  } catch (error) {
    console.log('markMessagesAsRead catch error: ', error);
    return {success: false, msg: error.message};
  }
};

export const updateTypingStatus = async(conversationId, userId, isTyping) => {
  try {
    if(!conversationId || !userId){
      return {success: false, msg: 'Missing required fields'};
    }

    const {error} = await supabase
      .from('typing_status')
      .upsert(
        {
          conversation_id: conversationId,
          user_id: userId,
          is_typing: isTyping,
          updated_at: new Date().toISOString(),
        },{
          onConflict: "conversation_id, user_id",
        }
      );

    if(error){
      console.log('updateTypingStatus error: ', error);
      return {success: false, msg: error.message};
    }
    return {success: true};
  } catch (error) {
    console.log('updateTypingStatus catch error: ', error);
    return {success: false, msg: error.message};
  }
};

// lấy typing status cho conversation
export const getTypingStatus = async(conversationId, excludeUserId) => {
  try {
    if(!conversationId){
      return {success: false, msg: 'Missing conversation ID'};
    }

    let query = supabase
      .from('typing_status')
      .select(`*,
        user: user_id(id, image,name)  
      `)
      .eq('conversation_id', conversationId)
      .eq('is_typing', true);

    if(excludeUserId){
      query = query.neq('user_id', excludeUserId);
    }
    const {data, error} = await query;

    if(error){
      console.log('getTypingStatus error: ', error);
      return {success: false, msg: error.message};
    }
    return {success: true, data: data || []};
  } catch (error) {
    console.log('getTypingStatus catch error: ', error);
    return {success: false, msg: error.message};
  }
};

export const deleteMessage = async(messageId, userId) => {
  try {
    if (!messageId || !userId) {
      return { success: false, msg: 'Missing required fields' };
    }

    // First, get the message to check for attachments
    const { data: message, error: fetchError } = await supabase
      .from('messages')
      .select('attachment_url, attachment_type')
      .eq('id', messageId)
      .eq('sender_id', userId)
      .single();

    if (fetchError) {
      console.log('deleteMessage fetch error:', fetchError);
      return { success: false, msg: fetchError.message };
    }

    // If message has attachment, delete the file from storage
    if (message?.attachment_url) {
      const { deleteFile } = await import('./imageService');
      
      console.log('deleteMessage - attachment_url:', message.attachment_url);
      
      const deleteResult = await deleteFile(message.attachment_url);
      if (!deleteResult.success) {
        console.log('Failed to delete attachment file:', deleteResult.msg);
        // Continue with message deletion even if file deletion fails
      } else {
        console.log('File deleted successfully');
      }
    }

    // Update message as deleted
    const { error } = await supabase
      .from('messages')
      .update({
        is_deleted: true,
        deleted_at: new Date().toISOString(),
        content: '[Tin nhắn đã bị xóa]',
        attachment_url: null,
        attachment_type: null,
      })
      .eq('id', messageId)
      .eq('sender_id', userId); // Only sender can delete

    if (error) {
      console.log('deleteMessage error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true };
  } catch (error) {
    console.log('deleteMessage catch error:', error);
    return { success: false, msg: error.message };
  }
};

export const searchConversations = async(userId, searchQuery, limit =20) => {
  try {
    if(!userId || !searchQuery){
      return {success: false, msg: 'Missing required fields'};
    }

    const {data: conversations, error} = await supabase
      .from('conversations')
      .select(`
        *,
        user1: user1_id(id,name,image),
        user2: user2_id(id,name,image)  
      `)
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
      .limit(limit);

      if(error){
        console.log('searchConversations error: ', error);
        return {success: false, msg: error.message};
      }
      
      const searchLower = searchQuery.toLowerCase();
      const filtered = (conversations || []).map(
        (conv) => {
          const otherUser = conv.user1_id === userId ? conv.user2 : conv.user1;
          const unreadCount = conv.user1_id === userId ? conv.user1_unread : conv.user2_unread;

          return {
            ...conv,
            otherUser,
            unreadCount,
          };
        }).filter((conv) => conv.otherUser.name.toLowerCase().includes(searchLower));
      
      return {success: true, data: filtered};
  } catch (error) {
    console.log('searchConversations catch error: ', error);
    return {success: false, msg: error.message};
  }
};

export const getTotalUnreadCount = async (userId) => {
  try {
    if(!userId){
      return {success: false, msg: 'Missing user ID'};
    }

    const {data, error} = await supabase
      .from('conversations')
      .select('user1_id, user1_unread, user2_id, user2_unread')
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`);

      if(error){
        console.log('getTotalUnreadCount error: ', error);
        return {success: false, msg: error.message};
      }

      const totalUnread = (data || []).reduce((sum, conv) => {
        if(conv.user1_id === userId){
          return sum + (conv.user1_unread || 0);
        } else {
          return sum + (conv.user2_unread || 0);
        }
      }, 0); // set 0 ở đây do, nếu không không được cung cấp giá trị thì nó sẽ lấy giá trị phần tử đầu tiên của mảng để sử dụng

    return { success: true, data: totalUnread };
  } catch (error) {
    console.log('getTotalUnreadCount catch error: ', error);
    return {success: false, msg: error.message};
  }
};

/**
 * Update user online/offline status
 * Sử dụng UPSERT để đảm bảo tạo record nếu chưa có
 */
export const updatePresence = async(userId, isOnline) => {
  try {
    if(!userId) {
      return { success: false, msg: 'Missing user ID' };
    }

    console.log(`[chatService] updatePresence: userId=${userId}, isOnline=${isOnline}`);

    // Sử dụng RPC function với logic UPSERT
    const {error} = await supabase.rpc('update_user_presence', {
      p_user_id: userId,
      p_is_online: isOnline,
    });

    if(error) {
      console.log('updatePresence RPC error:', error);
      
      // Fallback: Thử UPSERT trực tiếp nếu RPC fail
      const now = new Date().toISOString();
      const { error: upsertError } = await supabase
        .from('user_presence')
        .upsert({
          user_id: userId,
          is_online: isOnline,
          last_seen: isOnline ? null : now, // Chỉ update last_seen khi offline
          updated_at: now,
        }, {
          onConflict: 'user_id'
        });
      
      if (upsertError) {
        console.log('updatePresence upsert fallback error:', upsertError);
        return { success: false, msg: upsertError.message };
      }
    }
    
    return { success: true };
  } catch (error) {
    console.log('updatePresence catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get single user presence status
 * Trả về is_online: false nếu không tìm thấy record (user chưa bao giờ online)
 */
export const getUserPresence = async (userId) => {
  try {
    if(!userId) {
      return { success: false, msg: 'Missing user ID' };
    }

    const {data, error} = await supabase
      .from('user_presence')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if(error) {
      console.log('getUserPresence error:', error);
      return { success: false, msg: error.message };
    }

    // Return offline default if no record found
    if(!data) {
      return {
        success: true,
        data: {
          user_id: userId,
          is_online: false,
          last_seen: null, // null = chưa bao giờ online
        },
      };
    }

    return { success: true, data };
  } catch (error) {
    console.log('getUserPresence catch error:', error);
    return { success: false, msg: error.message };
  }
};

/**
 * Get multiple users presence (for conversation list)
 */
export const getBatchPresence = async (userIds) => {
  try {
    if(!userIds || userIds.length === 0) {
      return {success: true, data: {} };
    }

    const {data, error} = await supabase
      .from('user_presence')
      .select('*')
      .in('user_id', userIds);

    if(error) {
      console.log('getBatchPresence error:', error);
      return { success: false, msg: error.message };
    }

    const presenceMap = {};
    (data || []).forEach((p) => {
      presenceMap[p.user_id] = p;
    });

    return { success: true, data: presenceMap };
  } catch (error) {
    console.log('getBatchPresence catch error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// MESSAGE EDIT FUNCTION
// ============================================================================

/**
 * Edit message content
 */
export const editMessage = async(messageId, newContent, userId) => {
  try {
    if(!messageId || !newContent || !userId){
      return { success: false, msg: 'Missing required fields' };
    }

    if(newContent.trim() === '') {
      return { success: false, msg: 'Message cannot be empty' };
    }
    if (newContent.length > 5000) {
      return { success: false, msg: 'Message too long (max 5000 characters)' };
    }

    // First, get the message to check ownership and get original content
    const {data: message, error: fetchError} = await supabase
      .from('messages')
      .select('sender_id, content, is_edited, conversation_id')
      .eq('id', messageId)
      .single();

    if(fetchError) {
      console.log('editMessage fetchError:', fetchError);
      return { success: false, msg: fetchError.message };
    }

    // Check if user owns the message
    if(message.sender_id !== userId) {
      return { success: false, msg: 'You can only edit your own messages' };
    }

     // Update message
     const {data, error} = await supabase
      .from('messages')
      .update({
        content: newContent.trim(),
        is_edited: true,
        edited_at: new Date().toISOString(),
        // Save original content only on first edit
        original_content: message.is_edited ? undefined : message.content,
        updated_at: new Date().toISOString(),
      })
      .eq('id', messageId)
      .eq('sender_id', userId)
      .select(`
        *,
        sender: sender_id(id, image, name)
      `)
      .single();

    if (error) {
      console.log('editMessage error:', error);
      return { success: false, msg: error.message };
    }

    // ✅ Update conversation's last_message_content if this is the last message
    const { data: conv, error: convError } = await supabase
      .from('conversations')
      .select('last_message_id')
      .eq('id', message.conversation_id)
      .single();

    if (!convError && conv?.last_message_id === messageId) {
      await supabase
        .from('conversations')
        .update({ last_message_content: newContent.trim() })
        .eq('id', message.conversation_id);
    }

    return { success: true, data };
  } catch (error) {
    console.log('editMessage catch error:', error);
    return { success: false, msg: error.message };
  }
};

export default {
  getOrCreateConversation,
  getConversations,
  getMessages,
  sendMessage,
  markMessagesAsRead,
  updateTypingStatus,
  getTypingStatus,
  deleteMessage,
  searchConversations,
  getTotalUnreadCount,
  updatePresence,
  getUserPresence,
  getBatchPresence,
  editMessage,
};