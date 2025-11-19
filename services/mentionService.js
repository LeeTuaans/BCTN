import { supabase } from "../lib/supabase";

export const parseMentions = (text) => {
  if (!text) return [];

  const mentionRegex = /@(\w+)/g;
  const matches = text.matchAll(mentionRegex);

  // chuyển thành mảng để lấy tên user (user.name)
  const usernames = [...matches].map(match => match[1]);

  // loại bỏ các user trùng lặp = Set
  return [...new Set(usernames)];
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
      .in('id', friendIds)
      .ilike('name', `%${query}%`)
      .limit(5);

      if(error) {
        console.log('error in searchFriendsForMention', error);
        return {success: false, msg: error.message};
      }
      return {success: true, data: data || []};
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