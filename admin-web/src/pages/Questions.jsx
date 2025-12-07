import { Check, Eye, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { MediaPreview } from '../components/ui/MediaViewer'
import { getWarningContentTypes } from '../config/routes'
import { useAuth } from '../hooks/useAuth'
import { useRealtime } from '../hooks/useRealtime'
import { getImageUrl, stripHtml } from '../lib/utils'
import { approveQuestion, deleteQuestion, getAllQuestions, getQuestionStatusCounts, rejectQuestion } from '../services/questionService'
import { issueWarning } from '../services/warningService'

const createEmptyCounts = () => ({
  pending: 0,
  approved: 0,
  rejected: 0,
  all: 0,
})

export default function Questions() {
  const [activeTab, setActiveTab] = useState('pending')
  const [questions, setQuestions] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusCounts, setStatusCounts] = useState(() => createEmptyCounts())
  const { user } = useAuth()
  const { setupChannel, cleanupChannel } = useRealtime()

  const allowedWarningTypes = useMemo(() => (
    user ? getWarningContentTypes(user.role) : []
  ), [user])

  // Reject dialog
  const [showRejectDialog, setShowRejectDialog] = useState(false)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')

  const loadQuestions = useCallback(async () => {
    setLoading(true)
    const status = activeTab === 'all' ? null : activeTab
    const data = await getAllQuestions(status)
    setQuestions(data)
    setLoading(false)
  }, [activeTab])

  const loadQuestionCounts = useCallback(async () => {
    try {
      const counts = await getQuestionStatusCounts()
      setStatusCounts(counts)
    } catch (error) {
      console.error('Load question counts error:', error)
      setStatusCounts(createEmptyCounts())
    }
  }, [])

  // Load questions when tab changes
  useEffect(() => {
    let mounted = true
    const load = async () => {
      if (!mounted) return
      await loadQuestions()
    }
    load()
    return () => { mounted = false }
  }, [loadQuestions])

  // Load counts on mount
  useEffect(() => {
    let mounted = true
    const load = async () => {
      if (!mounted) return
      await loadQuestionCounts()
    }
    load()
    return () => { mounted = false }
  }, [loadQuestionCounts])

  // Realtime subscription for forum_questions table
  useEffect(() => {
    if (!user) return

    setupChannel({
      name: 'admin-forum-questions',
      table: 'forum_questions',
      event: '*',
      onChange: async () => {
        // Refetch to get complete data with relations
        await loadQuestions()
        await loadQuestionCounts()
      },
    })

    return () => {
      cleanupChannel('admin-forum-questions')
    }
  }, [user, setupChannel, cleanupChannel, loadQuestions, loadQuestionCounts])

  const handleApprove = async (questionId) => {
    if (!confirm('Bạn có chắc muốn duyệt câu hỏi này?')) return

    const result = await approveQuestion(questionId)
    if (result.success) {
      setQuestions(questions.map(q => 
        q.id === questionId ? { ...q, status: 'approved' } : q
      ))
      loadQuestionCounts()
      alert('Đã duyệt câu hỏi!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      alert('Vui lòng nhập lý do từ chối!')
      return
    }

    const result = await rejectQuestion(rejectTarget.id, rejectReason)
    if (result.success) {
      setQuestions(questions.map(q => 
        q.id === rejectTarget.id ? { ...q, status: 'rejected', rejection_reason: rejectReason } : q
      ))
      setShowRejectDialog(false)
      setRejectTarget(null)
      setRejectReason('')
      loadQuestionCounts()
      alert('Đã từ chối câu hỏi!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleDelete = async (question) => {
    const questionId = question.id
    const userId = question.user_id
    const questionStatus = question.status

    if (!confirm('Bạn có chắc muốn XÓA câu hỏi này? Hành động này không thể hoàn tác!')) return

    const result = await deleteQuestion(questionId)
    if (result.success) {
      setQuestions(questions.filter(q => q.id !== questionId))
      loadQuestionCounts()
      alert('Đã xóa câu hỏi!')

      // Offer warning flow cho câu hỏi đã duyệt hoặc đang chờ duyệt
      const shouldOfferWarning = ['approved', 'pending'].includes(questionStatus)
      if (shouldOfferWarning && confirm('Bạn có muốn gửi cảnh báo cho user này?')) {
        if (!allowedWarningTypes.includes('question')) {
          alert('Bạn không có quyền gửi cảnh báo cho câu hỏi.')
        } else {
          const warningResult = await issueWarning(
            userId,
            'question',
            questionId,
            'inappropriate',
            'Câu hỏi vi phạm quy định',
            { allowedContentTypes: allowedWarningTypes }
          )

          if (warningResult.success) {
            if (warningResult.autoBanned) {
              alert(`Đã gửi cảnh báo! User đã bị tự động ban (${warningResult.newWarningCount} cảnh báo)`)
            } else {
              alert(`Đã gửi cảnh báo! (${warningResult.newWarningCount}/5)`)
            }
          } else if (warningResult.error) {
            alert('Lỗi: ' + warningResult.error)
          }
        }
      }
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800">Chờ duyệt</Badge>
      case 'approved':
        return <Badge className="bg-green-100 text-green-800">Đã duyệt</Badge>
      case 'rejected':
        return <Badge variant="destructive">Đã từ chối</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  if (loading) {
    return <div className="p-8">Đang tải...</div>
  }

  const pendingCount = statusCounts.pending
  const approvedCount = statusCounts.approved
  const rejectedCount = statusCounts.rejected
  const totalCount = statusCounts.all

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Quản lý câu hỏi</h1>
        <p className="text-gray-600 mt-1">Duyệt và kiểm duyệt câu hỏi diễn đàn</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex gap-8">
          <button
            onClick={() => setActiveTab('pending')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'pending'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Chờ duyệt ({pendingCount})
          </button>
          <button
            onClick={() => setActiveTab('approved')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'approved'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Đã duyệt ({approvedCount})
          </button>
          <button
            onClick={() => setActiveTab('rejected')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'rejected'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Đã từ chối ({rejectedCount})
          </button>
          <button
            onClick={() => setActiveTab('all')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'all'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Tất cả ({totalCount})
          </button>
        </nav>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {questions.length === 0 ? (
          <p className="text-gray-500">Không có câu hỏi nào</p>
        ) : (
          questions.map((question) => (
            <Card key={question.id}>
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  {/* Avatar */}
                  {question.user?.image ? (
                    <img
                      src={getImageUrl(question.user.image)}
                      alt={question.user.name}
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-semibold">
                      {question.user?.name?.[0]?.toUpperCase() || '?'}
                    </div>
                  )}

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    {/* Header */}
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-900">
                        {question.user?.name || 'Unknown'}
                      </span>
                      <span className="text-sm text-gray-500">•</span>
                      <span className="text-sm text-gray-500">
                        {new Date(question.created_at).toLocaleDateString('vi-VN')}
                      </span>
                      {question.category && (
                        <>
                          <span className="text-sm text-gray-500">•</span>
                          <Badge 
                            style={{ 
                              backgroundColor: question.category.color + '20', 
                              color: question.category.color 
                            }}
                          >
                            {question.category.name}
                          </Badge>
                        </>
                      )}
                      {getStatusBadge(question.status)}
                    </div>

                    {/* Title */}
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      {question.title}
                    </h3>

                    {/* Body */}
                    <p className="text-gray-700 line-clamp-3 mb-2">{stripHtml(question.body)}</p>

                    {/* Media */}
                    {question.file && (
                      <div className="mt-2 mb-2">
                        <MediaPreview 
                          file={question.file} 
                          alt="Question media"
                          className="max-h-40 rounded-lg object-cover"
                        />
                      </div>
                    )}

                    {/* Stats */}
                    <div className="flex items-center gap-4 text-sm text-gray-500 mt-2">
                      <span>{question.view_count || 0} lượt xem</span>
                      <span>•</span>
                      <span>{question.answer_count || 0} câu trả lời</span>
                      <span>•</span>
                      <span>Score: {question.net_score || 0}</span>
                    </div>

                    {/* Rejection Reason */}
                    {question.status === 'rejected' && question.rejection_reason && (
                      <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-sm text-red-800">
                          <strong>Lý do từ chối:</strong> {question.rejection_reason}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col gap-2">
                    {question.status === 'pending' && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => handleApprove(question.id)}
                          className="gap-2"
                        >
                          <Check className="h-4 w-4" />
                          Duyệt
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setRejectTarget(question)
                            setShowRejectDialog(true)
                          }}
                          className="gap-2"
                        >
                          <X className="h-4 w-4" />
                          Từ chối
                        </Button>
                      </>
                    )}

                    <Link to={`/admin/questions/${question.id}`} className="w-full">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2 w-full"
                      >
                        <Eye className="h-4 w-4" />
                        Chi tiết
                      </Button>
                    </Link>

                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDelete(question)}
                      className="gap-2"
                    >
                      <Trash2 className="h-4 w-4" />
                      Xóa
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Reject Dialog */}
      {showRejectDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Từ chối câu hỏi</h3>
            
            <div className="mb-4">
              <p className="text-sm text-gray-600 mb-2">
                <strong>Tiêu đề:</strong> {rejectTarget?.title}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lý do từ chối <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows="4"
                  placeholder="Ví dụ: Câu hỏi không rõ ràng, thiếu thông tin..."
                />
                <p className="text-xs text-gray-500 mt-1">
                  User sẽ nhận được thông báo với lý do này
                </p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                onClick={handleReject}
                variant="destructive"
                className="flex-1"
              >
                Từ chối
              </Button>
              <Button
                onClick={() => {
                  setShowRejectDialog(false)
                  setRejectTarget(null)
                  setRejectReason('')
                }}
                variant="outline"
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