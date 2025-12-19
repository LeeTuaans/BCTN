import { supabase } from '../lib/supabase'
import { deleteStorageFile } from './storageService'

export async function getAllPosts() {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select(`
        *,
        user:users!posts_userId_fkey (id, name, image)
      `)
      .order('created_at', { ascending: false })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get posts error:', error)
    return []
  }
};

/**
 * Get post by ID
 */
export async function getPostById(postId) {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select(`
        *,
        user:users!posts_userId_fkey(id, name, email, image)
      `)
      .eq('id', postId)
      .single()

    if (error) throw error
    return data
  } catch (error) {
    console.error('Get post error:', error)
    return null
  }
};

/**
 * Delete post
 */
export async function deletePost(postId) {
  try {
    // Delete attached file (if any) before removing DB row
    try {
      const { data: postRow } = await supabase
        .from('posts')
        .select('file')
        .eq('id', postId)
        .maybeSingle()
      if (postRow?.file) {
        await deleteStorageFile(postRow.file)
      }
    } catch (fileErr) {
      console.error('Delete post file warning:', fileErr)
    }

    const { error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId)

    if (error) throw error

    // Log activity
    await logActivity('delete_post', 'post', postId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete post error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get all comments
 */
export async function getAllComments() {
  try {
    const { data, error } = await supabase
      .from('comments')
      .select(`
        *,
        user:users!comments_userId_fkey(id, name, email, image),
        post:posts!comments_postId_fkey(id, body)
      `)
      .order('created_at', { ascending: false })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get comments error:', error)
    return []
  }
}

export async function getCommentsByPostId(postId) {
  try {
    const { data, error } = await supabase
      .from('comments')
      .select(`
        *,
        user:users!comments_userId_fkey(id, name, email, image)
      `)
      .eq('postId', postId)
      .order('created_at', { ascending: false })

    if (error) throw error

    const comments = data || []
    const commentIds = comments.map((comment) => comment.id).filter(Boolean)

    if (!commentIds.length) {
      return comments
    }

    try {
      const { data: repliesData, error: repliesError } = await supabase
        .from('commentReplies')
        .select(`
          *,
          user:userId(id, name, email, image)
        `)
        .in('parentCommentId', commentIds)
        .order('created_at', { ascending: true })

      if (repliesError) throw repliesError

      const repliesByComment = (repliesData || []).reduce((acc, reply) => {
        const parentId = reply.parentCommentId
        if (!parentId) return acc
        if (!acc[parentId]) acc[parentId] = []
        acc[parentId].push(reply)
        return acc
      }, {})

      return comments.map((comment) => ({
        ...comment,
        replies: repliesByComment[comment.id] || [],
      }))
    } catch (replyError) {
      console.error('Get comment replies error:', replyError)
      return comments
    }
  } catch (error) {
    console.error('Get comments by post error:', error)
    return []
  }
}

/**
 * Delete comment
 */
export async function deleteComment(commentId) {
  try {
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId)

    if (error) throw error

    // Log activity
    await logActivity('delete_comment', 'comment', commentId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete comment error:', error)
    return { success: false, error: error.message }
  }
}

// Helper: Log activity
async function logActivity(action, targetType, targetId, details) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    await supabase
      .from('activity_logs')
      .insert({
        moderator_id: user.id,
        action,
        target_type: targetType,
        target_id: String(targetId),
        details
      })
  } catch (error) {
    console.error('Log activity error:', error)
  }
}


