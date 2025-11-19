import { supabase } from "../lib/supabase";
import { getFriendIds } from "./friendService";
import { uploadFile } from "./imageService";
import { createNotification } from "./notificationService";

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
    else{
      return {success: true, data: data};
    }

  }catch(error){
    console.log('ceartePost err: ', error);
    return {success: false, msg: 'Khong the tao post'};
  }
}

export const fetchPost = async (limit=10, userId=null, friendsOnly= false, currentUserId = null) => {
  try{
    if (friendsOnly && !currentUserId) {
      console.log('⚠️ fetchPost: friendsOnly=true but currentUserId is missing');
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
      .order('created_at', {ascending: false});

    if(userId){
      console.log(`📍 Profile mode: Showing posts for userId=${userId}`);
      query = query.eq('userId', userId);
    } 
    else if(friendsOnly && currentUserId) {
      const friendIdsRes = await getFriendIds(currentUserId);

      if (friendIdsRes.success && friendIdsRes.data.length > 0) {
        const allowedUserIds = [currentUserId, ...friendIdsRes.data];
        console.log(`✅ Home mode: Filtering posts from ${allowedUserIds.length} users (self + friends)`);
        query = query.in('userId', allowedUserIds);
      } else {
        // ✅ Nếu không có bạn bè, chỉ show posts của mình
        console.log('⚠️ No friends found, showing only own posts');
        query = query.eq('userId', currentUserId);
      }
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
        commentLikes(*),
        commentReplies!parentCommentId(
          *,
          user: users(id, name, image),
          commentReplyLikes(*),
          nestedReplies:commentReplies!parentReplyId(
            *,
            user: users(id, name, image),
            commentReplyLikes(*)
          )
        )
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
      .maybeSingle(); // ✅ ĐỔI THÀNH maybeSingle
    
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
      data.comments = data.comments.map(c => ({
        ...c,
        likes: c.commentLikes || [],
        replies: (c.commentReplies || [])
          .filter(r => !r.parentReplyId) 
          .map(r => ({
            ...r,
            likes: r.commentReplyLikes || [],
            user: r.user || null,
            replies: (r.nestedReplies || []).map(nr => ({
              ...nr,
              likes: nr.commentReplyLikes || [],
              user: nr.user || null,
              replies: []
            }))
          }))
      })).sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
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

      // Tạo thông báo khi reply comment
      // lấy thông tin cmt gốc để biết owner và postId
      const {data: parentComment} = await supabase
        .from('comments')
        .select('userId, postId')
        .eq('id', parentCommentId)
        .single();

      if(parentComment && parentComment.userId !== userId) {
        await createNotification({
          senderId: userId,
          receiverId: parentComment.userId,
          title: "replied to your comment",
          data: JSON.stringify({
            postId: parentComment.postId,
            commentId: parentCommentId,
            replyId: data.id
          }),
        });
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
    // First, fetch the post to get file information
    const {data: post, error: fetchError} = await supabase
      .from('posts')
      .select('file')
      .eq('id', postId)
      .single();

    if(fetchError){
      console.log('removePost fetch err: ', fetchError);
      return {success: false, msg: 'could not fetch the post'};
    }

    // If post has a file (image or video), delete it from Storage
    if(post?.file){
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
