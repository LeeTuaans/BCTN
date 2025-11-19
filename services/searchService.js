import { supabase } from "../lib/supabase";
import { getFriendIds } from "./friendService";

const calculateMutualFriends = async (userId1, userId2) => {
  try {
    // lấy danh sách bạn của user 1
    const friends1Res = await getFriendIds(userId1);
    const friends1 = friends1Res.success ? friends1Res.data : [];

    // lấy danh sách bạn của user 2
    const friends2Res = await getFriendIds(userId2);
    const friends2 = friends2Res.success ? friends2Res.data : [];

    // tìm bạn chung
    const mutualFriends = friends1.filter(id => friends2.includes(id));

    return mutualFriends.length;
  } catch (error) {
    console.log('calculateMutualFriends error:', error);
    return 0;
  }
};

export const searchUsers = async (query, currentUserId) => {
  try {
    if(!currentUserId){
      return {success: false, msg: 'Missing currentUserId'};
    }

    // khởi tạo query cơ bản
    let supabaseQuery = supabase
      .from('users')
      .select('id, name, image, email, department, address, studentId')
      .neq('id', currentUserId) // không hiện thị chính mình trong kết quả
      .limit(20);

      if(query && query.trim()){
        const searchTerm = query.trim();
        const pattern = `%${searchTerm}%`

        supabaseQuery = supabaseQuery.or(
          `name.ilike.${pattern},` +
          `email.ilike.${pattern},` +
          `studentId.ilike.${pattern},` +
          `department.ilike.${pattern}`
        );
      }

      const {data, error} = await supabaseQuery;

      if(error){
        console.log('searchUsers error:', error);
        return { success: false, msg: error.message };
      }

      // Lưu lịch sử tìm kiếm 
      if(query && query.trim()){
        await saveSearchHistory(currentUserId, query.trim(), 'user', data.length);
      }

      const friendIdsRes = await getFriendIds(currentUserId);
      const friendIds = friendIdsRes.success ? friendIdsRes.data : [];

      const usersWithInfo = await Promise.all(
        data.map(async (user) => {
          const isFriend = friendIds.includes(user.id);

          const mutualCount = await calculateMutualFriends(currentUserId, user.id);
          return {
            ...user,
            isFriend,
            mutualFriendsCount: mutualCount
          };
        })
      );

      return { success: true, data: usersWithInfo };

  } catch (error) {
    console.log('searchUsers error:', error);
    return { success: false, msg: error.message };
  }
};

// search groups
export const searchGroups = async (query, currentUserId) => {
  try {
    // TODO: Implement khi có Group feature
    // Sẽ tìm kiếm trong bảng 'groups' (chưa tạo)
    
    console.log('⏸️ searchGroups - Chức năng chưa được implement');
    
    // Trả về empty array tạm thời
    return { 
      success: true, 
      data: [], 
      msg: 'Group search coming soon' 
    };
    
    /* 
    // CODE MẪU CHO TƯƠNG LAI:
    const { data, error } = await supabase
      .from('groups')
      .select('id, name, description, image, memberCount, privacy')
      .textSearch('searchVector', query.trim(), {
        type: 'websearch',
        config: 'english'
      })
      .limit(20);

    if (error) {
      return { success: false, msg: error.message };
    }

    // Lưu lịch sử
    await saveSearchHistory(currentUserId, query.trim(), 'group', data.length);

    return { success: true, data };
    */
  } catch (error) {
    console.log('searchGroups error:', error);
    return { success: false, msg: error.message };
  }
};

export const searchAll = async (query, currentUserId) => {
  try {
    const [usersRes, groupsRes] = await Promise.all([
      searchUsers(query, currentUserId),
      searchGroups(query, currentUserId)
    ]);
    return {
      success: true,
      users: usersRes.success ? usersRes.data : [],
      groups: groupsRes.success ? groupsRes.data : []
    };
  } catch (error) {
    console.log('searchAll error:', error);
    return{
      success: false,
      users: [],
      groups: [],
      msg: error.message
    };
  }
};

export const saveSearchHistory = async (userId, query, searchType, resultCount) => {
  // try {
  //   const {error} = await supabase
  //     .from('search_history')
  //     .insert({
  //       userId,
  //       searchQuery: query,
  //       searchType, // user hoac group
  //       resultCount
  //     });

  //     if( error) {
  //       console.log('saveSearchHistory error:', error);
  //     }
  //     return { success: true };
  // } catch (error) {
  //   console.log('saveSearchHistory error:', error);
  //   return { success: false};
  // }
  try {
    // xóa query cũ (nếu có)
    const {data: exitstingQueries} = await supabase
      .from('search_history')
      .select('id', 'searchQuery')
      .eq('userId', userId)
      .is('clickedItemId', null); // chỉ query, ko phải clciked items

      // Tìm query trùng
      if(exitstingQueries && exitstingQueries.length > 0){
        const dulicateIds = exitstingQueries
          .filter(item => item.searchQuery?.toLowerCase() === query.toLowerCase())
          .map(item => item.id);

        if(dulicateIds.length > 0){
          await supabase
            .from('search_history')
            .delete()
            .in('id', dulicateIds);
        }
      }

      // insert query mới
      const {error} = await supabase
        .from('search_history')
        .insert({
          userId,
          searchQuery: query,
          searchType,
          resultCount
        });
      
      if(error){
        console.log('saveSearchHistory error:', error);
        return { success: false };
      }
      return { success: true };
  } catch (error) {
    console.log('saveSearchHistory error:', error);
    return { success: false };
  }
};

export const saveClickedItem = async (userId, searchQuery, clickedItem) => {
  try {
    // xóa clicked item cũ (nếu có)
    await supabase
      .from('search_history')
      .delete()
      .eq('userId', userId)
      .eq('clickedItemId', clickedItem.id);

    // insert clicked item mới
    const {error} = await supabase
    .from('search_history')
    .insert({
      userId,
      searchQuery: searchQuery || null,
      searchType: clickedItem.type,
      resultCount: 1,
      clickedItemType: clickedItem.type,
      clickedItemId: clickedItem.id,
      clickedItemName: clickedItem.name,
      clickedItemImage: clickedItem.image
    });

    if(error) {
      console.log('saveClickItem error:', error);
      return { success: false };
    }

    return { success: true };
  } catch (error) {
    console.log('saveClickItem error:', error);
    return { success: false };
  }
};

export const getSearchHistory = async (userId) => {
  try {
    const {data, error} = await supabase
      .from('search_history')
      .select('*')
      .eq('userId', userId)
      .order('created_at', {ascending: false}) // mới nhất lên đầu 
      .limit(10);

      if(error){
        console.log('getSearchHistory error:', error);
        return { success: false, msg: error.message };
      }
      return { success: true, data: data || [] };
  } catch (error) {
    console.log('getSearchHistory error:', error);
    return { success: false, msg: error.message };
  }
};

// xóa 1 item trong lịch sử tìm kiếm 
export const deleteSearchHistoryItem = async (historyId) => {
  try {
    const {error} = await supabase
      .from('search_history')
      .delete()
      .eq('id', historyId);

      if(error){
        console.log('deleteSearchHistoryItem error:', error);
        return { success: false, msg: error.message };
      }
      return { success: true };
  } catch (error) {
    console.log('deleteSearchHistoryItem error:', error);
    return { success: false, msg: error.message };
  }
};

// xóa toàn bộ lịch sử tìm kiếm của user
export const clearSearchHistory = async (userId) => {
  try {
    const {error} = await supabase
      .from('search_history')
      .delete()
      .eq('userId', userId);

    if(error){
      console.log('clearSearchHistory error:', error);
      return { success: false, msg: error.message };
    }
    return { success: true };
  } catch (error) {
    console.log('clearSearchHistory error:', error);
    return { success: false, msg: error.message };
  }
};