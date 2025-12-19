import { supabase } from '../lib/supabase'
import { deleteStorageFile } from './storageService'

/**
 * Get all users
 */
export async function getAllUsers() {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get users error:', error)
    return []
  }
}

/**
 * Get user by ID
 */
export async function getUserById(userId) {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single()

    if (error) throw error
    return data
  } catch (error) {
    console.error('Get user error:', error)
    return null
  }
}

/**
 * Ban user
 */
export async function banUser(userId, reason, durationDays = 7) {
  try {
    const now = new Date()
    let banExpiresAt = null
    const { data: { user: moderator } } = await supabase.auth.getUser()
    const moderatorId = moderator?.id || null

    if (typeof durationDays === 'number' && durationDays > 0) {
      banExpiresAt = new Date(now)
      banExpiresAt.setDate(banExpiresAt.getDate() + durationDays)
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        is_banned: true,
        banned_at: now.toISOString(),
        banned_by: moderatorId,
        ban_reason: reason,
        ban_expires_at: banExpiresAt ? banExpiresAt.toISOString() : null
      })
      .eq('id', userId)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('ban_user', 'user', userId, {
      reason,
      duration_days: durationDays,
      expires_at: banExpiresAt ? banExpiresAt.toISOString() : null,
    })


    return { success: true, data }
  } catch (error) {
    console.error('Ban user error:', error)
    return { success: false, error: error.message }
  }
}


/**
 * Unban user
 */
export async function unbanUser(userId) {
  try {
    const { data, error } = await supabase
      .from('users')
      .update({
        is_banned: false,
        banned_at: null,
        banned_by: null,
        ban_reason: null,
        ban_expires_at: null,
        warning_count: 0,
        last_warning_at: null
      })
      .eq('id', userId)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('unban_user', 'user', userId, {})

    return { success: true, data }
  } catch (error) {
    console.error('Unban user error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Update user role
 */
export async function updateUserRole(userId, role) {
  try {
    const { data, error } = await supabase
      .from('users')
      .update({ role })
      .eq('id', userId)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('change_role', 'user', userId, { new_role: role })

    return { success: true, data }
  } catch (error) {
    console.error('Update role error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get user warnings
 */
export async function getUserWarnings(userId) {
  try {
    const { data, error } = await supabase
      .from('warnings')
      .select(`
        *,
        moderator:users!warnings_moderator_id_fkey(id, name, email)
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get warnings error:', error)
    return []
  }
}

/**
 * Get user activity stats
 */
export async function getUserActivityStats(userId) {
  try {
    // Get posts count
    const { count: postsCount } = await supabase
      .from('posts')
      .select('*', { count: 'exact', head: true })
      .eq('userId', userId)

    // Get questions count
    const { count: questionsCount } = await supabase
      .from('forum_questions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)

    // Get answers count
    const { count: answersCount } = await supabase
      .from('forum_answers')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)

    return {
      postsCount: postsCount || 0,
      questionsCount: questionsCount || 0,
      answersCount: answersCount || 0,
    }
  } catch (error) {
    console.error('Get stats error:', error)
    return {
      postsCount: 0,
      questionsCount: 0,
      answersCount: 0,
    }
  }
}

/**
 * Update user info
 */
export async function updateUser(userId, updates) {
  try {
    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select()
      .single()

    if (error) throw error
    
    await logActivity('update_user', 'user', userId, { updates })
    
    return { success: true, data }
  } catch (error) {
    console.error('Update user error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Create new user (using signUp - requires email confirmation disabled)
 * 
 * NOTE: This method creates users via signUp instead of Admin API.
 * To use Admin API, you need to:
 * 1. Get service_role key from Supabase Dashboard
 * 2. Create a separate supabase client with service_role key
 * 3. Never expose service_role key to frontend (use backend API instead)
 */
// export async function createUser(userData) {
//   try {
//     const normalizeEmail = (value = "") =>
//       String(value)
//         .normalize("NFKC")
//         // .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
//         .replace(/[\s\u00A0\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\u2060]/g, "")
//         .toLowerCase();

//     const email = normalizeEmail(userData.email);

//     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
//       throw new Error(`Invalid email after normalize: "${email}"`);
//     }


//     // Create auth user with metadata
//     const { data: authData, error: authError } = await supabase.auth.signUp({
//       email: email,
//       password: userData.password,
//       options: {
//         data: {
//           name: userData.name,
//           role: userData.role || 'user', //  Lưu role vào metadata
//         },
//         emailRedirectTo: undefined
//       }
//     })

//     if (authError) throw authError
    
//     if (!authData.user) {
//       throw new Error('User creation failed')
//     }

//     // Wait for trigger
//     await new Promise(resolve => setTimeout(resolve, 1000))

//     // Update database
//     const { error: updateError } = await supabase
//       .from('users')
//       .update({
//         name: userData.name,
//         role: userData.role || 'user',
//         phoneNumber: userData.phoneNumber || null,
//         address: userData.address || null,
//         bio: userData.bio || null
//       })
//       .eq('id', authData.user.id)

//     if (updateError) {
//       console.warn('Update user profile warning:', updateError)
//     }

//     await logActivity('create_user', 'user', authData.user.id, {
//       email: userData.email,
//       role: userData.role
//     })

//     return { success: true, data: authData.user }
//   } catch (error) {
//     console.error('Create user error:', error)
//     return { success: false, error: error.message }
//   }
// }
export async function createUser(userData) {
  try {
    const { data, error } = await supabase.functions.invoke(
      'admin-create-user',
      {
        body: {
          email: userData.email,
          password: userData.password,
          name: userData.name,
          role: userData.role || 'user',
          phoneNumber: userData.phoneNumber || null,
          address: userData.address || null,
          bio: userData.bio || null,
        },
      }
    )

    if (error) throw error

    return { success: true, data: data.user }
  } catch (error) {
    console.error('Create user error:', error)
    return { success: false, error: error.message }
  }
}


/**
 * Delete user (Hard delete - xóa toàn bộ dữ liệu)
 * Xóa user và tất cả dữ liệu liên quan từ database
 */
export async function deleteUser(userId) {
  try {
    // Get moderator info for logging
    const { data: { user: moderator } } = await supabase.auth.getUser()
    const moderatorId = moderator?.id || null

    // Cleanup user-owned content to satisfy FK constraints and remove media
    await deleteUserContent(userId)

    // Delete user avatar/cover if stored
    try {
      const { data: userRow } = await supabase
        .from('users')
        .select('image, "coverImage"')
        .eq('id', userId)
        .maybeSingle()
      if (userRow?.image) await deleteStorageFile(userRow.image)
      if (userRow?.coverImage) await deleteStorageFile(userRow.coverImage)
    } catch (fileErr) {
      console.error('Delete user file warning:', fileErr)
    }

    // Log activity before deletion
    await logActivity('delete_user', 'user', userId, {
      type: 'hard_delete',
      note: 'User permanently deleted by admin',
      deleted_by: moderatorId
    })

    // Hard delete: Remove user from database
    // Database CASCADE will handle deletion of related data
    const { error } = await supabase
      .from('users')
      .delete()
      .eq('id', userId)

    if (error) {
      console.error('Delete user error:', error)
      throw error
    }

    return { success: true, message: 'User deleted successfully' }
  } catch (error) {
    console.error('Delete user error:', error)
    return { success: false, error: error.message }
  }
}

// Delete posts/comments/etc owned by user to avoid FK violations
async function deleteUserContent(userId) {
  try {
    // Posts with media
    const { data: posts } = await supabase
      .from('posts')
      .select('id, file')
      .eq('userId', userId)

    if (posts?.length) {
      for (const post of posts) {
        if (post.file) {
          await deleteStorageFile(post.file)
        }
      }
      await supabase.from('posts').delete().in('id', posts.map(p => p.id))
    }

    // Comments and replies by user
    await supabase.from('commentReplies').delete().eq('userId', userId)
    await supabase.from('comments').delete().eq('userId', userId)

    // Forum questions/answers (remove files if any)
    const { data: questions } = await supabase
      .from('forum_questions')
      .select('id, file')
      .eq('user_id', userId)
    if (questions?.length) {
      for (const q of questions) {
        if (q.file) await deleteStorageFile(q.file)
      }
      await supabase.from('forum_questions').delete().in('id', questions.map(q => q.id))
    }

    const { data: answers } = await supabase
      .from('forum_answers')
      .select('id')
      .eq('user_id', userId)
    if (answers?.length) {
      await supabase.from('forum_answers').delete().in('id', answers.map(a => a.id))
    }

    await supabase.from('answer_comments').delete().eq('user_id', userId)

    // Notifications or friendships could remain if not FK constrained; skip for now
  } catch (err) {
    console.error('deleteUserContent warning:', err)
  }
}

// Helper: Log activity
async function logActivity(action, targetType, targetId, details) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) return
    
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

// async function sendBanNotification({ 
//   receiverId, 
//   moderatorId, 
//   reason, 
//   banExpiresAt, 
//   durationDays 
// }) {
//   if (!receiverId) return

//   try {
//     const isPermanent = !(typeof durationDays === 'number' && durationDays > 0)
//     const notifType = isPermanent ? 'manual_ban' : 'manual_temp_ban'
    
//     const payload = {
//       type: notifType,
//       banReason: reason,
//       banExpiresAt,
//       durationDays: isPermanent ? null : durationDays,
//     }

//     await supabase
//       .from('notifications')
//       .insert({
//         senderId: moderatorId,
//         receiverId,
//         title: isPermanent
//           ? 'Tài khoản của bạn đã bị khóa vĩnh viễn'
//           : `Tài khoản của bạn đã bị khóa ${durationDays} ngày`,
//         type: notifType,     // Lưu vào column type
//         data: JSON.stringify(payload),
//       })
//   } catch (error) {
//     console.error('sendBanNotification error:', error)
//   }
// }
