import { supabase } from "../lib/supabase";
import { getFriendIds, getUsersWithMutualFriends } from "./friendService";
import { uploadFile } from "./imageService";
import { createNotification, createShareNotification } from "./notificationService";

export const createOrUpdatePost = async (post) => {
  try{
    //upload image
    if(post.file && typeof post.file === 'object'){
      let isImage = post?.file?.type === 'image';
      let folderName = isImage? 'postImages': 'postVideos';
      let fileResult = await uploadFile(folderName, post?.file?.uri, isImage);
      if(fileResult.success){
        post.file = fileResult.data;
      }
      else{
        return fileResult;
      }
    }

    // Set default visibility
    if (!post.visibility) {
      // avatar_update va cover_update mac dinh la public
      if (post.post_type === 'avatar_update' || post.post_type === 'cover_update') {
        post.visibility = 'public';
      } else {
        post.visibility = post.visibility || 'public';
      }
    }

    if(post.id){
      const {data, error} = await supabase
      .from('posts')
      .update(post)
      .eq('id', post.id)
      .select()
      .single();

      if (error) {
        console.log('updatePost err: ', error);
        return { success: false, msg: 'Không thể cập nhật post' };
      }
      else{
        return { success: true, data };
      } 
    }

    const {data, error} = await supabase
    .from('posts')
    .insert(post)
    .select()
    .single();

    if(error){
      console.log('ceartePost err: ', error);
      return {success: false, msg: 'Khong the tao post'};
    }
    
    // Nếu là shared post, tạo notification cho chủ bài viết gốc
    // CHỈ gửi thông báo nếu visibility KHÔNG phải private
    if(data && post.isSharedPost && post.sharedPostId && post.visibility !== 'private'){
      const {data: originalPost} = await supabase
        .from('posts')
        .select('userId')
        .eq('id', post.sharedPostId)
        .single();
      
      if(originalPost && originalPost.userId !== post.userId){
        await createShareNotification(
          post.userId,          // sharerId
          originalPost.userId,  // originalPostUserId
          post.sharedPostId,    // sharedPostId
          data.id               // newPostId
        );
      }
    }
    
    return {success: true, data: data};

  }catch(error){
    console.log('ceartePost err: ', error);
    return {success: false, msg: 'Khong the tao post'};
  }
}

export const fetchPost = async (
  limit = 10,
  userId = null,
  friendsOnly = false,
  currentUserId = null,
  cursorCreatedAt = null
) => {
  try{
    if (friendsOnly && !currentUserId) {
      return { success: false, msg: 'Missing currentUserId for friendsOnly filter' };
    }
    let query = supabase
      .from('posts')
      .select(`
        *,
        user: users(id,name,image),
        postLikes(*),
        comments (count)  
      `)
      .order('created_at', {ascending: false})
      .order('id', {ascending: false});

    if(userId){
      // Xem profile cua 1 user cu the
      query = query.eq('userId', userId);
      
      // Neu xem profile cua nguoi khac, loc theo visibility
      if (currentUserId && userId !== currentUserId) {
        // Kiem tra xem co phai ban be khong
        const friendRes = await getFriendIds(currentUserId);
        const friendIds = friendRes.success ? friendRes.data : [];
        const isFriend = friendIds.includes(userId);
        
        if (isFriend) {
          // Ban be: xem duoc public va friends
          query = query.in('visibility', ['public', 'friends']);
        } else {
          // Nguoi la: chi xem duoc public
          query = query.eq('visibility', 'public');
        }
      }
      // Neu xem profile cua chinh minh: khong loc, xem duoc tat ca
    } 
    else if(friendsOnly && currentUserId) {
      // ================================================================
      // HOME FEED LOGIC
      // ================================================================
      // 1. Posts của chính mình (public + friends, KHÔNG private)
      // 2. Posts của bạn bè (public + friends)
      // 3. Posts PUBLIC của người có ≥5 bạn chung
      // 4. Nếu user mới (0 bạn): hiển thị TOP 20 posts phổ biến
      // ================================================================
      
      const friendIdsRes = await getFriendIds(currentUserId);
      const friendIds = friendIdsRes.success ? friendIdsRes.data : [];

      if (friendIds.length > 0) {        
        // Lấy danh sách users có >= 5 bạn chung
        const mutualUsersRes = await getUsersWithMutualFriends(currentUserId, 5, 50);
        const mutualUserIds = mutualUsersRes.success ? mutualUsersRes.data : [];
        
        // Tạo điều kiện query:
        // 1. Post của chính mình (public + friends, không private)
        // 2. Post của bạn bè (public + friends)
        // 3. Post PUBLIC của người có >= 5 bạn chung
        
        let orConditions = [
          // Posts của mình (không lấy private ở home)
          `and(userId.eq.${currentUserId},visibility.in.(public,friends))`,
          // Posts của bạn bè
          `and(userId.in.(${friendIds.join(',')}),visibility.in.(public,friends))`
        ];
        
        // Thêm điều kiện cho người có bạn chung (nếu có)
        if (mutualUserIds.length > 0) {
          orConditions.push(
            `and(userId.in.(${mutualUserIds.join(',')}),visibility.eq.public)`
          );
        }
        
        query = query.or(orConditions.join(','));
        
      } else {
        // ────────────────────────────────────────────────────────────
        // USER MỚI (0 BẠN BÈ): Hiển thị posts của mình + TOP posts phổ biến
        // ────────────────────────────────────────────────────────────
        
        // Lấy TOP 20 posts phổ biến (nhiều likes) trong 7 ngày gần đây
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        
        // Query riêng để lấy popular posts
        const { data: popularPosts } = await supabase
          .from('posts')
          .select(`
            id,
            userId,
            postLikes(count)
          `)
          .eq('visibility', 'public')
          .neq('userId', currentUserId)
          .gte('created_at', sevenDaysAgo.toISOString())
          .limit(100); // Lấy 100 để sort
        
        // Sort by like count và lấy top 20 user IDs
        const popularUserIds = [];
        if (popularPosts && popularPosts.length > 0) {
          const sortedPosts = popularPosts
            .map(p => ({
              id: p.id,
              userId: p.userId,
              likeCount: p.postLikes?.[0]?.count || 0
            }))
            .sort((a, b) => b.likeCount - a.likeCount)
            .slice(0, 20);
          
          // Lấy unique user IDs từ popular posts
          const seenUserIds = new Set();
          for (const p of sortedPosts) {
            if (p.userId && !seenUserIds.has(p.userId)) {
              seenUserIds.add(p.userId);
              popularUserIds.push(p.userId);
            }
          }
        }
        
        if (popularUserIds.length > 0) {
          query = query.or(
            `and(userId.eq.${currentUserId},visibility.in.(public,friends)),` +
            `and(userId.in.(${popularUserIds.join(',')}),visibility.eq.public)`
          );
        } else {
          // Fallback: chỉ posts của mình
          query = query
            .eq('userId', currentUserId)
            .in('visibility', ['public', 'friends']);
        }
      }
    }

    if (cursorCreatedAt) {
      query = query.lt('created_at', cursorCreatedAt);
    }

    query = query.limit(limit);

    const {data, error} = await query;
  
      if(error){
        console.log('fetchPosts err: ', error);
        return {success: false, msg: 'could not fetch the posts'};
      }
      
      const processedData = await Promise.all(data.map(async (post) => {
        const processedPost = { ...post };
        
        if (post.sharedPostId) {
          // Bước 1: Lấy shared post
          const { data: sharedPostData, error: sharedError } = await supabase
            .from('posts')
            .select(`
              *,
              user: users(id,name,image),
              postLikes(*)
            `)
            .eq('id', post.sharedPostId)
            .maybeSingle();
          
          // Nếu shared post đã bị xóa
          if (sharedError || !sharedPostData) {
            processedPost.sharedPost = null;
            return processedPost;
          }
          
          // Bước 2: Check xem shared post có phải là shared post của post khác không
          if (sharedPostData.sharedPostId) {
            const { data: originalPostData, error: originalError } = await supabase
              .from('posts')
              .select(`
                *,
                user: users(id,name,image),
                postLikes(*)
              `)
              .eq('id', sharedPostData.sharedPostId)
              .maybeSingle();
            
            // Nếu original post bị xóa, dùng shared post
            if (originalError || !originalPostData) {
              processedPost.sharedPost = sharedPostData;
            } else {
              processedPost.sharedPost = originalPostData;
            }
          } else {
            // Shared post không share từ post khác
            processedPost.sharedPost = sharedPostData;
          }
        }
        
        return processedPost;
      }
    ));
      
      return {success: true, data: processedData}; 
    //}
  }catch(error){
    console.log('fetchPosts err: ', error);
    return {success: false, msg: 'could not fetch the posts'};
  }
};



// like post
export const createPostLike = async (postLike) => {
  try{
    const {data, error} = await supabase
    .from('postLikes')
    .insert(postLike)
    .select()
    .single();

    if(error){
      console.log('postLike err: ', error);
      return {success: false, msg: 'could not like the posts'};
    }

    // Tạo notification khi like post
    const  {data: post} = await supabase
      .from('posts')
      .select('userId')
      .eq('id', postLike.postId)
      .single();

    // chỉ tạo thông báo nếu ko phải like post của mình
    if(post && post.userId !== postLike.userId) {
      await createNotification({
        senderId: postLike.userId,
        receiverId: post.userId,
        title: "liked your post",
        data: JSON.stringify({ postId: postLike.postId }),
      });
    }

    return {success: true, data: data}; 
  }catch(error){
    console.log('postLike err: ', error);
    return {success: false, msg: 'could not like the posts'};
  }
}

export const removePostLike = async (postId, userId) => {
  try{
    const {error} = await supabase
    .from('postLikes')
    .delete()
    .eq('userId', userId)
    .eq('postId', postId)
    

    if(error){
      console.log('postLike err: ', error);
      return {success: false, msg: 'could not remove the post like'};
    }
    return {success: true}; 
  }catch(error){
    console.log('postLike err: ', error);
    return {success: false, msg: 'could not remove the post like'};
  }
}

export const fetchPosDetails = async (postId) => {
  try{
    const {data, error} = await supabase
    .from('posts')
    .select(`
      *,
      user: users(id, name, image),
      postLikes(*),
      comments(
        *,
        user: users(id, name, image),
        commentLikes(*)
      )
    `)
    .eq('id', postId)
    .order("created_at", {ascending: false, referencedTable: 'comments'})
    .single();

    if(error){
      console.log('fetchPostDetails err: ', error);
      return {success: false, msg: 'could not fetch the posts'};
    }
    
    // Load shared post if exists
    if (data?.sharedPostId) {
      const { data: sharedPostData, error: sharedError  } = await supabase
        .from('posts')
        .select(`
          *,
          user: users(id,name,image)
        `)
        .eq('id', data.sharedPostId)
        // .single();
        .maybeSingle();

        // Nếu shared post đã bị xóa
  if (sharedError || !sharedPostData) {
    data.sharedPost = null;
  } else if (sharedPostData.sharedPostId) {
    // Nếu shared post có original post
    const { data: originalPostData, error: originalError } = await supabase
      .from('posts')
      .select(`
        *,
        user: users(id,name,image)
      `)
      .eq('id', sharedPostData.sharedPostId)
      .maybeSingle();
    
    // Nếu original post bị xóa, dùng shared post
    if (originalError || !originalPostData) {
      data.sharedPost = sharedPostData;
    } else {
      data.sharedPost = originalPostData;
    }
  } else {
    data.sharedPost = sharedPostData;
  }
      
      // Nếu bài viết được chia sẻ có bài viết gốc, lấy bài viết gốc
      if(sharedPostData?.sharedPostId){
        const {data: originalPostData} = await supabase
        .from('posts')
        .select(`
          *,
          user: users(id,name,image)
          `)
        .eq('id', sharedPostData.sharedPostId)
        .single();
        
        data.sharedPost = originalPostData || sharedPostData;
      }
      else{
        data.sharedPost = sharedPostData || null;
      }         
    }
    
    if (Array.isArray(data?.comments)) {
      const commentIds = data.comments.map((comment) => comment.id);
      let repliesByComment = {};

      if (commentIds.length > 0) {
        const { data: repliesData, error: repliesError } = await supabase
          .from('commentReplies')
          .select(`
            *,
            user: users(id, name, image),
            commentReplyLikes(*)
          `)
          .in('parentCommentId', commentIds)
          .order('created_at', { ascending: true });

        if (repliesError) {
          console.log('fetchPostDetails replies error:', repliesError);
        } else {
          const repliesList = repliesData || [];
          repliesByComment = repliesList.reduce((acc, reply) => {
            const normalized = {
              ...reply,
              likes: reply.commentReplyLikes || [],
            };
            delete normalized.commentReplyLikes;

            if (!acc[reply.parentCommentId]) {
              acc[reply.parentCommentId] = [];
            }
            acc[reply.parentCommentId].push(normalized);
            return acc;
          }, {});
        }
      }

      data.comments = data.comments
        .map((comment) => ({
          ...comment,
          likes: comment.commentLikes || [],
          replies: (repliesByComment[comment.id] || []).map((reply) => ({
            ...reply,
            user: reply.user || null,
          })),
        }))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    
    return {success: true, data: data}; 
  }catch(error){
    console.log('fetchPostDetails err: ', error);
    return {success: false, msg: 'could not fetch the posts'};
  }
}

// comment
export const createComment = async (comment) => {
  try{
    const commentData = {
      ...comment,
      mentionedUserIds: comment.mentionedUserIds || null,
    };

    const {data, error} = await supabase
    .from('comments')
    .insert(commentData)
    .select()
    .single();

    if(error){
      console.log('comment err: ', error);
      return {success: false, msg: 'could not create your comment'};
    }
    return {success: true, data: data}; 
  }catch(error){
    console.log('comment err: ', error);
    return {success: false, msg: 'could not create your comment'};
  }
}

// remove comment
export const removeComment = async (commentId) => {
  try{
    const {error} = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    

    if(error){
      console.log('removeComment err: ', error);
      return {success: false, msg: 'could not remove the comment'};
    }
    return {success: true, data: {commentId}}; 
  }catch(error){
    console.log('removeComment err: ', error);
    return {success: false, msg: 'could not remove the comment'};
  }
}

// update comment
export const updateComment = async (commentId, newText, mentionedUserIds = null) => {
  try {
    const updateData = { text: newText };
    if (mentionedUserIds !== null) {
      updateData.mentionedUserIds = mentionedUserIds;
    }
    
    const {data, error} = await supabase
    .from('comments')
    .update(updateData)
    .eq('id', commentId)
    .select()
    .single();

    if(error){
      console.log('updateComment error: ', error);
      return {success: false, msg: 'Khong the cap nhat comment!'};
    }
    return {success: true, data: data};
  } catch (error) {
      console.log('updateComment error: ', error);
      return {success: false, msg: 'Khong the cap nhat comment!'};
  }
}

// like comment
export const createCommentLike = async (commentId, userId) => {
  try{
    const {error} = await supabase
    .from('commentLikes')
    .insert([{commentId, userId}]);

    if(error){
      console.log('createCommentLike err: ', error);
      return {success: false, msg: 'could not like the comment'};
    }
    const {data: comment} = await supabase
      .from('comments')
      .select('userId, postId')
      .eq('id', commentId)
      .single();

    if(comment && comment.userId !== userId) {
      await createNotification ({
        senderId: userId,
        receiverId: comment.userId,
        title: "liked your comment",
        data: JSON.stringify({ commentId, postId: comment.postId })
      })
    }
    
    return {success: true}; 
  }catch(error){
    console.log('createCommentLike err: ', error);
    return {success: false, msg: 'could not like the comment'};
  }
}

// remove comment like
export const removeCommentLike = async (commentId, userId) => {
  try{
    const {error} = await supabase
    .from('commentLikes')
    .delete()
    .eq('commentId', commentId)
    .eq('userId', userId)
    
    if(error){
      console.log('removeCommentLike err: ', error);
      return {success: false, msg: 'could not remove the comment like'};
    }
    return {success: true}; 
  }catch(error){
    console.log('removeCommentLike err: ', error);
    return {success: false, msg: 'could not remove the comment like'};
  }
}

// reply to comment
export const createCommentReply = async (parentCommentId, text, userId, parentReplyId = null, mentionedUserIds = null) => {
  if(!parentCommentId || !text || !userId){
    console.log('createCommentReply invalid input', { parentCommentId, text, userId });
    return { success: false, msg: 'Invalid input' };
  }
  try{
    const insertData = {
      parentCommentId,
      text,
      userId,
      parentReplyId: parentReplyId || null, //Null nếu là reply bậc 1
      mentionedUserIds: mentionedUserIds || null //Array IDs của users được tag
    };
    const {data, error} = await supabase
      .from('commentReplies')
      .insert([insertData])
      .select('*, user: users(id,name,image)')
      .single();

      if(error){
        console.log('createCommentReply err:', error);
        return { success: false, msg: 'Could not create reply' };
      }


      return { success: true, data };
  } catch (error){
    console.log('createCommentReply err:', error);
    return { success: false, msg: 'Could not create reply' };
  }
}

//update cmt reply
export const updateCommentReply = async (replyId, newText, mentionedUserIds = null) => {
  try {
    const updateData = { text: newText };
    if (mentionedUserIds !== null) {
      updateData.mentionedUserIds = mentionedUserIds;
    }

    const {data, error} = await supabase
    .from('commentReplies')
    .update(updateData)
    .eq('id', replyId)
    .select()
    .single();

    if(error){
      console.log('updateCommentReply error: ', error);
      return {success: false, msg: 'Khong the cap nhat commentRely!'};
    }
    return {success: true, data};
  } catch (error) {
      console.log('updateCommentReply error: ', error);
      return {success: false, msg: 'Khong the cap nhat commentRely!'};
  }
}

// Remove cmt reply
export const removeCommentReply = async (replyId) => {
  try {
    const {error} = await supabase
    .from('commentReplies')
    .delete()
    .eq('id', replyId);

    if(error){
        console.log('removeCommentReply error: ', error);
        return {success: false, msg: 'Khong the xoa commentRely!'};
    }
    return {success: true, data: {replyId}};

  } catch (error) {
      console.log('removeCommentReply error: ', error);
      return {success: false, msg: 'Khong the xoa commentRely!'};
  }
};

// Like reply
export const createReplyLike = async (replyId, userId) => {
  try{
    const {error} = await supabase
    .from('commentReplyLikes')
    .insert([{commentReplyId: replyId, userId}]);

    if(error){
      console.log('createReplyLike err: ', error);
      return {success: false, msg: 'could not like the reply'};
    }

    const {data: commentReply} = await supabase
      .from('commentReplies')
      .select('userId, parentCommentId')
      .eq('id', replyId)
      .single();

    const {data: parentComment} = await supabase
      .from('comments')
      .select('postId')
      .eq('id', commentReply.parentCommentId)
      .single();

    if(commentReply && commentReply.userId !== userId){
      await createNotification({
        senderId: userId,
        receiverId: commentReply.userId,
        title: "liked your reply",
        data: JSON.stringify({
          replyId,
          commentId: commentReply.parentCommentId,
          postId: parentComment.postId
        })
      })
    }
    return {success: true}; 
  }catch(error){
    console.log('createReplyLike err: ', error);
    return {success: false, msg: 'could not like the reply'};
  }
}

// remove reply like
export const removeReplyLike = async (replyId, userId) => {
  try{
    const {error} = await supabase
    .from('commentReplyLikes')
    .delete()
    .eq('commentReplyId', replyId)
    .eq('userId', userId)

    if(error){
      console.log('removeReplyLike err: ', error);
      return {success: false, msg: 'could not remove the reply like'};
    }
    return {success: true}; 
  }catch(error){
    console.log('removeReplyLike err: ', error);
    return {success: false, msg: 'could not remove the reply like'};
  }
}

// remove post
export const removePost = async (postId) => {
  try{
    // First, fetch the post to get file and post_type information
    const {data: post, error: fetchError} = await supabase
      .from('posts')
      .select('file, post_type, userId')
      .eq('id', postId)
      .single();

    if(fetchError){
      console.log('removePost fetch err: ', fetchError);
      return {success: false, msg: 'could not fetch the post'};
    }

    // If post has a file (image or video), check if we should delete it
    if(post?.file){
      let shouldDeleteFile = true;

      // Nếu là post avatar_update hoặc cover_update, kiểm tra xem ảnh có đang được dùng không
      if(post.post_type === 'avatar_update' || post.post_type === 'cover_update'){
        const { data: userData } = await supabase
          .from('users')
          .select('image, coverImage')
          .eq('id', post.userId)
          .single();

        // Nếu ảnh đang được dùng làm avatar hoặc cover hiện tại → không xóa file
        if(userData?.image === post.file || userData?.coverImage === post.file){
          shouldDeleteFile = false;
          console.log('removePost: File is currently used as avatar/cover, skipping file deletion');
        }
      }

      // Xóa file trong Storage nếu cần
      if(shouldDeleteFile){
        const filePath = post.file;
        const {error: storageError} = await supabase
          .storage
          .from('uploads')
          .remove([filePath]);

        if(storageError){
          console.log('removePost storage err: ', storageError);
          // Continue with post deletion even if storage deletion fails
        }
      }
    }

    // THÊM: Update shared posts trước khi xóa
    const { error: updateError } = await supabase
      .from('posts')
      .update({ sharedPostId: null })
      .eq('sharedPostId', postId);

    if (updateError) {
      console.log('removePost update shared err:', updateError);
      // Continue anyway, not critical
    }
    
    // Delete the post from database
    const {error} = await supabase
      .from('posts')
      .delete()
      .eq('id', postId)

    if(error){
      console.log('removePost err: ', error);
      return {success: false, msg: 'could not remove the post'};
    }
    return {success: true, data: {postId}}; 
  }catch(error){
    console.log('removePost err: ', error);
    return {success: false, msg: 'could not remove the post'};
  }
}
