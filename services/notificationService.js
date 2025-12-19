import { supabase } from "../lib/supabase";

export const createNotification = async (notification) => {
  try{
    const {data, error} = await supabase
    .from('notifications')
    .insert(notification)
    .select()
    .single();

    if(error){
      console.log('createNotification err: ', error);
      return {success: false, msg: error.message};
    }
    return { success: true, data }; 
  }catch(error){
    console.log('createNotification catch err: ', error);
    return { success: false, msg: error.message };
  }
};

export const fetchNotifications = async (userId, limit = 20) => {
  try {
    const {data, error} = await supabase
      .from('notifications')
      .select(`
        *,
        sender: senderId(id, name, image)
        `)
        .eq('receiverId', userId)
        .order('created_at', {ascending: false})
        .limit(limit);

        if(error){
          console.log('fetchNotifications error:', error);
          return { success: false, msg: error.message };
        }
    return { success: true, data: data || [] };
  } catch (error) {
    console.log('fetchNotifications error:', error);
    return { success: false, msg: error.message };
  }
};

export const markAsRead = async (notificationId) => {
  try {
    const {error} = await supabase
      .from('notifications')
      .update({isRead: true})
      .eq('id', notificationId);

    if(error) {
      console.log('markAsRead error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true };
  } catch (error) {
    console.log('markAsRead error:', error);
    return { success: false, msg: error.message };
  }
};

export const markAllAsRead = async (userId) => {
  try {
    const {error} = await supabase
      .from('notifications')
      .update({isRead: true})
      .eq('receiverId', userId)
      .eq('isRead', false);

    if (error) {
      console.log('markAllAsRead error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true };
  } catch (error) {
    console.log('markAllAsRead error:', error);
    return { success: false, msg: error.message };
  }
};

export const getUnreadCount = async (userId) => {
  try {
    const {count, error} = await supabase
      .from('notifications')
      .select('*', {count: 'exact', head: true})
      .eq('receiverId', userId)
      .eq('isRead', false);

    if (error) {
      console.log('getUnreadCount error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true, data: count || 0 };
  } catch (error) {
    console.log('getUnreadCount error:', error);
    return { success: false, msg: error.message };
  }
};

export const deleteNotification = async (notificationId) => {
  try {
    const {error} = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId);

    if(error) {
      console.log('deleteNotification error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true };
  } catch (error) {
    console.log('deleteNotification error:', error);
    return { success: false, msg: error.message };
  }
};

export const deleteAllNotifications = async (userId) => {
  try {
    const {error} = await supabase
      .from('notifications')
      .delete()
      .eq('receiverId', userId);

    if(error) {
      console.log('deleteAllNotifications error:', error);
      return { success: false, msg: error.message };
    }

    return { success: true };
  } catch (error) {
    console.log('deleteAllNotifications error:', error);
    return { success: false, msg: error.message };
  }
};

export const createMentionNotifications = async (senderId, mentionedUserIds, commentId, postId) => {
  try {
    if(!mentionedUserIds || mentionedUserIds.length === 0) {
      return { success: true};
    }

    const notifications = mentionedUserIds
      .filter(userId => userId !== senderId)
      .map(userId => ({
        senderId: senderId,
        receiverId: userId,
        title: "mentioned you in a comment",
        data: JSON.stringify({postId, commentId}),
      }));

      if(notifications.length === 0) {
        return {success: true};
      }

      const {error} = await supabase
        .from('notifications')
        .insert(notifications);

      if(error) {
        console.log('creatMentionNotifications error:', error);
        return { success: false, msg: error.message };
      }

      return { success: true };
  } catch (error) {
    console.log('creatMentionNotifications error:', error);
    return { success: false, msg: error.message };
  }
};

export const createShareNotification = async (sharerId, originalPostUserId, sharedPostId, newPostId) => {
  try {
    // Không tạo notification nếu share post của chính mình
    if (sharerId === originalPostUserId) {
      console.log('User shared own post, skipping notification');
      return { success: true };
    }

    const notification = {
      senderId: sharerId,
      receiverId: originalPostUserId,
      title: "đã chia sẻ bài viết của bạn",
      data: JSON.stringify({ 
        postId: newPostId,      // Post share (để navigate đến)
        sharedPostId: sharedPostId  // Post gốc
      }),
    };

    const { error } = await supabase
      .from('notifications')
      .insert(notification);

    if (error) {
      console.log('createShareNotification error:', error);
      return { success: false, msg: error.message };
    }

    console.log('Share notification created');
    return { success: true };
  } catch (error) {
    console.log('createShareNotification error:', error);
    return { success: false, msg: error.message };
  }
};