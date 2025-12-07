import { supabase } from '../lib/supabase'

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
export async function createUser(userData) {
  try {
    // Create auth user with metadata
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: userData.email,
      password: userData.password,
      options: {
        data: {
          name: userData.name,
          role: userData.role || 'user', // ✅ Lưu role vào metadata
        },
        emailRedirectTo: undefined
      }
    })

    if (authError) throw authError
    
    if (!authData.user) {
      throw new Error('User creation failed')
    }

    // Wait for trigger
    await new Promise(resolve => setTimeout(resolve, 1000))

    // Update database
    const { error: updateError } = await supabase
      .from('users')
      .update({
        name: userData.name,
        role: userData.role || 'user',
        phoneNumber: userData.phoneNumber || null,
        address: userData.address || null,
        bio: userData.bio || null
      })
      .eq('id', authData.user.id)

    if (updateError) {
      console.warn('Update user profile warning:', updateError)
    }

    await logActivity('create_user', 'user', authData.user.id, {
      email: userData.email,
      role: userData.role
    })

    return { success: true, data: authData.user }
  } catch (error) {
    console.error('Create user error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Delete user (Soft delete - just ban permanently)
 * 
 * NOTE: Hard delete requires Admin API with service_role key.
 * This function does a soft delete by banning the user permanently.
 * 
 * To implement hard delete:
 * 1. Create a backend API endpoint with service_role key
 * 2. Call supabase.auth.admin.deleteUser() from backend
 * 3. Frontend calls your backend API
 */
export async function deleteUser(userId) {
  try {
    // Lấy moderator ID
    const { data: { user: moderator } } = await supabase.auth.getUser()
    const moderatorId = moderator?.id || null
    
    // Soft delete: Ban user permanently and mark as deleted
    const { data, error } = await supabase
      .from('users')
      .update({
        is_banned: true,
        banned_at: new Date().toISOString(),
        banned_by: moderatorId, // Lưu ID người xóa
        ban_reason: 'Account deleted by admin',
        ban_expires_at: null, // Permanent ban
        deleted_at: new Date().toISOString() // Add this column if needed
      })
      .eq('id', userId)
      .select()
      .single()

    if (error) {
      console.error('Delete user error details:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      });
      throw error;
    }

    await logActivity('delete_user', 'user', userId, {
      type: 'soft_delete',
      note: 'User soft deleted (permanently banned)'
    })

    return { success: true, data }
  } catch (error) {
    console.error('Delete user error:', error)
    return { success: false, error: error.message }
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
