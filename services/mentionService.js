import { supabase } from "../lib/supabase";

const normalizeText = (str) =>
  (str || "")
    .toLowerCase()
    .normalize("NFD")                // tách chữ + dấu
    .replace(/[\u0300-\u036f]/g, "") // bỏ dấu
    .replace(/\s+/g, " ")
    .trim();

export const parseMentions = (text) => {
  if (!text) return [];

  const usernames = new Set();

  // Style MỚI: mention được chèn kèm ký tự zero-width-space sau tên
  const newStyleRegex = /@([^@\u200b]+)\u200b/g;
  let match;
  while ((match = newStyleRegex.exec(text)) !== null) {
    const username = match[1].trim();
    if (username) usernames.add(username);
  }

  // Backward-compatible: mention CŨ chỉ 1 “từ” sau @ (không khoảng trắng)
  const oldStyleRegex = /@([\w\u00C0-\u024F\u1E00-\u1EFF]+)/g;
  while ((match = oldStyleRegex.exec(text)) !== null) {
    const username = match[1].trim();
    if (username) usernames.add(username);
  }

  return [...usernames];
};

/**
 * Get user info từ array of user IDs
 */
export const getMentionedUsers = async (userIds) => {
  try {
    if(!userIds || userIds.length === 0){
      return {success: true, data: []};
    }

    const {data, error} = await supabase
      .from('users')
      .select('id, name, image')
      .in('id', userIds);

      if(error){
        console.log('error in getMentionedUsers', error);
        return {success: false, msg: error.message};
      }
      
      return {success: true, data: data || []};
  } catch (error) {
    console.log('error in getMentionedUsers', error);
    return {success: false, msg: error.message};
  }
};

/**
 * Search friends cho metion dropdown
 */
export const searchFriendsForMention = async (query, userId) => {
  try {
    if(!query || !userId){
      return {success: true, data: []};
    }

     const cleanedQuery = normalizeText(query || "");

    const {data: friendships, error: friendError} = await supabase
      .from('friendships')
      .select('userId1, userId2')
      .or(`userId1.eq.${userId}, userId2.eq.${userId}`)
      .eq('status', 'accepted');
    

    if(friendError){
      console.log('error in searchFriendsForMention', friendError);
      return {success: false, msg: friendError.message};
    }
    
    const friendIds = friendships.map(f => f.userId1 === userId ? f.userId2 : f.userId1);

    if(friendIds.length === 0){
      return {success: true, data: []};
    }

    const {data, error} = await supabase
      .from('users')
      .select('id, name, image')
      .in('id', friendIds);

      if(error) {
        console.log('error in searchFriendsForMention', error);
        return {success: false, msg: error.message};
      }

      const users = data || [];

      // Nếu chưa gõ gì (mới gõ "@") → trả 5 bạn đầu tiên
      if (!cleanedQuery) {
        return { success: true, data: users.slice(0, 5) };
      }

      // Lọc accent-insensitive
      const filtered = users.filter((u) =>
      normalizeText(u.name).includes(cleanedQuery)
    );


      return {success: true, data: filtered.slice(0, 5)};
  } catch (error) {
    console.log('error in searchFriendsForMention', error);
    return {success: false, msg: error.message};
  }
};

export const getUserIdByUsername = async (username) => {
  try {
    if(!username){
      return {success: false, msg: 'Username is required'};
    }

    const {data, error} = await supabase
      .from('users')
      .select('id')
      .ilike('name', username)
      .single();

    if(error){
      console.log('getUserIdByUsername error', error);
      return {success: false, msg: error.message};
    }
    return {success: true, data: data.id};
  } catch (error) {
    console.log('getUserIdByUsername catch error: ', error);
    return {success: false, msg: error.message};
  }
};

export const extractMentionedUserIds = async (text) => {
  try {
    const usernames= parseMentions(text);

    if(usernames.length === 0){
      return {success: true, data: []};
    }

    const userIdPromises = usernames.map(username => getUserIdByUsername(username));
    const results = await Promise.all(userIdPromises);

    const userIds = results
      .filter(results => results.success && results.data)
      .map(results => results.data);

    return {success: true, data: userIds};

  } catch (error) {
    console.log('extractMentionedUserIds catch error: ', error);
    return {success: false, msg: error.message};
  }
};