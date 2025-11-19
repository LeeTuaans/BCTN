import { supabase } from '../lib/supabase';
import { createNotification } from './notificationService';

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// sắp xếp 2 userId để luôn có userId1 < userId2
// Đảm bảo không tạo duplicate friendships
const getOrderedUserPair = (userA, userB) => {
  if(userA < userB){
    return {userId1: userA, userId2: userB};
  }
  return {userId1: userB, userId2: userA};
}

// ============================================================================
// GỬI LỜI MỜI KẾT BẠN
// ============================================================================
export const sendFriendRequest = async (senderId, receiverId) => {
  try {
    if(!senderId || !receiverId){
      return {success: false, msg: 'Missing user IDs'};
    }
    if(senderId === receiverId){
      return {success: false, msg: 'Không thể kết bạn với chính mình'};
    }

    // sắp xếp userId
    const {userId1, userId2 } = getOrderedUserPair(senderId, receiverId);

    // ktra xem đã có friendship chưa
    const {data: existing, error: checkError} = await supabase
      .from('friendships')
      .select('*')
      .eq('userId1', userId1)
      .eq('userId2', userId2)
      .single();

    if(existing){
      if(existing.status === 'pending'){
        return {success: false, msg: 'Lời mời kết bạn đang chờ xử lỹ'};
      }
      if(existing.status === 'accepted'){
        return {success: false, msg: 'Đã là bạn bè rồi'};
      }
      if(existing.status === 'rejected'){
        // ktra cooldown 24h
        const rejectedTime = new Date(existing.rejectedAt);
        const now = new Date();
        const hoursPassed = (now - rejectedTime) / (1000 * 60 * 60);

        if(hoursPassed < 24){
          const hoursLeft = Math.ceil(24 - hoursPassed);
          return {
            success: false,
            msg: `Vui lòng đợi ${hoursLeft} giờ nữa để gửi lại lời mời`
          };
        }
      }
    }

    // Tạo hoặc update friendship
    const friendshipData = {
      userId1,
      userId2,
      requesterId: senderId,
      status: 'pending',
      rejectedAt: null,
    };

    let result;
    if(existing){
      // update existing rejected friendship
      const {data, error} = await supabase
        .from('friendships')
        .update(friendshipData)
        .eq('id', existing.id)
        .select()
        .single();

        result = {data, error};
    } else {
      // insert new friendship
      const {data, error} = await supabase
        .from('friendships')
        .insert([friendshipData])
        .select()
        .single();

        result = {data, error};
    }

    if(result.error){
      console.log('sendFriendRequest error:', result.error);
      return { success: false, msg: result.error.message };
    }
    await createNotification({
      senderId: userId1,
      receiverId: userId2,
      title: "sent you a friend request",
      data: JSON.stringify({ userId: userId1 }),
    });

    return { success: true, data: result.data, msg: 'Đã gửi lời mời kết bạn' };
  } catch (error) {
    console.log('sendFriendRequest error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// CHẤP NHẬN LỜI MỜI KẾT BẠN
// ============================================================================
export const acceptFriendRequest = async (friendshipId, userId) => {
  try {
    if(!friendshipId || !userId){
      return { success: false, msg: 'Missing parameters' };
    }

    // cap nhat status
    const {data, error} = await supabase
      .from('friendships')
      .update({
        status: 'accepted',
        updated_at: new Date().toISOString()
      })
      .eq('id', friendshipId)
      .select()
      .single();

    if(error){
      console.log('acceptFriendRequest error:', error);
      return {success: false, msg: error.message};
    }
    return {success: true, data, msg: 'Đã chấp nhận lời mời kết bạn'};

  } catch (error) {
    console.log('acceptFriendRequest error:', error);
    return { success: false, msg: error.message };
  }
}

// ============================================================================
// TỪ CHỐI LỜI MỜI KẾT BẠN
// ============================================================================
export const rejectFriendRequest = async (friendshipId, userId) => {
  try {
    if(!friendshipId || !userId){
      return { success: false, msg: 'Missing parameters' };
    }

    // const {data, error} = await supabase
    //   .from('friendships')
    //   .update({
    //     status: 'rejected',
    //     rejectedAt: new Date().toISOString(),
    //     updated_at: new Date().toISOString()
    //   })
    //   .eq('id', friendshipId)
    //   .select()
    //   .single();
    console.log('🗑️ Deleting friendship:', friendshipId);
    const { error } = await supabase
      .from('friendships')
      .delete()  // ← PHẢI LÀ DELETE
      .eq('id', friendshipId);

    if(error){
      console.log('rejectFriendRequest error:', error);
      return {success: false, msg: error.message};
    }
    console.log('✅ Friendship deleted successfully');
    return {success: true, msg: 'Đã từ chối lời mời kết bạn'};
    
  } catch (error) {
    console.log('rejectFriendRequest error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// 4. HỦY KẾT BẠN (UNFRIEND)
// ============================================================================
export const unfriend = async (userId1, userId2) => {
  try {
    if(!userId1 || !userId2){
      return { success: false, msg: 'Missing user IDs' };
    }

    const {userId1: sortedId1, userId2: sortedId2} = getOrderedUserPair(userId1, userId2);

    const {error} = await supabase
      .from('friendships')
      .delete()
      .eq('userId1', sortedId1)
      .eq('userId2', sortedId2)

      if(error){
        console.log('unfriend error: ', error);
        return {success: false, msg: error.message};
      }

      return {success: true, msg: 'Đã hủy kết bạn'}

  } catch (error) {
    console.log('unfriend error:', error);
    return { success: false, msg: error.message };
  }
};

// ============================================================================
// LẤY DANH SÁCH BẠN BÈ
// ============================================================================
export const getFriendsList = async (userId, limit = 50) =>{
  try {
    if(!userId){
      return {success: false, msg: 'Missing user ID'};
    }

    // Query friendships và join với users để lấy thông tin bạn bè
    // Vì userId có thể ở userId1 hoặc userId2 nên cần query cả 2 trường hợp
    const {data, error} = await supabase
      .from('friendships')
      .select(`
        id,
        userId1,
        userId2,
        created_at,
        user1: users!friendships_userid1_fkey(id,name,image,bio,department),
        user2: users!friendships_userid2_fkey(id,name,image,bio,department)
        `)
      .or(`userId1.eq.${userId}, userId2.eq.${userId}`)
      .eq('status', 'accepted')
      .order('created_at', {ascending: false})
      .limit(limit);

      if(error){
        console.log('getFriendsList error:', error);
        return {success: false, msg: error.message};
      }

      // Transform data: lấy thông tin friend (không phải current user)
      const friends = data.map(friendship => {
        const friend = friendship.userId1 === userId ? friendship.user2 : friendship.user1;
        return {
          friendshipId: friendship.id,
          ...friend,
          friendSince: friendship.created_at
        };
      });
      return {success: true, data: friends};
  } catch(error){
    console.log('getFriendsList error:', error);
    return {success: false, msg: error.message};
  }
}

// ============================================================================
// LẤY LỜI MỜI KẾT BẠN NHẬN ĐƯỢC (PENDING REQUESTS RECEIVED)
// ============================================================================
export const getPendingRequests = async (userId) => {
  try {
    if(!userId){
      return {success: false, msg: 'Missing user ID'};
    }

    const {data, error} = await supabase
      .from('friendships')
      .select(`
        id,
        userId1,
        userId2,
        requesterId,
        created_at,
        requester: users!friendships_requesterid_fkey(id, name, image, bio, department)
        `)
      .or(`userId1.eq.${userId}, userId2.eq.${userId}`)
      .eq('status', 'pending')
      .neq('requesterId', userId) // chỉ lấy request mà user nhận, ko phải gửi
      .order('created_at', {ascending: false});

      if(error){
        console.log('getPendingRequests error:', error);
        return {success: false, msg: error.message};
      }

      const requests = data.map(req => ({
        friendshipId: req.id,
        ...req.requester,
        requestedAt: req.created_at
      }));

      return {success: true, data: requests};

  } catch (error) {
    console.log('getPendingRequests error:', error);
    return {success: false, msg: error.message};
  }
};

// ============================================================================
// LẤY LỜI MỜI KẾT BẠN ĐÃ GỬI (SENT REQUESTS)
// ============================================================================
export const getSentRequests = async (userId) => {
  try {
    if(!userId){
      return {success: false, msg: 'Missing user ID'};
    }

    const {data, error} = await supabase
      .from('friendships')
      .select(`
        id,
        userId1,
        userId2,
        created_at,
        user1: users!friendships_userid1_fkey(id,name,image,bio,department),
        user2: users!friendships_userid2_fkey(id,name,image,bio,department)
        `)
      .eq('requesterId', userId)
      .eq('status', 'pending')
      .order('created_at', {ascending: false});

      if(error){
        console.log('getSentRequests error:', error);
        return {success: false, msg: error.message};
      }

      // Transform: lấy thông tin người nhận
      const sentRequests = data.map(req => {
        const receiver = req.userId1 === userId ? req.user2 : req.user1;
        return {
          friendshipId: req.id,
          ...receiver,
          sentAt: req.created_at
        };
      });
      return {success: true, data: sentRequests};

  } catch (error) {
    console.log('getSentRequests error:', error);
    return {success: false, msg: error.message};
  }
};

// ============================================================================
// KIỂM TRA TRẠNG THÁI QUAN HỆ BẠN BÈ
// ============================================================================
export const checkFriendshipStatus = async (userId1, userId2) => {
  try {
    if(!userId1 || !userId2){
      return {success: false, msg: 'Missing user IDs'};
    }
    if(userId1 === userId2){
      return {success: true, data: {status: 'self'}}
    }

    const {userId1: sortedId1, userId2: sortedId2} = getOrderedUserPair(userId1, userId2);

    const {data, error} = await supabase
      .from('friendships')
      .select('id,status, requesterId')
      .eq('userId1', sortedId1)
      .eq('userId2', sortedId2)
      .single();

      // PGRST116 = no rows
      if(error && error.code !== 'PGRST116'){
        console.log('checkFriendshipStatus error:', error);
        return {success: false, msg: error.message};
      }
      if(!data){
        // ko co friendship
        return {
          success: true,
          data: {
            status: null,
            friendshipId: null,
            isRequester: false
          }
        };
      }

      return {
        success: true,
        data: {
          status: data.status,
          friendshipId: data.id,
          isRequester: data.requesterId === userId1
        }
      };

  } catch (error) {
    console.log('checkFriendshipStatus error:', error);
    return {success: false, msg: error.message};
  }
};

// ============================================================================
// ĐẾM SỐ BẠN CHUNG (MUTUAL FRIENDS)
// ============================================================================
export const getMutualFriendsCount = async (userId1, userId2) => {
  try {
    if(!userId1 || !userId2){
      return {success: false, msg: 'Missing user IDs'};
    }

    // query bạn bè của user1
    const {data: friends1, error: error1} = await supabase
      .from('friendships')
      .select('userId1, userId2')
      .or(`userId1.eq.${userId1}, userId2.eq.${userId1}`)
      .eq('status', 'accepted');

      if(error1){
        return {success: false, msg: error1.message};
      }

      const {data: friends2, error: error2} = await supabase
        .from('friendships')
        .select('userId1, userId2')
        .or(`userId1.eq.${userId2}, userId2.eq.${userId2}`)
        .eq('status', 'accepted');

      if(error2){
        return {success: false, msg: error2.message};
      }

      const friends1Ids = new Set(
        friends1.map(f => f.userId1 === userId1 ? f.userId2 : f.userId1)
      );
      const friends2Ids = friends2.map(
        f => f.userId1 === userId2 ? f.userId2 : f.userId1
      );

      // Tìm bạn chung
      const mutualFriendIds = friends2Ids.filter(id => friends1Ids.has(id));

      return {
        success: true,
        data: {
          count: mutualFriendIds.length,
          mutualFriendIds
        }
      };  
  } catch (error) {
    console.log('getMutualFriendsCount error:', error);
    return {success: false, msg: error.message};
  }
};

// ============================================================================
// HUỶ LỜI MỜI KẾT BẠN ĐÃ GỬI (CANCEL SENT REQUEST)
// ============================================================================
export const cancelFriendRequest = async (friendshipId, userId) => {
  try {
    if(!friendshipId || !userId){
      return {success: false, msg: 'Missing parameters'};
    }

    const {error} = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendshipId)
      .eq('requesterId', userId)
      .eq('status', 'pending');

    if(error){
      console.log('cancelFriendRequest error:', error);
      return {success: false, msg: error.message};
    }
    return {success: true, msg: 'Đã hủy lời mời kết bạn'};

  } catch (error) {
    console.log('cancelFriendRequest error:', error);
    return {success: false, msg: error.message};
  }
};

export const getFriendIds = async (userId) => {
  try {
    if(!userId){
      return {success: false, msg: 'Missing userId'};
    }

    const {data, error} = await supabase
      .from('friendships')
      .select('userId1, userId2')
      .eq('status', 'accepted')
      .or(`userId1.eq.${userId},userId2.eq.${userId}`);

    if(error){
      console.log('getFriendIds error: ', error);
      return {success: false, msg: error.message, data: []};
    }

    // const friendIds = data.map(f => 
    //   f.userId1 === userId ? f.userId2 : f.userId1);
    const friendIds = (data || [])
      .filter(f => f.userId1 === userId || f.userId2 === userId)
      .map(f => f.userId1 === userId ? f.userId2 : f.userId1)
      .filter(id => !!id); // loại bỏ null/undefined

    return {success: true, data: friendIds};
  } catch (error) {
    console.log('getFriendIds error: ', error);
    return {success: false, msg: error.message, data: []};
  }
};