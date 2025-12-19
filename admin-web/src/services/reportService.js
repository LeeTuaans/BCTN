import { supabase } from '../lib/supabase'
import { deleteStorageFile } from './storageService'
import { banUser } from './userService'
import { issueWarning as issueWarningService } from './warningService'

/**
 * Get all pending reports
 */
export async function getPendingReports(contentTypes = null) {
  try {
    let query = supabase
      .from('reports')
      .select(`
        *,
        reporter:users!reports_reporter_id_fkey(id, name, email, image)
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })

    if (contentTypes && contentTypes.length > 0) {
      query = query.in('content_type', contentTypes)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get pending reports error:', error)
    return []
  }
}

/**
 * Get all reports with filters
 */
export async function getAllReports({ status = null, contentTypes = null, reason = null } = {}) {
  try {
    let query = supabase
      .from('reports')
      .select(`
        *,
        reporter:users!reports_reporter_id_fkey(id, name, email, image),
        reviewer:users!reports_reviewed_by_fkey(id, name, email)
      `)
      .order('created_at', { ascending: false })

    if (status) {
      query = query.eq('status', status)
    }

    if (contentTypes && contentTypes.length > 0) {
      query = query.in('content_type', contentTypes)
    }

    if (reason) {
      query = query.eq('reason', reason)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get all reports error:', error)
    return []
  }
}

const createEmptyReportCounts = () => ({
  pending: 0,
  resolved: 0,
  rejected: 0,
  all: 0,
})

export async function getReportStatusCounts({ contentTypes = null, reason = null } = {}) {
  try {
    if (Array.isArray(contentTypes) && contentTypes.length === 0) {
      return createEmptyReportCounts()
    }

    const statuses = ['pending', 'resolved', 'rejected']
    const counts = createEmptyReportCounts()

    const buildQuery = () => {
      let query = supabase
        .from('reports')
        .select('*', { count: 'exact', head: true })

      if (contentTypes && contentTypes.length > 0) {
        query = query.in('content_type', contentTypes)
      }

      if (reason) {
        query = query.eq('reason', reason)
      }

      return query
    }

    const results = await Promise.all(statuses.map(async (status) => {
      const { count, error } = await buildQuery().eq('status', status)
      if (error) throw error
      return [status, count || 0]
    }))

    results.forEach(([status, count]) => {
      counts[status] = count
    })

    const { count: totalCount, error: totalError } = await buildQuery()
    if (totalError) throw totalError
    counts.all = totalCount || 0

    return counts
  } catch (error) {
    console.error('Get report status counts error:', error)
    return createEmptyReportCounts()
  }
}

/**
 * Resolve a report with optional moderation actions
 */
export async function resolveReport(reportId, resolutionNote, actions = {}, options = {}) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    const {
      allowedContentTypes = null,
      warningContentTypes = null,
      canBanUser = false,
    } = options

    if (!resolutionNote?.trim()) {
      return { success: false, error: 'Vui lòng nhập ghi chú xử lý.' }
    }

    const normalizedActions = {
      deleteContent: actions.deleteContent ?? true,
      issueWarning: actions.issueWarning ?? false,
      tempBan: actions.tempBan ?? false,
    }

    let banInfo = null

    const { data: report, error: reportError } = await supabase
      .from('reports')
      .select('*')
      .eq('id', reportId)
      .single()

    if (reportError) throw reportError

    if (allowedContentTypes && allowedContentTypes.length > 0 && !allowedContentTypes.includes(report.content_type)) {
      return { success: false, error: 'Bạn không có quyền xử lý loại báo cáo này.' }
    }

    const contentInfo = await fetchContentRecord(report.content_type, report.content_id)

    if (!contentInfo) {
      return { success: false, error: 'Không tìm thấy nội dung bị báo cáo.' }
    }

    const targetUserId = contentInfo.authorId

    if ((normalizedActions.issueWarning || normalizedActions.tempBan) && !targetUserId) {
      return { success: false, error: 'Không thể xác định người đăng nội dung.' }
    }

    if (normalizedActions.deleteContent) {
      const deleteResult = await deleteContentRecord(contentInfo, report)
      if (!deleteResult.success) {
        return deleteResult
      }
    }

    if (normalizedActions.issueWarning) {
      if (warningContentTypes && warningContentTypes.length > 0 && !warningContentTypes.includes(report.content_type)) {
        return { success: false, error: 'Bạn không có quyền gửi cảnh báo cho loại nội dung này.' }
      }

      await issueWarningService(
        targetUserId,
        report.content_type,
        report.content_id,
        report.reason,
        report.description || 'Vi phạm được báo cáo bởi người dùng',
        { allowedContentTypes: warningContentTypes }
      )
    }

    if (normalizedActions.tempBan) {
      if (!canBanUser) {
        return { success: false, error: 'Bạn không có quyền khóa tài khoản người dùng.' }
      }

      const duration = 7
      const banReason = `Báo cáo #${reportId}: ${resolutionNote}`
      const banResult = await banUser(targetUserId, banReason, duration)

      if (!banResult.success) {
        return banResult
      }

      banInfo = banResult.data || null
    }

    const { data, error } = await supabase
      .from('reports')
      .update({
        status: 'resolved',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        resolution_note: resolutionNote
      })
      .eq('id', reportId)
      .select()
      .single()

    if (error) throw error

    await logActivity('resolve_report', 'report', reportId, {
      content_type: report.content_type,
      content_id: report.content_id,
      actions: normalizedActions
    })

    const notificationPayload = {
      reportId,
      contentType: report.content_type,
      contentId: report.content_id,
      status: 'resolved',
      actions: normalizedActions,
      note: resolutionNote,
    }

    const notificationJobs = []

    if (targetUserId) {
      const hasBanAction = normalizedActions.tempBan
      const violatorPayload = {
        ...notificationPayload,
        audience: 'violator',
        type: hasBanAction ? 'report_ban' : 'report_resolved',
        banReason: banInfo?.ban_reason || null,
        banExpiresAt: banInfo?.ban_expires_at || null,
        banType: normalizedActions.tempBan ? 'temporary' : null,
      }

      notificationJobs.push(
        sendReportNotification({
          senderId: user.id,
          receiverId: targetUserId,
          title: hasBanAction ? 'Tài khoản của bạn đã bị khóa' : 'Nội dung của bạn đã bị xử lý',
          type: violatorPayload.type,
          payload: violatorPayload,
        })
      )
    }

    if (report.reporter_id) {
      const reporterPayload = {
        ...notificationPayload,
        audience: 'reporter',
        type: 'report_resolved',
      }
      notificationJobs.push(
        sendReportNotification({
          senderId: user.id,
          receiverId: report.reporter_id,
          title: 'Báo cáo của bạn đã được chấp thuận',
          type: reporterPayload.type,
          payload: reporterPayload,
        })
      )
    }

    await Promise.all(notificationJobs)

    return { success: true, data }
  } catch (error) {
    console.error('Resolve report error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Reject a report (report was invalid)
 */
export async function rejectReport(reportId, reason, options = {}) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    const { allowedContentTypes = null } = options

    const { data: report, error: fetchError } = await supabase
      .from('reports')
      .select('content_type, reporter_id, content_id')
      .eq('id', reportId)
      .single()

    if (fetchError) throw fetchError

    if (allowedContentTypes && allowedContentTypes.length > 0 && !allowedContentTypes.includes(report.content_type)) {
      return { success: false, error: 'Bạn không có quyền từ chối loại báo cáo này.' }
    }

    const { data, error } = await supabase
      .from('reports')
      .update({
        status: 'rejected',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        resolution_note: reason
      })
      .eq('id', reportId)
      .select()
      .single()

    if (error) throw error

    // Log activity
    await logActivity('reject_report', 'report', reportId, { reason })

    if (report.reporter_id) {
      await sendReportNotification({
        senderId: user.id,
        receiverId: report.reporter_id,
        title: 'Báo cáo của bạn đã bị từ chối',
        type: 'report_rejected',
        payload: {
          reportId,
          contentType: report.content_type,
          contentId: report.content_id,
          status: 'rejected',
          note: reason,
          audience: 'reporter',
          type: 'report_rejected',
        },
      })
    }

    return { success: true, data }
  } catch (error) {
    console.error('Reject report error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Fetch detailed content info for report modal
 */
export async function getReportContentDetails(report) {
  if (!report) return { exists: false }

  try {
    switch (report.content_type) {
      case 'post':
        return await fetchPostDetails(report)
      case 'comment':
        return await fetchCommentDetails(report)
      case 'question':
        return await fetchQuestionDetails(report)
      case 'answer':
        return await fetchAnswerDetails(report)
      case 'answer_comment':
        return await fetchAnswerCommentDetails(report)
      default:
        return { exists: false }
    }
  } catch (error) {
    console.error('getReportContentDetails error:', error)
    return { exists: false, error: error.message }
  }
}

async function fetchPostDetails(report) {
  const { data, error } = await supabase
    .from('posts')
    .select(`
      id,
      body,
      file,
      created_at,
      user:users!posts_userId_fkey(id, name, email, image, warning_count, is_banned, ban_expires_at, ban_reason)
    `)
    .eq('id', report.content_id)
    .maybeSingle()

  if (error) throw error

  if (!data) {
    return { exists: false }
  }

  return {
    exists: true,
    type: 'post',
    author: data.user || null,
    createdAt: data.created_at,
    text: data.body || '',
    file: data.file || null,
    context: null,
    metadata: report.metadata || null,
  }
}

async function fetchCommentDetails(report) {
  const { data, error } = await supabase
    .from('comments')
    .select(`
      id,
      text,
      created_at,
      postId,
      userId,
      user:userId(id, name, email, image, warning_count, is_banned, ban_expires_at, ban_reason),
      post:postId(id, body)
    `)
    .eq('id', report.content_id)
    .maybeSingle()

  if (error) throw error

  if (data) {
    const author = await getAuthorProfile(data.user, data.userId)

    return {
      exists: true,
      type: 'comment',
      author,
      createdAt: data.created_at,
      text: data.text || '',
      context: data.post ? {
        label: 'Thuộc bài viết',
        value: (data.post.body || '').slice(0, 180),
      } : null,
      metadata: report.metadata || null,
    }
  }

  const replyDetails = await fetchCommentReplyDetails(report)
  if (replyDetails.exists) {
    return replyDetails
  }

  return { exists: false }
}

async function fetchCommentReplyDetails(report) {
  const { data, error } = await supabase
    .from('commentReplies')
    .select(`
      id,
      text,
      created_at,
      parentCommentId,
      userId,
      user:userId(id, name, email, image, warning_count, is_banned, ban_expires_at, ban_reason),
      parent_comment:parentCommentId(
        id,
        text,
        postId,
        post:postId(id, body)
      )
    `)
    .eq('id', report.content_id)
    .maybeSingle()

  if (error) throw error

  if (!data) {
    return { exists: false }
  }

  let context = null
  if (data.parent_comment?.post) {
    context = {
      label: 'Thuộc bài viết',
      value: (data.parent_comment.post.body || '').slice(0, 180),
    }
  } else if (data.parent_comment) {
    context = {
      label: 'Thuộc bình luận',
      value: (data.parent_comment.text || '').slice(0, 180),
    }
  }

  const author = await getAuthorProfile(data.user, data.userId)

  return {
    exists: true,
    type: 'comment_reply',
    author,
    createdAt: data.created_at,
    text: data.text || '',
    context,
    metadata: report.metadata || null,
  }
}

async function fetchQuestionDetails(report) {
  const { data, error } = await supabase
    .from('forum_questions')
    .select(`
      id,
      title,
      body,
      file,
      status,
      created_at,
      tags,
      user:users!forum_questions_user_id_fkey(id, name, email, image, warning_count, is_banned, ban_expires_at, ban_reason),
      category:categories!forum_questions_category_id_fkey(id, name, color)
    `)
    .eq('id', report.content_id)
    .maybeSingle()

  if (error) throw error

  if (!data) {
    return { exists: false }
  }

  return {
    exists: true,
    type: 'question',
    author: data.user || null,
    createdAt: data.created_at,
    title: data.title,
    html: data.body,
    file: data.file || null,
    tags: data.tags || [],
    context: data.category ? {
      label: 'Danh mục',
      value: data.category.name,
      color: data.category.color,
    } : null,
    metadata: report.metadata || null,
  }
}

async function fetchAnswerDetails(report) {
  const { data, error } = await supabase
    .from('forum_answers')
    .select(`
      id,
      body,
      created_at,
      question_id,
      user:users!forum_answers_user_id_fkey(id, name, email, image, warning_count, is_banned, ban_expires_at, ban_reason),
      question:forum_questions!forum_answers_question_id_fkey(id, title)
    `)
    .eq('id', report.content_id)
    .maybeSingle()

  if (error) throw error

  if (!data) {
    return { exists: false }
  }

  return {
    exists: true,
    type: 'answer',
    author: data.user || null,
    createdAt: data.created_at,
    html: data.body,
    context: data.question ? {
      label: 'Thuộc câu hỏi',
      value: data.question.title,
    } : null,
    metadata: report.metadata || null,
  }
}

async function fetchAnswerCommentDetails(report) {
  const { data, error } = await supabase
    .from('answer_comments')
    .select(`
      id,
      body,
      created_at,
      user_id,
      user:users!answer_comments_user_id_fkey(id, name, email, image, warning_count, is_banned, ban_expires_at, ban_reason),
      answer:forum_answers!answer_comments_answer_id_fkey(
        id,
        body,
        question:forum_questions!forum_answers_question_id_fkey(id, title)
      )
    `)
    .eq('id', report.content_id)
    .maybeSingle()

  if (error) throw error

  if (!data) {
    return { exists: false }
  }

  let context = null
  if (data.answer?.question) {
    context = {
      label: 'Thuộc câu hỏi',
      value: data.answer.question.title,
    }
  }

  const author = await getAuthorProfile(data.user, data.user_id)

  return {
    exists: true,
    type: 'answer_comment',
    author,
    createdAt: data.created_at,
    text: data.body || '',
    context,
    metadata: report.metadata || null,
  }
}

async function getAuthorProfile(userRow, fallbackId) {
  if (userRow) {
    return userRow
  }

  if (!fallbackId) {
    return null
  }

  try {
    const { data } = await supabase
      .from('users')
      .select('id, name, email, image, warning_count, is_banned, ban_reason, ban_expires_at')
      .eq('id', fallbackId)
      .maybeSingle()

    return data || null
  } catch (error) {
    console.error('getAuthorProfile error:', error)
    return null
  }
}

async function fetchContentRecord(contentType, contentId) {
  try {
    switch (contentType) {
      case 'post':
        return await fetchRecordWithUser('posts', 'userId', contentId, ['file'])
      case 'comment': {
        const comment = await fetchRecordWithUser('comments', 'userId', contentId)
        if (comment) return comment
        return await fetchRecordWithUser('commentReplies', 'userId', contentId)
      }
      case 'question':
        return await fetchRecordWithUser('forum_questions', 'user_id', contentId, ['file'])
      case 'answer':
        return await fetchRecordWithUser('forum_answers', 'user_id', contentId)
      case 'answer_comment':
        return await fetchRecordWithUser('answer_comments', 'user_id', contentId)
      default:
        return null
    }
  } catch (error) {
    console.error('fetchContentRecord error:', error)
    return null
  }
}

async function fetchRecordWithUser(tableName, userField, contentId, extraColumns = []) {
  const columns = ['id', userField, ...extraColumns].join(', ')
  const { data, error } = await supabase
    .from(tableName)
    .select(columns)
    .eq('id', contentId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  return {
    tableName,
    contentId,
    authorId: data[userField],
    file: data.file || null,
  }
}

async function deleteContentRecord(contentInfo, originalReport = null) {
  try {
    if (!contentInfo?.tableName) {
      return { success: false, error: 'Không xác định được bảng nội dung.' }
    }

    // Auto-resolve cascade reports before deleting
    await autoresolveCascadeReports(contentInfo, originalReport)

    // Delete attached file in storage if exists
    if (contentInfo.file) {
      try {
        await deleteStorageFile(contentInfo.file)
      } catch (fileErr) {
        console.error('deleteContentRecord storage warning:', fileErr)
      }
    }

    const { error } = await supabase
      .from(contentInfo.tableName)
      .delete()
      .eq('id', contentInfo.contentId)

    if (error) throw error

    return { success: true }
  } catch (error) {
    console.error('deleteContentRecord error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Auto-resolve cascade reports when parent content is deleted
 * Example: When deleting a post, auto-resolve reports for its comments and replies
 */
async function autoresolveCascadeReports(contentInfo, originalReport = null) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    const contentIdsToResolve = []

    // If deleting a post, find all comments and replies belonging to it
    if (contentInfo.tableName === 'posts') {
      const postId = contentInfo.contentId

      // Get all comments of this post
      const { data: comments } = await supabase
        .from('comments')
        .select('id')
        .eq('postId', postId)

      const commentIds = comments?.map(c => c.id) || []

      // Add comment content_ids to resolve
      commentIds.forEach(id => {
        contentIdsToResolve.push({ content_type: 'comment', content_id: id })
      })

      // Get all replies of these comments
      if (commentIds.length > 0) {
        const { data: replies } = await supabase
          .from('commentReplies')
          .select('id')
          .in('parentCommentId', commentIds)

        const replyIds = replies?.map(r => r.id) || []
        replyIds.forEach(id => {
          contentIdsToResolve.push({ content_type: 'comment', content_id: id })
        })
      }
    }

    // If deleting a comment, find all replies belonging to it
    if (contentInfo.tableName === 'comments') {
      const commentId = contentInfo.contentId

      const { data: replies } = await supabase
        .from('commentReplies')
        .select('id')
        .eq('parentCommentId', commentId)

      const replyIds = replies?.map(r => r.id) || []
      replyIds.forEach(id => {
        contentIdsToResolve.push({ content_type: 'comment', content_id: id })
      })
    }

    // If deleting a question, find all answers and answer_comments
    if (contentInfo.tableName === 'forum_questions') {
      const questionId = contentInfo.contentId

      const { data: answers } = await supabase
        .from('forum_answers')
        .select('id')
        .eq('question_id', questionId)

      const answerIds = answers?.map(a => a.id) || []

      answerIds.forEach(id => {
        contentIdsToResolve.push({ content_type: 'answer', content_id: id })
      })

      if (answerIds.length > 0) {
        const { data: answerComments } = await supabase
          .from('answer_comments')
          .select('id')
          .in('answer_id', answerIds)

        const answerCommentIds = answerComments?.map(ac => ac.id) || []
        answerCommentIds.forEach(id => {
          contentIdsToResolve.push({ content_type: 'answer_comment', content_id: id })
        })
      }
    }

    // If deleting an answer, find all answer_comments
    if (contentInfo.tableName === 'forum_answers') {
      const answerId = contentInfo.contentId

      const { data: answerComments } = await supabase
        .from('answer_comments')
        .select('id')
        .eq('answer_id', answerId)

      const answerCommentIds = answerComments?.map(ac => ac.id) || []
      answerCommentIds.forEach(id => {
        contentIdsToResolve.push({ content_type: 'answer_comment', content_id: id })
      })
    }

    if (contentIdsToResolve.length === 0) {
      return
    }

    // Find all pending reports for these content items
    const orConditions = contentIdsToResolve.map(
      item => `and(content_type.eq.${item.content_type},content_id.eq.${item.content_id})`
    ).join(',')

    const { data: cascadeReports } = await supabase
      .from('reports')
      .select('id, content_type, content_id, reporter_id')
      .eq('status', 'pending')
      .or(orConditions)

    if (!cascadeReports || cascadeReports.length === 0) {
      return
    }

    // Auto-resolve these reports
    const cascadeReportIds = cascadeReports.map(r => r.id)
    const parentContentType = contentInfo.tableName === 'posts' ? 'bài viết' :
                              contentInfo.tableName === 'comments' ? 'bình luận' :
                              contentInfo.tableName === 'forum_questions' ? 'câu hỏi' :
                              contentInfo.tableName === 'forum_answers' ? 'câu trả lời' : 'nội dung'

    const autoResolutionNote = `Tự động xử lý: Nội dung đã bị xóa do ${parentContentType} gốc bị xóa khi xử lý báo cáo #${originalReport?.id || 'N/A'}`

    const { error: updateError } = await supabase
      .from('reports')
      .update({
        status: 'resolved',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        resolution_note: autoResolutionNote
      })
      .in('id', cascadeReportIds)

    if (updateError) {
      console.error('Auto-resolve cascade reports error:', updateError)
      return
    }

    // Log activity for each auto-resolved report
    for (const report of cascadeReports) {
      await logActivity('auto_resolve_cascade_report', 'report', report.id, {
        parent_report_id: originalReport?.id,
        content_type: report.content_type,
        content_id: report.content_id,
        reason: 'parent_content_deleted'
      })

      // Notify reporter about auto-resolution
      if (report.reporter_id) {
        await sendReportNotification({
          senderId: user.id,
          receiverId: report.reporter_id,
          title: 'Báo cáo của bạn đã được tự động xử lý',
          type: 'report_auto_resolved',
          payload: {
            reportId: report.id,
            contentType: report.content_type,
            contentId: report.content_id,
            status: 'resolved',
            note: autoResolutionNote,
            audience: 'reporter',
            type: 'report_auto_resolved',
            autoResolved: true,
          },
        })
      }
    }
  } catch (error) {
    console.error('autoresolveCascadeReports error:', error)
    // Don't throw - this is a best-effort operation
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

async function sendReportNotification({ senderId, receiverId, title, payload = {}, type = null }) {
  if (!receiverId) return

  try {
    await supabase
      .from('notifications')
      .insert({
        senderId,
        receiverId,
        title,
        type: type || payload?.type || null,
        data: JSON.stringify(payload),
      })
  } catch (error) {
    console.error('sendReportNotification error:', error)
  }
}

export async function getUserReports({ status = null, reason = null } = {}) {
  try {
    let query = supabase
      .from('user_reports')
      .select(`
        *,
        reporter:users!user_reports_reporter_id_fkey(id, name, email, image),
        reported_user:users!user_reports_reported_user_id_fkey(id, name, email, image),
        reviewer:users!user_reports_reviewed_by_fkey(id, name, email)
      `)
      .order('created_at', { ascending: false })

    if (status) {
      query = query.eq('status', status)
    }

    if (reason) {
      query = query.eq('reason', reason)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get user reports error:', error)
    return []
  }
}

export async function getUserReportStatusCounts({ reason = null } = {}) {
  try {
    const statuses = ['pending', 'resolved', 'rejected']
    const counts = createEmptyReportCounts()

    const buildQuery = () => {
      let query = supabase
        .from('user_reports')
        .select('*', { count: 'exact', head: true })

      if (reason) {
        query = query.eq('reason', reason)
      }

      return query
    }

    const results = await Promise.all(statuses.map(async (status) => {
      const { count, error } = await buildQuery().eq('status', status)
      if (error) throw error
      return [status, count || 0]
    }))

    results.forEach(([status, count]) => {
      counts[status] = count
    })

    const { count: totalCount, error: totalError } = await buildQuery()
    if (totalError) throw totalError
    counts.all = totalCount || 0

    return counts
  } catch (error) {
    console.error('Get user report status counts error:', error)
    return createEmptyReportCounts()
  }
}

export async function resolveUserReport(reportId, resolutionNote, actions = {}, options = {}) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    const { canBanUser = false } = options

    if (!resolutionNote?.trim()) {
      return { success: false, error: 'Vui lòng nhập ghi chú xử lý.' }
    }

    const normalizedActions = {
      tempBan: actions.tempBan ?? false,
    }

    let banInfo = null

    const { data: report, error: reportError } = await supabase
      .from('user_reports')
      .select('*')
      .eq('id', reportId)
      .single()

    if (reportError) throw reportError

    const targetUserId = report.reported_user_id

    if (normalizedActions.tempBan && !canBanUser) {
      return { success: false, error: 'Bạn không có quyền khóa tài khoản người dùng.' }
    }

    if (normalizedActions.tempBan) {
      const duration = 7
      const banReason = `Báo cáo người dùng #${reportId}: ${resolutionNote}`
      const banResult = await banUser(targetUserId, banReason, duration)
      if (!banResult.success) {
        return banResult
      }

      banInfo = banResult.data || null
    }

    const { data, error } = await supabase
      .from('user_reports')
      .update({
        status: 'resolved',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        resolution_note: resolutionNote,
      })
      .eq('id', reportId)
      .select()
      .single()

    if (error) throw error

    await logActivity('resolve_user_report', 'user_report', reportId, {
      reported_user_id: targetUserId,
      actions: normalizedActions,
    })

    const hasBanAction = normalizedActions.tempBan

    if (targetUserId && hasBanAction) {
      const banPayload = {
        reportType: 'user',
        reportId,
        targetUserId,
        status: 'resolved',
        note: resolutionNote,
        type: 'report_ban',
        banReason: banInfo?.ban_reason || null,
        banExpiresAt: banInfo?.ban_expires_at || null,
        banType: 'temporary',
      }

      await sendReportNotification({
        senderId: user.id,
        receiverId: targetUserId,
        title: 'Tài khoản của bạn đã bị khóa tạm thời',
        type: banPayload.type,
        payload: banPayload,
      })
    }

    if (report.reporter_id) {
      const reporterPayload = {
        reportType: 'user',
        reportId,
        targetUserId,
        status: 'resolved',
        note: resolutionNote,
        type: 'report_resolved',
      }

      await sendReportNotification({
        senderId: user.id,
        receiverId: report.reporter_id,
        title: 'Báo cáo người dùng đã được chấp thuận',
        type: reporterPayload.type,
        payload: reporterPayload,
      })
    }

    return { success: true, data }
  } catch (error) {
    console.error('Resolve user report error:', error)
    return { success: false, error: error.message }
  }
}

export async function rejectUserReport(reportId, reason) {
  try {
    if (!reason?.trim()) {
      return { success: false, error: 'Vui lòng nhập lý do từ chối.' }
    }

    const { data: { user } } = await supabase.auth.getUser()

    const { data: report, error: fetchError } = await supabase
      .from('user_reports')
      .select('reporter_id, reported_user_id')
      .eq('id', reportId)
      .single()

    if (fetchError) throw fetchError

    const { data, error } = await supabase
      .from('user_reports')
      .update({
        status: 'rejected',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        resolution_note: reason,
      })
      .eq('id', reportId)
      .select()
      .single()

    if (error) throw error

    await logActivity('reject_user_report', 'user_report', reportId, { reason })

    if (report.reporter_id) {
      await sendReportNotification({
        senderId: user.id,
        receiverId: report.reporter_id,
        title: 'Báo cáo người dùng đã bị từ chối',
        type: 'report_rejected',
        payload: {
          reportType: 'user',
          reportId,
          targetUserId: report.reported_user_id,
          status: 'rejected',
          note: reason,
          type: 'report_rejected',
        },
      })
    }

    return { success: true, data }
  } catch (error) {
    console.error('Reject user report error:', error)
    return { success: false, error: error.message }
  }
}