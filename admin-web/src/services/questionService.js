import { supabase } from '../lib/supabase'
import { generateAndSaveQuestionEmbedding } from './embeddingService'

/**
 * Get all questions với filters
 */
export async function getAllQuestions(status = null) {
  try {
    let query = supabase
      .from('forum_questions')
      .select(`
        *,
        user:users!forum_questions_user_id_fkey(id, name, email, image),
        category:categories!forum_questions_category_id_fkey(id, name, color),
        moderator:users!forum_questions_moderated_by_fkey(id, name, email)
      `)
      .order('created_at', { ascending: false })

    if (status) {
      query = query.eq('status', status)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get questions error:', error)
    return []
  }
}

const createEmptyQuestionCounts = () => ({
  pending: 0,
  approved: 0,
  rejected: 0,
  all: 0,
})

export async function getQuestionStatusCounts() {
  try {
    const statuses = ['pending', 'approved', 'rejected']
    const counts = createEmptyQuestionCounts()

    const buildQuery = () => (
      supabase
        .from('forum_questions')
        .select('*', { count: 'exact', head: true })
    )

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
    console.error('Get question status counts error:', error)
    return createEmptyQuestionCounts()
  }
}

/**
 * Get pending questions (chờ duyệt)
 */
export async function getPendingQuestions() {
  return getAllQuestions('pending')
}

/**
 * Get question by ID
 */
export async function getQuestionById(questionId) {
  try {
    const { data, error } = await supabase
      .from('forum_questions')
      .select(`
        *,
        user:users!forum_questions_user_id_fkey(id, name, email, image),
        category:categories!forum_questions_category_id_fkey(id, name, color),
        moderator:users!forum_questions_moderated_by_fkey(id, name, email, image)
      `)
      .eq('id', questionId)
      .single()

    if (error) throw error
    return data
  } catch (error) {
    console.error('Get question error:', error)
    return null
  }
}

/**
 * Approve question
 */
export async function approveQuestion(questionId) {
  try {
    const { data: { user } } = await supabase.auth.getUser()

    const { data, error } = await supabase
      .from('forum_questions')
      .update({
        status: 'approved',
        moderated_by: user.id,
        moderated_at: new Date().toISOString()
      })
      .eq('id', questionId)
      .select('id, user_id, title, status, rejection_reason')

    if (error) throw error

    if (!data || data.length === 0) {
      throw new Error('Không thể duyệt câu hỏi. Có thể bạn không có quyền hoặc câu hỏi đã được xử lý.')
    }

    const updatedQuestion = data[0]

    // Generate AI embedding for approved question (background task via Edge Function)
    generateAndSaveQuestionEmbedding(questionId).catch(err => {
      console.error('Error generating embedding:', err)
    })

    // Log activity
    await logActivity('approve_question', 'question', questionId, {})

    await sendQuestionNotification({
      senderId: user.id,
      receiverId: updatedQuestion.user_id,
      title: 'Câu hỏi của bạn đã được chấp nhận',
      payload: {
        type: 'question_approved',
        questionId: updatedQuestion.id,
        questionTitle: updatedQuestion.title,
      }
    })

    return { success: true, data: updatedQuestion }
  } catch (error) {
    console.error('Approve question error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Reject question
 */
export async function rejectQuestion(questionId, reason) {
  try {
    const { data: { user } } = await supabase.auth.getUser()

    const { data, error } = await supabase
      .from('forum_questions')
      .update({
        status: 'rejected',
        moderated_by: user.id,
        moderated_at: new Date().toISOString(),
        rejection_reason: reason
      })
      .eq('id', questionId)
      .select('id, user_id, title, status, rejection_reason')

    if (error) throw error

    if (!data || data.length === 0) {
      throw new Error('Không thể từ chối câu hỏi. Có thể bạn không có quyền hoặc câu hỏi đã được xử lý.')
    }

    const updatedQuestion = data[0]

    // Log activity
    await logActivity('reject_question', 'question', questionId, { reason })

    await sendQuestionNotification({
      senderId: user.id,
      receiverId: updatedQuestion.user_id,
      title: 'Câu hỏi của bạn đã bị từ chối',
      payload: {
        type: 'question_rejected',
        questionId: updatedQuestion.id,
        questionTitle: updatedQuestion.title,
        rejectionReason: reason,
      }
    })

    return { success: true, data: updatedQuestion }
  } catch (error) {
    console.error('Reject question error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Delete question
 */
export async function deleteQuestion(questionId) {
  try {
    // Fetch question to get file path (if exists)
    const { data: question, error: fetchError } = await supabase
      .from('forum_questions')
      .select('file')
      .eq('id', questionId)
      .single()

    if (fetchError) {
      console.error('Fetch question error:', fetchError)
      throw new Error('Không tìm thấy câu hỏi')
    }

    // Delete file from Storage if exists
    if (question?.file) {
      const { error: storageError } = await supabase.storage
        .from('uploads')
        .remove([question.file])

      if (storageError) {
        console.error('Delete file from storage error:', storageError)
        // Continue with question deletion even if file deletion fails
      }
    }

    // Delete question from database
    const { error } = await supabase
      .from('forum_questions')
      .delete()
      .eq('id', questionId)

    if (error) throw error

    // Log activity
    await logActivity('delete_question', 'question', questionId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete question error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Get answers for a question with comments
 */
export async function getQuestionAnswers(questionId) {
  try {
    const { data, error } = await supabase
      .from('forum_answers')
      .select(`
        *,
        user:users!forum_answers_user_id_fkey(id, name, email, image)
      `)
      .eq('question_id', questionId)
      .order('is_accepted', { ascending: false })
      .order('net_score', { ascending: false })
      .order('created_at', { ascending: true })

    if (error) throw error

    // Fetch comments for each answer
    const answersWithComments = await Promise.all(
      (data || []).map(async (answer) => {
        const { data: comments, error: commentsError } = await supabase
          .from('answer_comments')
          .select(`
            *,
            user:users!answer_comments_user_id_fkey(id, name, email, image)
          `)
          .eq('answer_id', answer.id)
          .order('created_at', { ascending: true })

        if (commentsError) {
          console.error('Get answer comments error:', commentsError)
          return { ...answer, comments: [] }
        }

        return { ...answer, comments: comments || [] }
      })
    )

    return answersWithComments
  } catch (error) {
    console.error('Get answers error:', error)
    return []
  }
}

/**
 * Delete answer
 */
export async function deleteAnswer(answerId) {
  try {
    const { error } = await supabase
      .from('forum_answers')
      .delete()
      .eq('id', answerId)

    if (error) throw error

    // Log activity
    await logActivity('delete_answer', 'answer', answerId, {})

    return { success: true }
  } catch (error) {
    console.error('Delete answer error:', error)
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

async function sendQuestionNotification({ senderId, receiverId, title, payload }) {
  if (!receiverId) return

  try {
    await supabase
      .from('notifications')
      .insert({
        senderId,
        receiverId,
        title,
        data: JSON.stringify(payload),
      })
  } catch (error) {
    console.error('sendQuestionNotification error:', error)
  }
}