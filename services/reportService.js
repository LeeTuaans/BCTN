import { supabase } from '../lib/supabase'

export const CONTENT_REPORT_REASONS = [
  { key: 'spam', label: 'Spam' },
  { key: 'toxic', label: 'Ngôn từ độc hại' },
  { key: 'off-topic', label: 'Không liên quan' },
  { key: 'inappropriate', label: 'Nội dung không phù hợp' },
  { key: 'other', label: 'Khác' },
]

export const USER_REPORT_REASONS = [
  { key: 'spam', label: 'Spam' },
  { key: 'toxic', label: 'Ngôn từ độc hại' },
  { key: 'harassment', label: 'Quấy rối' },
  { key: 'inappropriate', label: 'Nội dung không phù hợp' },
  { key: 'impersonation', label: 'Giả mạo danh tính' },
  { key: 'other', label: 'Khác' },
]

// Backward compatibility for existing imports
export const REPORT_REASONS = CONTENT_REPORT_REASONS

export const createReport = async ({
  reporterId,
  contentType,
  contentId,
  reason,
  description = null,
  metadata = {},
}) => {
  try {
    if (!reporterId) {
      return { success: false, msg: 'Vui lòng đăng nhập trước khi báo cáo.' }
    }

    if (!contentType || contentId == null || !reason) {
      return { success: false, msg: 'Thiếu thông tin báo cáo.' }
    }

    const normalizedContentId = normalizeContentId(contentId)
    if (normalizedContentId == null) {
      return { success: false, msg: 'ID nội dung không hợp lệ.' }
    }

    const finalMetadata = buildReportMetadata({
      metadata,
      contentType,
      contentId,
      normalizedContentId,
    })

    const payload = {
      reporter_id: reporterId,
      content_type: contentType,
      content_id: normalizedContentId,
      reason,
      description: description?.trim() ? description.trim() : null,
      metadata: finalMetadata,
    }

    const { data, error } = await supabase
      .from('reports')
      .insert(payload)
      .select()
      .single()

    if (error) {
      console.error('createReport error:', error)
      return { success: false, msg: 'Không thể gửi báo cáo. Vui lòng thử lại.' }
    }

    return { success: true, data }
  } catch (error) {
    console.error('createReport catch:', error)
    return { success: false, msg: 'Có lỗi xảy ra khi gửi báo cáo.' }
  }
}

export const createUserReport = async ({
  reporterId,
  reportedUserId,
  reason,
  description = null,
  metadata = {},
}) => {
  try {
    if (!reporterId) {
      return { success: false, msg: 'Vui lòng đăng nhập trước khi báo cáo.' }
    }

    if (!reportedUserId || !reason) {
      return { success: false, msg: 'Thiếu thông tin báo cáo.' }
    }

    if (reporterId === reportedUserId) {
      return { success: false, msg: 'Bạn không thể báo cáo chính mình.' }
    }

    const finalMetadata = metadata && Object.keys(metadata).length > 0 
      ? { ...metadata, reportedAt: new Date().toISOString() }
      : null

    const payload = {
      reporter_id: reporterId,
      reported_user_id: reportedUserId,
      reason,
      description: description?.trim() ? description.trim() : null,
      metadata: finalMetadata,
    }

    console.log('User report payload:', payload)

    const { data, error } = await supabase
      .from('user_reports')
      .insert(payload)
      .select()
      .single()

    if (error) {
      console.error('createUserReport error:', error)
      return { success: false, msg: 'Không thể gửi báo cáo. Vui lòng thử lại.' }
    }

    return { success: true, data }
  } catch (error) {
    console.error('createUserReport catch:', error)
    return { success: false, msg: 'Có lỗi xảy ra khi gửi báo cáo.' }
  }
}

/**
 * Normalize content_id - chỉ chấp nhận number (bigint)
 * Không hỗ trợ UUID vì content_id là bigint
 */
const normalizeContentId = (contentId) => {
  if (contentId == null) return null

  // 1. Nếu là number → return trực tiếp
  if (typeof contentId === 'number') {
    return contentId
  }

  // 2. Nếu là string → Thử convert sang number
  if (typeof contentId === 'string') {
    const trimmed = contentId.trim()
    if (!trimmed) return null

    const asNumber = Number(trimmed)
    if (!Number.isNaN(asNumber) && Number.isFinite(asNumber)) {
      return asNumber
    }

    //  Không phải number → return null
    console.warn('contentId is not a valid number:', contentId)
    return null
  }

  // 3. Các type khác → null
  return null
}

/**
 * Build metadata JSONB
 */
const buildReportMetadata = ({ 
  metadata = {}, 
  contentType, 
  contentId, 
  normalizedContentId 
}) => {
  const base = { ...metadata }

  //  Thêm timestamp
  base.reportedAt = new Date().toISOString()

  //  Lưu original ID nếu khác normalized
  if (normalizedContentId !== contentId) {
    base.originalContentId = contentId
  }

  //  Lưu content type để dễ filter
  base.contentType = contentType

  //  Nếu không có gì trong metadata → return null (thay vì {})
  const hasCustomData = Object.keys(metadata).length > 0
  if (!hasCustomData) {
    // Chỉ có reportedAt và contentType → có thể bỏ qua
    return null
  }

  return base
}