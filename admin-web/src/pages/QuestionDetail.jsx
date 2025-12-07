import { ArrowLeft, Calendar, Check, ChevronDown, ChevronUp, Eye, MessageCircle, MessageSquare, Trash2, UserRound, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import MediaViewer from '../components/ui/MediaViewer'
import { getImageUrl, stripHtml } from '../lib/utils'
import { approveQuestion, deleteQuestion, getQuestionAnswers, getQuestionById, rejectQuestion } from '../services/questionService'

const statusStyles = {
  pending: {
    text: 'Chờ duyệt',
    className: 'bg-yellow-100 text-yellow-800',
  },
  approved: {
    text: 'Đã duyệt',
    className: 'bg-green-100 text-green-800',
  },
  rejected: {
    text: 'Đã từ chối',
    className: 'bg-red-100 text-red-800',
  },
}

export default function QuestionDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [question, setQuestion] = useState(null)
  const [answers, setAnswers] = useState([])
  const [loading, setLoading] = useState(true)
  const [answersLoading, setAnswersLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [showRejectDialog, setShowRejectDialog] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [expandedComments, setExpandedComments] = useState({})

  const toggleComments = (answerId) => {
    setExpandedComments(prev => ({
      ...prev,
      [answerId]: !prev[answerId]
    }))
  }

  const statusConfig = useMemo(() => {
    if (!question) return null
    return statusStyles[question.status] || { text: question.status, className: 'bg-gray-100 text-gray-700' }
  }, [question])

  useEffect(() => {
    let isMounted = true
    const fetchQuestion = async () => {
      setLoading(true)
      const data = await getQuestionById(id)
      if (isMounted) {
        setQuestion(data)
        setLoading(false)
      }
    }

    fetchQuestion()
    return () => {
      isMounted = false
    }
  }, [id])

  useEffect(() => {
    let isMounted = true
    const fetchAnswers = async () => {
      setAnswersLoading(true)
      const data = await getQuestionAnswers(id)
      if (isMounted) {
        setAnswers(data)
        setAnswersLoading(false)
      }
    }

    fetchAnswers()
    return () => {
      isMounted = false
    }
  }, [id])

  const handleApprove = async () => {
    if (!question) return
    if (!confirm('Bạn có chắc muốn duyệt câu hỏi này?')) return

    setActionLoading(true)
    const result = await approveQuestion(question.id)
    setActionLoading(false)

    if (result.success) {
      setQuestion(prev => prev ? { ...prev, status: 'approved', rejection_reason: null } : prev)
      alert('Đã duyệt câu hỏi!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const openRejectDialog = () => {
    setRejectReason(question?.rejection_reason || '')
    setShowRejectDialog(true)
  }

  const handleReject = async () => {
    if (!question) return
    if (!rejectReason.trim()) {
      alert('Vui lòng nhập lý do từ chối!')
      return
    }

    setActionLoading(true)
    const result = await rejectQuestion(question.id, rejectReason)
    setActionLoading(false)

    if (result.success) {
      setQuestion(prev => prev ? { ...prev, status: 'rejected', rejection_reason: rejectReason } : prev)
      setShowRejectDialog(false)
      alert('Đã từ chối câu hỏi!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleDelete = async () => {
    if (!question) return
    if (!confirm('Bạn có chắc muốn XÓA câu hỏi này? Hành động này không thể hoàn tác!')) return

    setActionLoading(true)
    const result = await deleteQuestion(question.id)
    setActionLoading(false)

    if (result.success) {
      alert('Đã xóa câu hỏi!')
      navigate('/admin/questions')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const renderAvatar = (entity) => {
    if (entity?.image) {
      return (
        <img
          src={getImageUrl(entity.image)}
          alt={entity.name || 'User'}
          className="h-12 w-12 rounded-full object-cover"
        />
      )
    }

    return (
      <div className="h-12 w-12 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-lg font-semibold">
        {entity?.name?.[0]?.toUpperCase() || '?'}
      </div>
    )
  }

  if (loading) {
    return <div className="p-8">Đang tải chi tiết câu hỏi...</div>
  }

  if (!question) {
    return (
      <div className="p-8">
        <Link to="/admin/questions">
          <Button variant="ghost" size="sm" className="mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Quay lại
          </Button>
        </Link>
        <p>Không tìm thấy câu hỏi</p>
      </div>
    )
  }

  return (
    <div className="p-8">
      <Link to="/admin/questions">
        <Button variant="ghost" size="sm" className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Quay lại danh sách
        </Button>
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Chi tiết câu hỏi</h1>
          <p className="text-gray-600 mt-1">ID: {question.id}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {statusConfig && (
            <Badge className={statusConfig.className}>{statusConfig.text}</Badge>
          )}
          {question.category && (
            <Badge style={{ backgroundColor: question.category.color + '20', color: question.category.color }}>
              {question.category.name}
            </Badge>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mt-8">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Thông tin câu hỏi</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-start gap-4 mb-6">
              {renderAvatar(question.user)}
              <div>
                <p className="text-base font-semibold text-gray-900">{question.user?.name || 'Unknown user'}</p>
                <p className="text-sm text-gray-500">{question.user?.email}</p>
                <div className="flex items-center gap-2 text-sm text-gray-500 mt-1">
                  <Calendar className="h-4 w-4" />
                  {new Date(question.created_at).toLocaleString('vi-VN')}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-gray-900">{question.title}</h2>
              <Badge variant="outline" className="gap-1 text-base px-3 py-1">
                <span className="font-semibold">{question.net_score || 0}</span> điểm
              </Badge>
            </div>

            <p className="text-gray-800 whitespace-pre-wrap leading-relaxed">{stripHtml(question.body)}</p>

            {question.file && (
              <div className="mt-6">
                <p className="text-sm text-gray-500 mb-2">Đính kèm</p>
                <MediaViewer file={question.file} alt="Câu hỏi" />
              </div>
            )}

            {question.tags && Array.isArray(question.tags) && question.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {question.tags.map((tag) => (
                  <Badge key={tag} variant="outline">#{tag}</Badge>
                ))}
              </div>
            )}

            {question.status === 'rejected' && question.rejection_reason && (
              <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-sm font-semibold text-red-800">Lý do từ chối</p>
                <p className="text-sm text-red-700 mt-1">{question.rejection_reason}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Thống kê & thao tác</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3 mb-6">
                <div className="rounded-lg bg-blue-50 p-3 text-center">
                  <Eye className="mx-auto h-4 w-4 text-blue-600" />
                  <p className="text-2xl font-bold text-blue-700 mt-1">{question.view_count || 0}</p>
                  <p className="text-xs text-gray-500">Lượt xem</p>
                </div>
                <div className="rounded-lg bg-purple-50 p-3 text-center">
                  <MessageCircle className="mx-auto h-4 w-4 text-purple-600" />
                  <p className="text-2xl font-bold text-purple-700 mt-1">{question.answer_count || answers.length || 0}</p>
                  <p className="text-xs text-gray-500">Trả lời</p>
                </div>
                <div className="rounded-lg bg-green-50 p-3 text-center">
                  <UserRound className="mx-auto h-4 w-4 text-green-600" />
                  <p className="text-2xl font-bold text-green-700 mt-1">{question.net_score || 0}</p>
                  <p className="text-xs text-gray-500">Điểm</p>
                </div>
              </div>

              <div className="space-y-2">
                {question.status === 'pending' && (
                  <Button onClick={handleApprove} disabled={actionLoading} className="w-full gap-2">
                    <Check className="h-4 w-4" />
                    Duyệt câu hỏi
                  </Button>
                )}
                {question.status === 'pending' && (
                  <Button
                    variant="outline"
                    onClick={openRejectDialog}
                    disabled={actionLoading}
                    className="w-full gap-2"
                  >
                    <X className="h-4 w-4" />
                    Từ chối
                  </Button>
                )}
                {question.status !== 'pending' && (
                  <Button
                    variant="outline"
                    onClick={openRejectDialog}
                    disabled={actionLoading}
                    className="w-full gap-2"
                  >
                    <X className="h-4 w-4" />
                    Cập nhật lý do
                  </Button>
                )}
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={actionLoading}
                  className="w-full gap-2"
                >
                  <Trash2 className="h-4 w-4" />
                  Xóa câu hỏi
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Thông tin bổ sung</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-gray-600">
              <div className="flex justify-between items-center">
                <span>Moderated by</span>
                {question.moderator ? (
                  <div className="flex items-center gap-2">
                    {question.moderator.image ? (
                      <img
                        src={getImageUrl(question.moderator.image)}
                        alt={question.moderator.name}
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-6 w-6 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-xs font-semibold">
                        {question.moderator.name?.[0]?.toUpperCase() || '?'}
                      </div>
                    )}
                    <span className="font-medium text-gray-900">{question.moderator.name}</span>
                  </div>
                ) : (
                  <span className="text-gray-400">Chưa có</span>
                )}
              </div>
              <div className="flex justify-between">
                <span>Thời gian duyệt</span>
                <span>{question.moderated_at ? new Date(question.moderated_at).toLocaleString('vi-VN') : '—'}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Các câu trả lời ({answers.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {answersLoading ? (
            <p className="text-gray-500">Đang tải trả lời...</p>
          ) : answers.length === 0 ? (
            <p className="text-gray-500">Chưa có câu trả lời nào</p>
          ) : (
            <div className="space-y-4">
              {answers.map((answer) => (
                <div 
                  key={answer.id} 
                  className={`rounded-lg border p-4 ${answer.is_accepted ? 'border-green-300 bg-green-50' : ''}`}
                >
                  {/* Answer Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      {renderAvatar(answer.user)}
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{answer.user?.name || 'Unknown user'}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(answer.created_at).toLocaleString('vi-VN')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {answer.is_accepted && (
                        <Badge className="bg-green-100 text-green-800 gap-1">
                          <Check className="h-3 w-3" />
                          Đã chấp nhận
                        </Badge>
                      )}
                      <Badge variant="outline" className="gap-1">
                        <span className="font-semibold">{answer.net_score || 0}</span> điểm
                      </Badge>
                    </div>
                  </div>

                  {/* Answer Body */}
                  <p className="text-gray-800 whitespace-pre-wrap">{stripHtml(answer.body)}</p>
                  
                  {answer.file && (
                    <div className="mt-3">
                      <MediaViewer file={answer.file} alt="Câu trả lời" />
                    </div>
                  )}

                  {/* Answer Comments */}
                  {answer.comments && answer.comments.length > 0 && (
                    <div className="mt-4 border-t pt-4">
                      <button
                        onClick={() => toggleComments(answer.id)}
                        className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800 font-medium"
                      >
                        <MessageSquare className="h-4 w-4" />
                        {answer.comments.length} bình luận
                        {expandedComments[answer.id] ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      {expandedComments[answer.id] && (
                        <div className="mt-3 space-y-3 pl-4 border-l-2 border-gray-200">
                          {answer.comments.map((comment) => (
                            <div key={comment.id} className="bg-gray-50 rounded-lg p-3">
                              <div className="flex items-center gap-2 mb-2">
                                {comment.user?.image ? (
                                  <img
                                    src={getImageUrl(comment.user.image)}
                                    alt={comment.user.name}
                                    className="h-6 w-6 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="h-6 w-6 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-xs font-semibold">
                                    {comment.user?.name?.[0]?.toUpperCase() || '?'}
                                  </div>
                                )}
                                <span className="text-sm font-medium text-gray-900">
                                  {comment.user?.name || 'Unknown'}
                                </span>
                                <span className="text-xs text-gray-500">
                                  • {new Date(comment.created_at).toLocaleString('vi-VN')}
                                </span>
                              </div>
                              <p className="text-sm text-gray-700 whitespace-pre-wrap">
                                {stripHtml(comment.body || comment.text || '')}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {showRejectDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Nhập lý do từ chối</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Ví dụ: Nội dung spam hoặc không rõ ràng..."
            />
            <p className="text-xs text-gray-500 mt-2">
              User sẽ nhận được thông báo với lý do này.
            </p>
            <div className="flex gap-3 mt-6">
              <Button onClick={handleReject} disabled={actionLoading} className="flex-1">
                {actionLoading ? 'Đang xử lý...' : 'Xác nhận'}
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowRejectDialog(false)}
                disabled={actionLoading}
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
