import { supabase } from '../lib/supabase'

const CONTENT_TYPE_OVERRIDES = {
  comment_reply: 'comment',
}

const normalizeContentType = (type) => CONTENT_TYPE_OVERRIDES[type] || type

/**
 * Issue a warning to a user
 */
export async function issueWarning(userId, contentType, contentId, reason, description = '', options = {}) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    const { allowedContentTypes = null } = options
    const normalizedContentType = normalizeContentType(contentType)

    if (allowedContentTypes && allowedContentTypes.length > 0 && !allowedContentTypes.includes(contentType)) {
      return { success: false, error: 'Bạn không có quyền gửi cảnh báo cho loại nội dung này.' }
    }

    // Kiểm tra user có đang bị ban hay không
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('warning_count, is_banned')
      .eq('id', userId)
      .single()

    if (userError) throw userError

    // Nếu user đang bị ban thì không thể gửi cảnh báo
    if (userData.is_banned) {
      return { 
        success: false, 
        error: 'Không thể gửi cảnh báo cho người dùng đang bị khóa tài khoản.' 
      }
    }
    
    // 1. Insert warning record
    const { data: warning, error: warningError } = await supabase
      .from('warnings')
      .insert({
        user_id: userId,
        moderator_id: user.id,
        content_type: normalizedContentType,
        content_id: contentId,
        reason,
        description,
      })
      .select()
      .single()

    if (warningError) throw warningError

    // 2. Update user warning count
    const newWarningCount = (userData.warning_count || 0) + 1

    // 3. Check if should auto-ban (5 warnings)
    const shouldBan = newWarningCount >= 5
    let banExpiresAt = null

    if (shouldBan) {
      // Auto-ban for 7 days
      banExpiresAt = new Date()
      banExpiresAt.setDate(banExpiresAt.getDate() + 7)

      await supabase
        .from('users')
        .update({
          warning_count: newWarningCount,
          last_warning_at: new Date().toISOString(),
          is_banned: true,
          banned_at: new Date().toISOString(),
          banned_by: user.id, // Lưu ID người ban (moderator)
          ban_reason: `Tích lũy ${newWarningCount} cảnh báo`,
          ban_expires_at: banExpiresAt.toISOString(),
        })
        .eq('id', userId)

      // Log ban action
      await logActivity('auto_ban_user', 'user', userId, {
        reason: 'Tích lũy 5 cảnh báo',
        warning_count: newWarningCount,
        duration_days: 7,
      })
    } else {
      // Just update warning count
      await supabase
        .from('users')
        .update({
          warning_count: newWarningCount,
          last_warning_at: new Date().toISOString(),
        })
        .eq('id', userId)
    }

    // 4. Log warning action
    await logActivity('issue_warning', contentType, contentId, {
      user_id: userId,
      reason,
      warning_count: newWarningCount,
      auto_banned: shouldBan,
    })

    // // 5. Notify user about the warning
    // const notificationTitle = shouldBan
    //   ? 'Tài khoản của bạn đã bị khóa tạm thời'
    //   : 'Bạn đã nhận một cảnh báo mới'

    // await sendWarningNotification({
    //   senderId: user.id,
    //   receiverId: userId,
    //   title: notificationTitle,
    //   payload: {
    //     type: shouldBan ? 'warning_auto_ban' : 'warning_issued',
    //     warningId: warning.id,
    //     warningCount: newWarningCount,
    //     autoBanned: shouldBan,
    //     reason,
    //     description,
    //     contentType,
    //     contentId,
    //     issuedAt: warning.created_at,
    //     banExpiresAt: banExpiresAt ? banExpiresAt.toISOString() : null,
    //   },
    // })
     if (!shouldBan) {
      const notificationTitle = 'Bạn đã nhận một cảnh báo mới'

      await sendWarningNotification({
        senderId: user.id,
        receiverId: userId,
        title: notificationTitle,
        payload: {
          type: 'warning_issued',  //  KHÔNG PHẢI ban type
          warningId: warning.id,
          warningCount: newWarningCount,
          autoBanned: false,
          reason,
          description,
          contentType,
          contentId,
          issuedAt: warning.created_at,
        },
      })
    }
    return {
      success: true,
      warning,
      autoBanned: shouldBan,
      newWarningCount,
    }
  } catch (error) {
    console.error('Issue warning error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get warnings for a user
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
 * Get all warnings (admin only)
 */
export async function getAllWarnings(limit = 100) {
  try {
    const { data, error } = await supabase
      .from('warnings')
      .select(`
        *,
        user:users!warnings_user_id_fkey(id, name, email, image),
        moderator:users!warnings_moderator_id_fkey(id, name, email)
      `)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get all warnings error:', error)
    return []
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
        details,
      })
  } catch (error) {
    console.error('Log activity error:', error)
  }
}

async function sendWarningNotification({ 
  senderId, 
  receiverId, 
  title, 
  payload 
}) {
  if (!receiverId) return

  try {
    await supabase
      .from('notifications')
      .insert({
        senderId,
        receiverId,
        title,
        type: payload?.type || null,  // ✅ Lưu type
        data: JSON.stringify(payload),
      })
  } catch (error) {
    console.error('sendWarningNotification error:', error)
  }
}
