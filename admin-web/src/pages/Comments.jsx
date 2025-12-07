import { AlertTriangle, Calendar, ChevronDown, ChevronUp, CornerDownRight, Eye, Flag, MessageSquare, Search, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import { getWarningContentTypes } from '../config/routes'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { getImageUrl, stripHtml } from '../lib/utils'
import { issueWarning } from '../services/warningService'

export default function Comments() {
  const [comments, setComments] = useState([])
  const [filteredComments, setFilteredComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // all, reported, normal
  const [dateFilter, setDateFilter] = useState('all') // all, today, week, month
  const [expandedReplies, setExpandedReplies] = useState({})
  const { user } = useAuth()

  const allowedWarningTypes = useMemo(
    () => (user ? getWarningContentTypes(user.role) : []),
    [user],
  )

  const [showWarningDialog, setShowWarningDialog] = useState(false)
  const [warningTarget, setWarningTarget] = useState(null)
  const [warningReason, setWarningReason] = useState('spam')
  const [warningDescription, setWarningDescription] = useState('')
  const [warningLoading, setWarningLoading] = useState(false)

  const loadComments = async () => {
    setLoading(true)
    try {
      // Lấy tất cả comments kèm thông tin user và post
      const { data, error } = await supabase
        .from('comments')
        .select(`
          *,
          user:userId(id, name, email, image),
          post:postId(id, body)
        `)
        .order('created_at', { ascending: false })
        .limit(100)

      if (error) throw error

      // Lấy số lượng reports cho mỗi comment
      const commentsWithReports = await Promise.all(
        (data || []).map(async (comment) => {
          const { count } = await supabase
            .from('reports')
            .select('*', { count: 'exact', head: true })
            .eq('content_type', 'comment')
            .eq('content_id', comment.id)
            .eq('status', 'pending')

          return {
            ...comment,
            reportCount: count || 0
          }
        })
      )

      const commentIds = commentsWithReports.map((comment) => comment.id).filter(Boolean)

      let repliesByComment = {}

      if (commentIds.length > 0) {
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

          repliesByComment = (repliesData || []).reduce((acc, reply) => {
            const parentId = reply.parentCommentId
            if (!parentId) return acc
            if (!acc[parentId]) acc[parentId] = []
            acc[parentId].push(reply)
            return acc
          }, {})
        } catch (replyError) {
          console.error('Load comment replies error:', replyError)
        }
      }

      const commentsWithReplies = commentsWithReports.map((comment) => ({
        ...comment,
        replies: repliesByComment[comment.id] || [],
      }))

      setComments(commentsWithReplies)
      setFilteredComments(commentsWithReplies)
      setExpandedReplies({})
    } catch (error) {
      console.error('Load comments error:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadComments()
  }, [])

  // Filter comments
  useEffect(() => {
    let filtered = [...comments]

    // Search filter
    if (searchQuery) {
      filtered = filtered.filter(comment =>
        comment.text?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comment.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comment.user?.email?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }

    // Status filter
    if (statusFilter === 'reported') {
      filtered = filtered.filter(comment => comment.reportCount > 0)
    } else if (statusFilter === 'normal') {
      filtered = filtered.filter(comment => comment.reportCount === 0)
    }

    // Date filter
    if (dateFilter !== 'all') {
      const now = new Date()
      let startDate = new Date()
      
      switch (dateFilter) {
        case 'today':
          startDate.setHours(0, 0, 0, 0)
          break
        case 'week':
          startDate.setDate(now.getDate() - 7)
          break
        case 'month':
          startDate.setMonth(now.getMonth() - 1)
          break
        default:
          break
      }
      
      filtered = filtered.filter(comment => {
        const commentDate = new Date(comment.created_at)
        return commentDate >= startDate
      })
    }

    setFilteredComments(filtered)
  }, [searchQuery, statusFilter, dateFilter, comments])

  const handleDeleteComment = async (comment) => {
    if (!comment?.id) return
    if (!confirm('Bạn có chắc muốn xóa bình luận này? Hành động này không thể hoàn tác.')) return

    try {
      const { error } = await supabase
        .from('comments')
        .delete()
        .eq('id', comment.id)

      if (error) throw error

      alert('Đã xóa bình luận')
      loadComments()

      const canIssueWarning = allowedWarningTypes.includes('comment')
      const targetUserId = comment.userId || comment.user?.id

      if (canIssueWarning && targetUserId && confirm('Bạn có muốn gửi cảnh báo cho người dùng này?')) {
        setWarningTarget({
          userId: targetUserId,
          contentId: comment.id,
          contentType: 'comment',
        })
        setShowWarningDialog(true)
      }
    } catch (error) {
      console.error('Delete comment error:', error)
      alert('Lỗi: ' + error.message)
    }
  }

  const handleDeleteReply = async (reply, parentCommentId) => {
    if (!reply?.id) return
    if (!confirm('Bạn có chắc muốn xóa phản hồi này?')) return

    try {
      const { error } = await supabase
        .from('commentReplies')
        .delete()
        .eq('id', reply.id)

      if (error) throw error

      setComments((prev) => prev.map((comment) => {
        if (comment.id !== parentCommentId) return comment
        const nextReplies = (comment.replies || []).filter((item) => item.id !== reply.id)
        return { ...comment, replies: nextReplies }
      }))
      alert('Đã xóa phản hồi')

      const targetUserId = reply.userId || reply.user?.id
      const canIssueWarning = allowedWarningTypes.includes('comment_reply')

      if (canIssueWarning && targetUserId && confirm('Bạn có muốn gửi cảnh báo cho người dùng này?')) {
        setWarningTarget({
          userId: targetUserId,
          contentId: reply.id,
          contentType: 'comment_reply',
        })
        setShowWarningDialog(true)
      }
    } catch (error) {
      console.error('Delete reply error:', error)
      alert('Lỗi: ' + error.message)
    }
  }

  const openWarningDialog = (userId, contentId, contentType = 'comment') => {
    if (!userId || !contentId) {
      alert('Thiếu thông tin người dùng hoặc nội dung để cảnh báo.')
      return
    }

    if (!allowedWarningTypes.includes(contentType)) {
      alert('Bạn không có quyền gửi cảnh báo cho loại nội dung này.')
      return
    }

    setWarningTarget({ userId, contentId, contentType })
    setShowWarningDialog(true)
  }

  const handleIssueWarning = async () => {
    if (!warningTarget?.userId) {
      alert('Thiếu thông tin người dùng để gửi cảnh báo.')
      return
    }

    if (!warningDescription.trim()) {
      alert('Vui lòng nhập mô tả chi tiết!')
      return
    }

    setWarningLoading(true)
    const result = await issueWarning(
      warningTarget.userId,
      warningTarget.contentType || 'comment',
      warningTarget.contentId,
      warningReason,
      warningDescription,
      { allowedContentTypes: allowedWarningTypes },
    )
    setWarningLoading(false)

    if (result.success) {
      setShowWarningDialog(false)
      setWarningTarget(null)
      setWarningReason('spam')
      setWarningDescription('')

      if (result.autoBanned) {
        alert(`Đã gửi cảnh báo! User đã bị khóa (${result.newWarningCount} cảnh báo)`)
      } else {
        alert(`Đã gửi cảnh báo! (${result.newWarningCount}/5)`)
      }
    } else {
      alert('Lỗi: ' + (result.error || 'Không thể gửi cảnh báo'))
    }
  }

  const truncateText = (text, maxLength) => {
    if (!text) return ''
    const plainText = stripHtml(text)
    return plainText.length > maxLength ? plainText.substring(0, maxLength) + '...' : plainText
  }

  const formatDate = (dateString) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    return date.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (loading) {
    return <div className="p-8">Đang tải...</div>
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Quản lý Comments</h1>
          <p className="text-gray-600 mt-1">
            Tổng số: {filteredComments.length} / {comments.length} comments
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border p-4 mb-6">
        <div className="grid gap-4 md:grid-cols-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Tìm kiếm theo nội dung hoặc người dùng..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="reported">Có báo cáo</option>
            <option value="normal">Bình thường</option>
          </select>

          {/* Date Filter */}
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Tất cả thời gian</option>
              <option value="today">Hôm nay</option>
              <option value="week">7 ngày qua</option>
              <option value="month">30 ngày qua</option>
            </select>
          </div>
        </div>
      </div>

      {/* Comments Table */}
      <div className="bg-white rounded-lg border">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Người dùng
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Nội dung
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Bài viết
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Báo cáo
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Thời gian
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredComments.map((comment) => {
                const replies = comment.replies || []
                const isExpanded = expandedReplies[comment.id]
                const visibleReplies = isExpanded ? replies : replies.slice(0, 2)
                const hiddenCount = replies.length - visibleReplies.length

                return (
                  <Fragment key={comment.id}>
                    <tr className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {comment.user?.image ? (
                            <img
                              src={getImageUrl(comment.user.image)}
                              alt={comment.user.name}
                              className="h-8 w-8 rounded-full object-cover"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-sm font-semibold">
                              {comment.user?.name?.[0]?.toUpperCase() || '?'}
                            </div>
                          )}
                          <div className="text-sm">
                            <div className="font-medium text-gray-900">
                              {comment.user?.name || 'Unknown'}
                            </div>
                            <div className="text-gray-500 text-xs">
                              {comment.user?.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 align-top">
                        <div className="text-sm text-gray-900 max-w-md">
                          {truncateText(comment.text, 80)}
                        </div>
                      </td>
                      <td className="px-6 py-4 align-top">
                        <div className="text-sm text-gray-500 max-w-xs">
                          {truncateText(comment.post?.body, 50)}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap align-top">
                        {comment.reportCount > 0 ? (
                          <Badge variant="destructive" className="gap-1">
                            <Flag className="h-3 w-3" />
                            {comment.reportCount}
                          </Badge>
                        ) : (
                          <Badge variant="outline">Không có</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 align-top">
                        {formatDate(comment.created_at)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right align-top">
                        <div className="flex items-center justify-end gap-2">
                          {comment.post?.id || comment.postId ? (
                            <Link to={`/admin/posts/${comment.post?.id || comment.postId}`}>
                              <Button variant="outline" size="sm" className="gap-1">
                                <Eye className="h-3 w-3" />
                                Xem bài viết
                              </Button>
                            </Link>
                          ) : (
                            <Button variant="outline" size="sm" className="gap-1 opacity-60" disabled>
                              <Eye className="h-3 w-3" />
                              Không có bài
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                            disabled={!allowedWarningTypes.includes('comment')}
                            onClick={() => openWarningDialog(comment.userId || comment.user?.id, comment.id, 'comment')}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Cảnh báo
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={() => handleDeleteComment(comment)}
                          >
                            <Trash2 className="h-3 w-3" />
                            Xóa
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {replies.length > 0 && (
                      <tr>
                        <td colSpan={6} className="bg-gray-50 px-12 py-4">
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                              <CornerDownRight className="h-3 w-3" />
                              {replies.length} phản hồi
                            </div>
                            {visibleReplies.map((reply) => (
                              <div key={reply.id} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
                                <div className="flex items-start gap-3">
                                  {reply.user?.image ? (
                                    <img
                                      src={getImageUrl(reply.user.image)}
                                      alt={reply.user?.name}
                                      className="h-8 w-8 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-sm font-semibold">
                                      {reply.user?.name?.[0]?.toUpperCase() || '?'}
                                    </div>
                                  )}
                                  <div className="flex-1">
                                    <div className="flex flex-wrap items-center gap-2 text-sm">
                                      <span className="font-semibold text-gray-900">{reply.user?.name || 'Unknown'}</span>
                                      <span className="text-xs text-gray-400">• {formatDate(reply.created_at)}</span>
                                    </div>
                                    <p className="mt-1 text-sm text-gray-700 whitespace-pre-wrap">{stripHtml(reply.text)}</p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                                        disabled={!allowedWarningTypes.includes('comment_reply')}
                                        onClick={() => openWarningDialog(reply.userId || reply.user?.id, reply.id, 'comment_reply')}
                                      >
                                        <AlertTriangle className="h-3 w-3" />
                                        Cảnh báo
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                                        onClick={() => handleDeleteReply(reply, comment.id)}
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        Xóa
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ))}
                            {hiddenCount > 0 && (
                              <button
                                type="button"
                                className="flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
                                onClick={() => setExpandedReplies((prev) => ({
                                  ...prev,
                                  [comment.id]: !isExpanded,
                                }))}
                              >
                                {isExpanded ? 'Thu gọn phản hồi' : `Xem thêm ${hiddenCount} phản hồi`}
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>

        {filteredComments.length === 0 && (
          <div className="text-center py-12">
            <MessageSquare className="mx-auto h-12 w-12 text-gray-400" />
            <p className="text-gray-500 mt-2">Không tìm thấy comment nào</p>
          </div>
        )}
      </div>

      {showWarningDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              <h3 className="text-lg font-bold text-gray-900">Gửi cảnh báo</h3>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lý do
                </label>
                <select
                  value={warningReason}
                  onChange={(e) => setWarningReason(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="spam">Spam</option>
                  <option value="toxic">Toxic/Xúc phạm</option>
                  <option value="off-topic">Off-topic</option>
                  <option value="inappropriate">Không phù hợp</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mô tả chi tiết
                </label>
                <textarea
                  value={warningDescription}
                  onChange={(e) => setWarningDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows="3"
                  placeholder="Nhập mô tả chi tiết về vi phạm..."
                />
                <p className="text-xs text-gray-500 mt-1">Thông báo sẽ được gửi đến người dùng.</p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button onClick={handleIssueWarning} disabled={warningLoading} className="flex-1">
                {warningLoading ? 'Đang gửi...' : 'Gửi cảnh báo'}
              </Button>
              <Button
                onClick={() => {
                  setShowWarningDialog(false)
                  setWarningTarget(null)
                  setWarningReason('spam')
                  setWarningDescription('')
                }}
                variant="outline"
                disabled={warningLoading}
                className="flex-1"
              >
                Hủy
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}