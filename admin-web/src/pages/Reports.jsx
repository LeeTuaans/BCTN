import { AlertTriangle, Check, Eye, Loader2, Search, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { getReportContentTypes, getWarningContentTypes } from '../config/routes'
import { useAuth } from '../hooks/useAuth'
import { useRealtime } from '../hooks/useRealtime'
import { getImageUrl, stripHtml } from '../lib/utils'
import {
  getAllReports,
  getReportContentDetails,
  getReportStatusCounts,
  getUserReportStatusCounts,
  getUserReports,
  rejectReport,
  rejectUserReport,
  resolveReport,
  resolveUserReport,
} from '../services/reportService'

const REASON_OPTIONS = [
  { value: 'all', label: 'Tất cả lý do' },
  { value: 'spam', label: 'Spam' },
  { value: 'toxic', label: 'Toxic / Xúc phạm' },
  { value: 'off-topic', label: 'Không liên quan' },
  { value: 'inappropriate', label: 'Không phù hợp' },
  { value: 'other', label: 'Khác' },
]

const USER_REASON_OPTIONS = [
  { value: 'all', label: 'Tất cả lý do' },
  { value: 'spam', label: 'Spam' },
  { value: 'toxic', label: 'Ngôn từ độc hại' },
  { value: 'harassment', label: 'Quấy rối' },
  { value: 'inappropriate', label: 'Nội dung không phù hợp' },
  { value: 'impersonation', label: 'Giả mạo danh tính' },
  { value: 'other', label: 'Khác' },
]

const STATUS_SUMMARY = {
  resolved: {
    title: 'Báo cáo được chấp nhận',
    description: 'Nội dung đã bị xử lý theo ghi chú bên dưới.',
    accent: 'text-green-600',
    container: 'bg-green-50 border-green-200',
    Icon: Check,
  },
  rejected: {
    title: 'Báo cáo bị từ chối',
    description: 'Không phát hiện vi phạm. Xem ghi chú để biết thêm chi tiết.',
    accent: 'text-red-600',
    container: 'bg-red-50 border-red-200',
    Icon: X,
  },
  default: {
    title: 'Báo cáo đã được cập nhật',
    description: 'Xem ghi chú xử lý bên dưới.',
    accent: 'text-gray-600',
    container: 'bg-gray-50 border-gray-200',
    Icon: AlertTriangle,
  },
}

const getReasonLabel = (reason) => {
  const labels = {
    spam: 'Spam',
    toxic: 'Toxic/Xúc phạm',
    'off-topic': 'Không liên quan',
    inappropriate: 'Không phù hợp',
    harassment: 'Quấy rối',
    impersonation: 'Giả mạo danh tính',
    other: 'Khác',
  }
  return labels[reason] || reason
}

const getContentTypeLabel = (type) => {
  const labels = {
    post: 'Bài viết',
    comment: 'Bình luận',
    question: 'Câu hỏi',
    answer: 'Câu trả lời',
    answer_comment: 'Bình luận câu trả lời',
  }
  return labels[type] || type
}

const getStatusBadge = (status) => {
  switch (status) {
    case 'pending':
      return <Badge className="bg-yellow-100 text-yellow-800">Chờ xử lý</Badge>
    case 'resolved':
      return <Badge className="bg-green-100 text-green-800">Đã xử lý</Badge>
    case 'rejected':
      return <Badge variant="destructive">Đã từ chối</Badge>
    default:
      return <Badge variant="secondary">{status}</Badge>
  }
}

const createEmptyCounts = () => ({
  pending: 0,
  resolved: 0,
  rejected: 0,
  all: 0,
})

export default function Reports() {
  const { user } = useAuth()
  const [scope, setScope] = useState('content')

  // Chỉ admin mới có quyền xem báo cáo người dùng
  const canViewUserReports = user?.role === 'admin'

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Quản lý báo cáo</h1>
        <p className="text-gray-600 mt-1">Xử lý các báo cáo vi phạm từ người dùng</p>
      </div>

      <div className="flex gap-3 mb-8">
        <button
          onClick={() => setScope('content')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold border ${
            scope === 'content'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          Báo cáo nội dung
        </button>
        {canViewUserReports && (
          <button
            onClick={() => setScope('user')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold border ${
              scope === 'user'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            Báo cáo người dùng
          </button>
        )}
      </div>

      {scope === 'content' ? <ContentReportsView user={user} /> : canViewUserReports ? <UserReportsView user={user} /> : null}
    </div>
  )
}

function ContentReportsView({ user }) {
  const { setupChannel, cleanupChannel } = useRealtime()
  const [activeTab, setActiveTab] = useState('pending')
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ type: 'all', reason: 'all', search: '' })
  const [statusCounts, setStatusCounts] = useState(() => createEmptyCounts())
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState(null)
  const [selectedReportDetails, setSelectedReportDetails] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionConfig, setActionConfig] = useState({
    deleteContent: true,
    issueWarning: false,
    tempBan: false,
  })
  const [resolutionNote, setResolutionNote] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [processing, setProcessing] = useState(false)

  const canBanUsers = user?.role === 'admin'

  const allowedReportTypes = useMemo(() => (user ? getReportContentTypes(user.role) : []), [user])
  const allowedWarningTypes = useMemo(() => (user ? getWarningContentTypes(user.role) : []), [user])

  const contentFilter = useMemo(() => {
    if (!allowedReportTypes || allowedReportTypes.length === 0) return null
    if (filters.type === 'all') return allowedReportTypes
    return allowedReportTypes.includes(filters.type) ? [filters.type] : []
  }, [allowedReportTypes, filters.type])

  const contentTypeOptions = useMemo(() => {
    return [
      { value: 'all', label: 'Tất cả nội dung' },
      ...allowedReportTypes.map((type) => ({ value: type, label: getContentTypeLabel(type) })),
    ]
  }, [allowedReportTypes])

  const reasonFilter = filters.reason === 'all' ? null : filters.reason

  const fetchReports = useCallback(async () => {
    if (!user || !contentFilter || contentFilter.length === 0) return []
    const status = activeTab === 'all' ? null : activeTab
    return getAllReports({ status, contentTypes: contentFilter, reason: reasonFilter })
  }, [user, contentFilter, activeTab, reasonFilter])

  useEffect(() => {
    let mounted = true

    const loadReports = async () => {
      if (!mounted) return
      setLoading(true)
      try {
        const data = await fetchReports()
        if (mounted) setReports(data)
      } finally {
        if (mounted) setLoading(false)
      }
    }

    loadReports()

    return () => {
      mounted = false
    }
  }, [fetchReports])

  // Realtime subscription for reports table (content reports)
  useEffect(() => {
    if (!user) return

    setupChannel({
      name: 'admin-content-reports',
      table: 'reports',
      event: '*',
      onChange: () => {
        // Refetch to get complete report data with relations
        fetchReports().then((data) => {
          setReports(data)
        })
        // Also refresh counts
        getReportStatusCounts({ contentTypes: contentFilter, reason: reasonFilter }).then((counts) => {
          setStatusCounts(counts)
        })
      },
    })

    return () => {
      cleanupChannel('admin-content-reports')
    }
  }, [user, fetchReports, setupChannel, cleanupChannel, contentFilter, reasonFilter])

  const fetchStatusCounts = useCallback(async () => {
    if (!user || !contentFilter || contentFilter.length === 0) return createEmptyCounts()
    try {
      return await getReportStatusCounts({ contentTypes: contentFilter, reason: reasonFilter })
    } catch (error) {
      console.error('Load report counts error:', error)
      return createEmptyCounts()
    }
  }, [user, contentFilter, reasonFilter])

  const refreshCounts = useCallback(async () => {
    const counts = await fetchStatusCounts()
    setStatusCounts(counts)
  }, [fetchStatusCounts])

  useEffect(() => {
    let mounted = true
    fetchStatusCounts().then((counts) => {
      if (mounted) setStatusCounts(counts)
    })
    return () => {
      mounted = false
    }
  }, [fetchStatusCounts])

  const visibleReports = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    if (!query) return reports
    return reports.filter((report) => {
      const reporterName = report.reporter?.name?.toLowerCase() || ''
      const description = report.description?.toLowerCase() || ''
      const typeLabel = getContentTypeLabel(report.content_type).toLowerCase()
      const reasonLabel = getReasonLabel(report.reason).toLowerCase()
      const contentId = String(report.content_id || '')

      return (
        reporterName.includes(query) ||
        description.includes(query) ||
        typeLabel.includes(query) ||
        reasonLabel.includes(query) ||
        contentId.includes(query)
      )
    })
  }, [reports, filters.search])

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  const handleOpenDetail = async (report) => {
    setSelectedReport(report)
    setDetailModalOpen(true)
    setResolutionNote(report.status === 'pending' ? '' : report.resolution_note || '')
    setRejectReason('')
    setActionConfig({
      deleteContent: true,
      issueWarning: allowedWarningTypes.includes(report.content_type),
      tempBan: false,
    })
    setDetailLoading(true)
    setProcessing(false)

    try {
      const details = await getReportContentDetails(report)
      setSelectedReportDetails(details)
    } catch (error) {
      console.error('Load report detail error:', error)
      setSelectedReportDetails(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const handleCloseDetail = () => {
    setDetailModalOpen(false)
    setSelectedReport(null)
    setSelectedReportDetails(null)
    setResolutionNote('')
    setRejectReason('')
    setProcessing(false)
  }

  const toggleAction = (key) => {
    setActionConfig((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      return next
    })
  }

  const handleResolveReport = async () => {
    if (!selectedReport) return
    if (!resolutionNote.trim()) {
      alert('Vui lòng nhập ghi chú xử lý')
      return
    }

    const hasAction = Object.values(actionConfig).some(Boolean)
    if (!hasAction) {
      alert('Chọn ít nhất một hành động xử lý')
      return
    }

    setProcessing(true)
    const result = await resolveReport(selectedReport.id, resolutionNote, actionConfig, {
      allowedContentTypes: allowedReportTypes,
      warningContentTypes: allowedWarningTypes,
      canBanUser: canBanUsers,
    })
    setProcessing(false)

    if (!result.success) {
      alert(result.error || 'Không thể xử lý báo cáo')
      return
    }

    setReports((prev) =>
      prev.map((report) =>
        report.id === selectedReport.id
          ? {
              ...report,
              status: 'resolved',
              resolution_note: resolutionNote,
              reviewed_at: new Date().toISOString(),
              reviewer: user ? { name: user.name, email: user.email } : report.reviewer,
            }
          : report
      )
    )

    await refreshCounts()
    handleCloseDetail()
    alert('Đã xử lý báo cáo')
  }

  const handleRejectReport = async () => {
    if (!selectedReport) return
    if (!rejectReason.trim()) {
      alert('Vui lòng nhập lý do từ chối')
      return
    }

    setProcessing(true)
    const result = await rejectReport(selectedReport.id, rejectReason, {
      allowedContentTypes: allowedReportTypes,
    })
    setProcessing(false)

    if (!result.success) {
      alert(result.error || 'Không thể từ chối báo cáo')
      return
    }

    setReports((prev) =>
      prev.map((report) =>
        report.id === selectedReport.id
          ? {
              ...report,
              status: 'rejected',
              resolution_note: rejectReason,
              reviewed_at: new Date().toISOString(),
              reviewer: user ? { name: user.name, email: user.email } : report.reviewer,
            }
          : report
      )
    )

    await refreshCounts()
    handleCloseDetail()
    alert('Đã từ chối báo cáo')
  }

  if (loading) {
    return <div>Đang tải báo cáo nội dung...</div>
  }

  const pendingCount = statusCounts.pending
  const resolvedCount = statusCounts.resolved
  const rejectedCount = statusCounts.rejected
  const totalCount = statusCounts.all

  return (
    <>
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
            Chờ xử lý ({pendingCount})
          </button>
          <button
            onClick={() => setActiveTab('resolved')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'resolved'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Đã xử lý ({resolvedCount})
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

      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Loại nội dung</label>
          <select
            value={filters.type}
            onChange={(e) => handleFilterChange('type', e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {contentTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Lý do báo cáo</label>
          <select
            value={filters.reason}
            onChange={(e) => handleFilterChange('reason', e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {REASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tìm kiếm</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              placeholder="Tên người báo cáo, ID nội dung..."
              className="w-full border border-gray-300 rounded-md pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {visibleReports.length === 0 ? (
          <p className="text-gray-500">Không có báo cáo nào</p>
        ) : (
          visibleReports.map((report) => (
            <Card key={report.id}>
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  {report.reporter?.image ? (
                    <img
                      src={getImageUrl(report.reporter.image)}
                      alt={report.reporter.name}
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-red-400 to-pink-500 flex items-center justify-center text-white font-semibold">
                      {report.reporter?.name?.[0]?.toUpperCase() || '?'}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-900">
                        {report.reporter?.name || 'Unknown'}
                      </span>
                      <span className="text-sm text-gray-500">báo cáo</span>
                      <Badge variant="outline">{getContentTypeLabel(report.content_type)}</Badge>
                      <span className="text-sm text-gray-500">•</span>
                      <span className="text-sm text-gray-500">
                        {new Date(report.created_at).toLocaleDateString('vi-VN')}
                      </span>
                      {getStatusBadge(report.status)}
                    </div>

                    <div className="flex items-start gap-2 mb-2">
                      <AlertTriangle className="h-5 w-5 text-red-500 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Lý do: {getReasonLabel(report.reason)}
                        </p>
                        {report.description && (
                          <p className="text-sm text-gray-600 mt-1">{report.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm">
                      <p className="text-gray-500 mb-1">Nội dung bị báo cáo:</p>
                      <p className="text-gray-700">
                        {getContentTypeLabel(report.content_type)} ID: {report.content_id}
                      </p>
                    </div>

                    {report.status !== 'pending' && report.resolution_note && (
                      <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm text-gray-700">
                          <strong>Ghi chú xử lý:</strong> {report.resolution_note}
                        </p>
                        {report.reviewer && (
                          <p className="text-xs text-gray-500 mt-1">
                            Bởi: {report.reviewer.name || report.reviewer.email}
                            {' • '}
                            {new Date(report.reviewed_at).toLocaleDateString('vi-VN')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenDetail(report)}
                      className="gap-2"
                    >
                      <Eye className="h-4 w-4" />
                      Xem chi tiết
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {detailModalOpen && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <p className="text-sm text-gray-500">Báo cáo #{selectedReport.id}</p>
                <h3 className="text-lg font-semibold text-gray-900">
                  {getContentTypeLabel(selectedReport.content_type)}
                </h3>
              </div>
              <button onClick={handleCloseDetail} className="text-gray-500 hover:text-gray-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="p-4 border border-gray-100 rounded-lg">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Người báo cáo</p>
                  <p className="text-sm text-gray-900">{selectedReport.reporter?.name || 'Ẩn danh'}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(selectedReport.created_at).toLocaleString('vi-VN')}
                  </p>
                  <p className="text-sm mt-3">
                    <span className="font-semibold">Lý do:</span> {getReasonLabel(selectedReport.reason)}
                  </p>
                  {selectedReport.description && (
                    <p className="text-sm text-gray-600 mt-2">{selectedReport.description}</p>
                  )}
                </div>

                <div className="p-4 border border-gray-100 rounded-lg">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Người đăng nội dung</p>
                  {selectedReportDetails?.author ? (
                    <>
                      <p className="text-sm text-gray-900">
                        {selectedReportDetails.author.name ||
                          selectedReportDetails.author.email ||
                          selectedReportDetails.author.id}
                      </p>
                      {selectedReportDetails.author.email && (
                        <p className="text-xs text-gray-500 break-all">
                          {selectedReportDetails.author.email}
                        </p>
                      )}
                      <div className="mt-3 space-y-1 text-xs text-gray-600">
                        <p>Cảnh báo: {selectedReportDetails.author.warning_count || 0}</p>
                        {selectedReportDetails.author.is_banned && (
                          <p className="text-red-600">
                            Đang bị khóa {selectedReportDetails.author.ban_reason || ''}
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-gray-600">Không xác định</p>
                  )}
                </div>
              </div>

              <div className="p-4 border border-gray-100 rounded-lg">
                <p className="text-sm font-semibold text-gray-700 mb-3">Nội dung bị báo cáo</p>
                {detailLoading ? (
                  <p className="text-sm text-gray-500">Đang tải nội dung...</p>
                ) : selectedReportDetails?.exists ? (
                  <div className="space-y-3">
                    {selectedReportDetails.title && (
                      <h4 className="text-base font-semibold text-gray-900">
                        {selectedReportDetails.title}
                      </h4>
                    )}
                    {selectedReportDetails.html ? (
                      <div
                        className="prose prose-sm max-w-none text-gray-700"
                        dangerouslySetInnerHTML={{ __html: selectedReportDetails.html }}
                      />
                    ) : (
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">
                        {stripHtml(selectedReportDetails.text) || 'Không có nội dung'}
                      </p>
                    )}
                    {selectedReportDetails.context && (
                      <p className="text-xs text-gray-500">
                        {selectedReportDetails.context.label}:{' '}
                        <span className="font-medium text-gray-700">
                          {selectedReportDetails.context.value}
                        </span>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-red-600">Nội dung đã bị xóa hoặc không tồn tại.</p>
                )}
              </div>

              {selectedReport.status === 'pending' ? (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={actionConfig.deleteContent}
                        onChange={() => toggleAction('deleteContent')}
                        disabled={processing}
                        className="mt-1"
                      />
                      Xóa nội dung vi phạm khỏi hệ thống
                    </label>

                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={actionConfig.issueWarning}
                        onChange={() => toggleAction('issueWarning')}
                        disabled={processing || !allowedWarningTypes.includes(selectedReport.content_type)}
                        className="mt-1"
                      />
                      Gửi cảnh báo đến người đăng
                    </label>

                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={actionConfig.tempBan}
                        onChange={() => toggleAction('tempBan')}
                        disabled={processing || !canBanUsers}
                        className="mt-1"
                      />
                      Khóa tài khoản 7 ngày
                    </label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Ghi chú xử lý <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      rows={4}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Ví dụ: Đã xóa nội dung và cảnh cáo người dùng..."
                      disabled={processing}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Lý do từ chối (nếu từ chối)
                    </label>
                    <textarea
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      rows={3}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Không phát hiện vi phạm, nội dung hợp lệ..."
                      disabled={processing}
                    />
                  </div>

                  <div className="flex flex-col gap-3 md:flex-row">
                    <Button
                      onClick={handleResolveReport}
                      disabled={processing || detailLoading}
                      className="flex-1 gap-2"
                    >
                      {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      Xác nhận vi phạm
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={handleRejectReport}
                      disabled={processing || detailLoading}
                      className="flex-1 gap-2"
                    >
                      <X className="h-4 w-4" />
                      Từ chối báo cáo
                    </Button>
                  </div>
                </div>
              ) : (
                <ResolutionSummary report={selectedReport} />
              )}

              <div className="flex justify-end">
                <Button variant="outline" onClick={handleCloseDetail} className="gap-2">
                  Đóng
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function UserReportsView({ user }) {
  const { setupChannel, cleanupChannel } = useRealtime()
  const [activeTab, setActiveTab] = useState('pending')
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ reason: 'all', search: '' })
  const [statusCounts, setStatusCounts] = useState(() => createEmptyCounts())
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState(null)
  const [resolutionNote, setResolutionNote] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [actionConfig, setActionConfig] = useState({ tempBan: false, permanentBan: false })
  const [processing, setProcessing] = useState(false)

  const canBanUsers = user?.role === 'admin'
  const reasonFilter = filters.reason === 'all' ? null : filters.reason

  const fetchReports = useCallback(async () => {
    if (!user) return []
    const status = activeTab === 'all' ? null : activeTab
    return getUserReports({ status, reason: reasonFilter })
  }, [user, activeTab, reasonFilter])

  useEffect(() => {
    let mounted = true

    const loadReports = async () => {
      if (!mounted) return
      setLoading(true)
      try {
        const data = await fetchReports()
        if (mounted) setReports(data)
      } finally {
        if (mounted) setLoading(false)
      }
    }

    loadReports()

    return () => {
      mounted = false
    }
  }, [fetchReports])

  // Realtime subscription for user_reports table
  useEffect(() => {
    if (!user) return

    setupChannel({
      name: 'admin-user-reports',
      table: 'user_reports',
      event: '*',
      onChange: () => {
        // Refetch to get complete report data with relations
        fetchReports().then((data) => {
          setReports(data)
        })
        // Also refresh counts
        getUserReportStatusCounts({ reason: reasonFilter }).then((counts) => {
          setStatusCounts(counts)
        })
      },
    })

    return () => {
      cleanupChannel('admin-user-reports')
    }
  }, [user, fetchReports, setupChannel, cleanupChannel, reasonFilter])

  const fetchStatusCounts = useCallback(async () => {
    if (!user) return createEmptyCounts()
    try {
      return await getUserReportStatusCounts({ reason: reasonFilter })
    } catch (error) {
      console.error('Load user report counts error:', error)
      return createEmptyCounts()
    }
  }, [user, reasonFilter])

  useEffect(() => {
    let mounted = true
    fetchStatusCounts().then((counts) => {
      if (mounted) setStatusCounts(counts)
    })
    return () => {
      mounted = false
    }
  }, [fetchStatusCounts])

  const visibleReports = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    if (!query) return reports

    return reports.filter((report) => {
      const reporterName = report.reporter?.name?.toLowerCase() || ''
      const reportedName = report.reported_user?.name?.toLowerCase() || ''
      const reasonLabel = getReasonLabel(report.reason).toLowerCase()
      const description = report.description?.toLowerCase() || ''

      return (
        reporterName.includes(query) ||
        reportedName.includes(query) ||
        reasonLabel.includes(query) ||
        description.includes(query)
      )
    })
  }, [reports, filters.search])

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  const handleOpenDetail = (report) => {
    setSelectedReport(report)
    setDetailModalOpen(true)
    setResolutionNote(report.status === 'pending' ? '' : report.resolution_note || '')
    setRejectReason('')
    setActionConfig({ tempBan: false })
    setProcessing(false)
  }

  const handleCloseDetail = () => {
    setDetailModalOpen(false)
    setSelectedReport(null)
    setResolutionNote('')
    setRejectReason('')
    setProcessing(false)
  }

  const toggleBanAction = (key) => {
    setActionConfig((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      return next
    })
  }

  const handleResolveUserReport = async () => {
    if (!selectedReport) return
    if (!resolutionNote.trim()) {
      alert('Vui lòng nhập ghi chú xử lý')
      return
    }

    setProcessing(true)
    const result = await resolveUserReport(selectedReport.id, resolutionNote, actionConfig, {
      canBanUser: canBanUsers,
    })
    setProcessing(false)

    if (!result.success) {
      alert(result.error || 'Không thể xử lý báo cáo người dùng')
      return
    }

    setReports((prev) =>
      prev.map((report) =>
        report.id === selectedReport.id
          ? {
              ...report,
              status: 'resolved',
              resolution_note: resolutionNote,
              reviewed_at: new Date().toISOString(),
              reviewer: user ? { name: user.name, email: user.email } : report.reviewer,
            }
          : report
      )
    )

    const counts = await fetchStatusCounts()
    setStatusCounts(counts)
    handleCloseDetail()
    alert('Đã xử lý báo cáo người dùng')
  }

  const handleRejectUserReport = async () => {
    if (!selectedReport) return
    if (!rejectReason.trim()) {
      alert('Vui lòng nhập lý do từ chối')
      return
    }

    setProcessing(true)
    const result = await rejectUserReport(selectedReport.id, rejectReason)
    setProcessing(false)

    if (!result.success) {
      alert(result.error || 'Không thể từ chối báo cáo người dùng')
      return
    }

    setReports((prev) =>
      prev.map((report) =>
        report.id === selectedReport.id
          ? {
              ...report,
              status: 'rejected',
              resolution_note: rejectReason,
              reviewed_at: new Date().toISOString(),
              reviewer: user ? { name: user.name, email: user.email } : report.reviewer,
            }
          : report
      )
    )

    const counts = await fetchStatusCounts()
    setStatusCounts(counts)
    handleCloseDetail()
    alert('Đã từ chối báo cáo người dùng')
  }

  if (loading) {
    return <div>Đang tải báo cáo người dùng...</div>
  }

  const pendingCount = statusCounts.pending
  const resolvedCount = statusCounts.resolved
  const rejectedCount = statusCounts.rejected
  const totalCount = statusCounts.all

  return (
    <div className="mt-12">
      <div className="mb-6">
        <h2 className="text-2xl font-semibold text-gray-900">Báo cáo người dùng</h2>
        <p className="text-gray-600 text-sm">Theo dõi các vi phạm giữa người với người.</p>
      </div>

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
            Chờ xử lý ({pendingCount})
          </button>
          <button
            onClick={() => setActiveTab('resolved')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'resolved'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Đã xử lý ({resolvedCount})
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

      <div className="grid gap-4 md:grid-cols-2 mb-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Lý do báo cáo</label>
          <select
            value={filters.reason}
            onChange={(e) => handleFilterChange('reason', e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {USER_REASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tìm kiếm</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              placeholder="Tên người báo cáo hoặc người bị báo cáo"
              className="w-full border border-gray-300 rounded-md pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {visibleReports.length === 0 ? (
          <p className="text-gray-500">Không có báo cáo nào</p>
        ) : (
          visibleReports.map((report) => (
            <Card key={report.id}>
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  {report.reporter?.image ? (
                    <img
                      src={getImageUrl(report.reporter.image)}
                      alt={report.reporter.name || 'Reporter avatar'}
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-sky-500 flex items-center justify-center text-white font-semibold">
                      {report.reporter?.name?.[0]?.toUpperCase() || '?'}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <span className="text-sm font-medium text-gray-900">
                        {report.reporter?.name || 'Người dùng ẩn danh'}
                      </span>
                      <span className="text-gray-400">→</span>
                      <span className="text-sm font-medium text-gray-900">
                        {report.reported_user?.name || report.reported_user?.email || 'Người bị báo cáo'}
                      </span>
                      <span className="text-sm text-gray-500">•</span>
                      <span className="text-sm text-gray-500">
                        {new Date(report.created_at).toLocaleDateString('vi-VN')}
                      </span>
                      {getStatusBadge(report.status)}
                    </div>

                    <div className="flex items-start gap-2 mb-2">
                      <AlertTriangle className="h-5 w-5 text-red-500 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Lý do: {getReasonLabel(report.reason)}
                        </p>
                        {report.description && (
                          <p className="text-sm text-gray-600 mt-1">{report.description}</p>
                        )}
                      </div>
                    </div>

                    {report.metadata?.evidence && (
                      <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700">
                        <p className="text-gray-500 mb-1">Bằng chứng kèm theo:</p>
                        <p className="whitespace-pre-wrap">{report.metadata.evidence}</p>
                      </div>
                    )}

                    {report.status !== 'pending' && report.resolution_note && (
                      <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm text-gray-700">
                          <strong>Ghi chú xử lý:</strong> {report.resolution_note}
                        </p>
                        {report.reviewer && (
                          <p className="text-xs text-gray-500 mt-1">
                            Bởi: {report.reviewer.name || report.reviewer.email}
                            {' • '}
                            {new Date(report.reviewed_at).toLocaleDateString('vi-VN')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenDetail(report)}
                      className="gap-2"
                    >
                      <Eye className="h-4 w-4" />
                      Xem chi tiết
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {detailModalOpen && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <p className="text-sm text-gray-500">Báo cáo người dùng #{selectedReport.id}</p>
                <h3 className="text-lg font-semibold text-gray-900">Hành vi vi phạm</h3>
              </div>
              <button onClick={handleCloseDetail} className="text-gray-500 hover:text-gray-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="p-4 border border-gray-100 rounded-lg">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Người báo cáo</p>
                  <p className="text-sm text-gray-900">{selectedReport.reporter?.name || 'Ẩn danh'}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(selectedReport.created_at).toLocaleString('vi-VN')}
                  </p>
                  <p className="text-sm mt-3">
                    <span className="font-semibold">Lý do:</span> {getReasonLabel(selectedReport.reason)}
                  </p>
                  {selectedReport.description && (
                    <p className="text-sm text-gray-600 mt-2">{selectedReport.description}</p>
                  )}
                </div>

                <div className="p-4 border border-gray-100 rounded-lg">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Người bị báo cáo</p>
                  <p className="text-sm text-gray-900">
                    {selectedReport.reported_user?.name ||
                      selectedReport.reported_user?.email ||
                      'Không xác định'}
                  </p>
                  {selectedReport.reported_user?.email && (
                    <p className="text-xs text-gray-500 break-all">
                      {selectedReport.reported_user.email}
                    </p>
                  )}
                </div>
              </div>

              {selectedReport.metadata?.context && (
                <div className="p-4 border border-gray-100 rounded-lg">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Ngữ cảnh báo cáo</p>
                  <p className="text-sm text-gray-600 whitespace-pre-wrap">
                    {selectedReport.metadata.context}
                  </p>
                </div>
              )}

              {selectedReport.status === 'pending' ? (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={actionConfig.tempBan}
                        onChange={() => toggleBanAction('tempBan')}
                        disabled={processing || !canBanUsers}
                        className="mt-1"
                      />
                      Khóa tài khoản 7 ngày
                    </label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Ghi chú xử lý <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      rows={4}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Ví dụ: Đã cảnh cáo và khóa tài khoản 7 ngày..."
                      disabled={processing}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Lý do từ chối (nếu cần)
                    </label>
                    <textarea
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      rows={3}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Không đủ bằng chứng, tranh chấp cá nhân..."
                      disabled={processing}
                    />
                  </div>

                  <div className="flex flex-col gap-3 md:flex-row">
                    <Button
                      onClick={handleResolveUserReport}
                      disabled={processing}
                      className="flex-1 gap-2"
                    >
                      {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      Xác nhận vi phạm
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={handleRejectUserReport}
                      disabled={processing}
                      className="flex-1 gap-2"
                    >
                      <X className="h-4 w-4" />
                      Từ chối báo cáo
                    </Button>
                  </div>
                </div>
              ) : (
                <ResolutionSummary report={selectedReport} />
              )}

              <div className="flex justify-end">
                <Button variant="outline" onClick={handleCloseDetail} className="gap-2">
                  Đóng
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ResolutionSummary({ report }) {
  if (!report) return null
  const summary = STATUS_SUMMARY[report.status] || STATUS_SUMMARY.default
  const StatusIcon = summary.Icon

  return (
    <div className={`p-4 border rounded-lg ${summary.container}`}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5">
          <StatusIcon className={`h-5 w-5 ${summary.accent}`} />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900">{summary.title}</p>
          <p className="text-sm text-gray-600">{summary.description}</p>
        </div>
      </div>

      <div className="mt-3 text-xs text-gray-500 space-y-1">
        <p>
          <span className="font-semibold">Trạng thái:</span>{' '}
          {report.status === 'resolved' ? 'Đã chấp nhận báo cáo' : 'Đã từ chối báo cáo'}
        </p>
        {report.reviewer && (
          <p>
            <span className="font-semibold">Người xử lý:</span>{' '}
            {report.reviewer.name || report.reviewer.email}
          </p>
        )}
        {report.reviewed_at && (
          <p>
            <span className="font-semibold">Thời gian:</span>{' '}
            {new Date(report.reviewed_at).toLocaleString('vi-VN')}
          </p>
        )}
      </div>

      <div className="mt-4 rounded-lg bg-white/70 px-3 py-2 border border-white/60">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Ghi chú xử lý</p>
        <p className="text-sm text-gray-700 mt-1">{report.resolution_note || 'Không có ghi chú'}</p>
      </div>
    </div>
  )
}
