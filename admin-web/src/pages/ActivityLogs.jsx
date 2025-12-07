import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Download, Filter, Loader2, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import Input from '../components/ui/Input'
import { getImageUrl } from '../lib/utils'
import { downloadCSV, exportLogsToCSV, getActivityLogsPaginated, getAllActivityLogsForExport } from '../services/statsService'

const PAGE_SIZE = 25

const ACTION_NAMES = {
  approve_question: 'Duyệt câu hỏi',
  reject_question: 'Từ chối câu hỏi',
  delete_post: 'Xóa bài viết',
  delete_comment: 'Xóa bình luận',
  delete_question: 'Xóa câu hỏi',
  delete_answer: 'Xóa câu trả lời',
  issue_warning: 'Gửi cảnh báo',
  ban_user: 'Ban user',
  unban_user: 'Unban user',
  auto_ban_user: 'Tự động ban',
  resolve_report: 'Xử lý report',
  reject_report: 'Từ chối report',
  change_role: 'Đổi role',
  create_user: 'Tạo user',
  update_user: 'Cập nhật user',
  delete_user: 'Xóa user',
  create_category: 'Tạo chủ đề',
  update_category: 'Cập nhật chủ đề',
  delete_category: 'Xóa chủ đề',
  create_tag: 'Tạo tag',
  update_tag: 'Cập nhật tag',
  delete_tag: 'Xóa tag',
  create_faculty: 'Tạo khoa',
  update_faculty: 'Cập nhật khoa',
  delete_faculty: 'Xóa khoa',
}

const getActionColor = (action) => {
  if (action.includes('delete') || action.includes('ban')) return 'text-red-600'
  if (action.includes('approve') || action.includes('unban')) return 'text-green-600'
  if (action.includes('reject')) return 'text-orange-600'
  if (action.includes('warning')) return 'text-yellow-600'
  if (action.includes('create')) return 'text-blue-600'
  return 'text-gray-600'
}

export default function ActivityLogs() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(0)

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('all')

  // Available actions for filter dropdown - Use all possible actions from ACTION_NAMES
  const availableActions = Object.keys(ACTION_NAMES).sort()

  // Build filter object for API
  const buildFilters = useCallback(() => {
    const filters = {}

    if (actionFilter !== 'all') {
      filters.action = actionFilter
    }

    if (dateFilter !== 'all') {
      const now = new Date()
      const filterDate = new Date()

      switch (dateFilter) {
        case 'today':
          filterDate.setHours(0, 0, 0, 0)
          break
        case 'week':
          filterDate.setDate(now.getDate() - 7)
          break
        case 'month':
          filterDate.setMonth(now.getMonth() - 1)
          break
        case '3months':
          filterDate.setMonth(now.getMonth() - 3)
          break
        default:
          break
      }

      if (dateFilter !== 'all') {
        filters.startDate = filterDate.toISOString()
      }
    }

    return filters
  }, [actionFilter, dateFilter])

  // Load logs with pagination
  const loadLogs = useCallback(async (page = 1) => {
    setLoading(true)
    const filters = buildFilters()
    const result = await getActivityLogsPaginated(filters, page, PAGE_SIZE)

    setLogs(result.data)
    setTotalCount(result.totalCount)
    setTotalPages(result.totalPages)
    setCurrentPage(result.currentPage)

    setLoading(false)
  }, [buildFilters])

  // Initial load
  useEffect(() => {
    loadLogs(1)
  }, [loadLogs])

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1)
    loadLogs(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter, dateFilter])

  // Filter logs by search query (client-side)
  const filteredLogs = logs.filter((log) => {
    if (!searchQuery) return true
    const query = searchQuery.toLowerCase()
    return (
      log.moderator?.name?.toLowerCase().includes(query) ||
      log.moderator?.email?.toLowerCase().includes(query) ||
      log.action?.toLowerCase().includes(query) ||
      log.target_type?.toLowerCase().includes(query) ||
      log.target_id?.toLowerCase().includes(query)
    )
  })

  // Handle page change
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      loadLogs(newPage)
    }
  }

  // Export current page
  const handleExportCurrentPage = () => {
    const csvContent = exportLogsToCSV(filteredLogs)
    const filename = `activity_logs_page${currentPage}_${new Date().toISOString().split('T')[0]}.csv`
    downloadCSV(csvContent, filename)
    alert(`Da export ${filteredLogs.length} logs (trang ${currentPage})!`)
  }

  // Export all logs
  const handleExportAll = async () => {
    if (!confirm(`Ban co chac muon export tat ca ${totalCount} logs? Qua trinh nay co the mat vai giay.`)) {
      return
    }

    setExporting(true)
    try {
      const filters = buildFilters()
      const allLogs = await getAllActivityLogsForExport(filters)
      const csvContent = exportLogsToCSV(allLogs)
      const filename = `activity_logs_all_${new Date().toISOString().split('T')[0]}.csv`
      downloadCSV(csvContent, filename)
      alert(`Da export ${allLogs.length} logs!`)
    } catch (error) {
      console.error('Export error:', error)
      alert('Loi khi export logs')
    } finally {
      setExporting(false)
    }
  }

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages = []
    const maxVisible = 5

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i)
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i)
        pages.push('...')
        pages.push(totalPages)
      } else if (currentPage >= totalPages - 2) {
        pages.push(1)
        pages.push('...')
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i)
      } else {
        pages.push(1)
        pages.push('...')
        for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i)
        pages.push('...')
        pages.push(totalPages)
      }
    }

    return pages
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Nhật ký hoạt động</h1>
          <p className="text-gray-600 mt-1">Theo dõi tất cả hành động của moderators</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportCurrentPage} className="gap-2" disabled={loading}>
            <Download className="h-4 w-4" />
            Export trang này
          </Button>
          <Button onClick={handleExportAll} className="gap-2" disabled={loading || exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Export tất cả ({totalCount})
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="grid gap-4 md:grid-cols-3">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                type="text"
                placeholder="Tim kiem moderator, action..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Action Filter */}
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Tất cả hành động</option>
                {availableActions.map((action) => (
                  <option key={action} value={action}>
                    {ACTION_NAMES[action] || action}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Filter */}
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Tất cả thời gian</option>
              <option value="today">Hôm nay</option>
              <option value="week">7 ngày qua</option>
              <option value="month">30 ngày qua</option>
              <option value="3months">90 ngày qua</option>
            </select>
          </div>

          {/* Stats */}
          <div className="mt-4 flex items-center gap-4 text-sm text-gray-600">
            <span>
              Tổng: <strong>{totalCount}</strong> logs
            </span>
            <span>|</span>
            <span>
              Trang <strong>{currentPage}</strong> / {totalPages}
            </span>
            <span>|</span>
            <span>
              Hiển thị: <strong>{filteredLogs.length}</strong> / {PAGE_SIZE} logs
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Loading State */}
      {loading ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" />
            <p className="text-gray-500 mt-2">Đang tải...</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Logs List */}
          <div className="space-y-3">
            {filteredLogs.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-gray-500">Không tìm thấy log nào</p>
                </CardContent>
              </Card>
            ) : (
              filteredLogs.map((log) => (
                <Card key={log.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4">
                      {/* Moderator Avatar */}
                      {log.moderator?.image ? (
                        <img
                          src={getImageUrl(log.moderator.image)}
                          alt={log.moderator.name}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-purple-400 to-blue-500 flex items-center justify-center text-white font-semibold text-sm">
                          {log.moderator?.name?.[0]?.toUpperCase() ||
                            log.moderator?.email?.[0]?.toUpperCase() ||
                            '?'}
                        </div>
                      )}

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-gray-900">
                            {log.moderator?.name || log.moderator?.email || 'Unknown'}
                          </span>
                          {log.moderator?.role && (
                            <Badge variant="outline" className="text-xs">
                              {log.moderator.role === 'admin'
                                ? 'Admin'
                                : log.moderator.role === 'content_moderator'
                                ? 'Content Mod'
                                : log.moderator.role === 'forum_moderator'
                                ? 'Forum Mod'
                                : 'User'}
                            </Badge>
                          )}
                          <span className="text-gray-500">-</span>
                          <span className={`font-medium ${getActionColor(log.action)}`}>
                            {ACTION_NAMES[log.action] || log.action}
                          </span>
                        </div>

                        {/* Details */}
                        <div className="mt-1 flex items-center gap-3 text-sm text-gray-600">
                          {log.target_type && (
                            <span>
                              Target: {log.target_type} #{log.target_id}
                            </span>
                          )}
                          {log.details && Object.keys(log.details).length > 0 && (
                            <>
                              <span>-</span>
                              <span className="text-gray-500 truncate max-w-md">
                                {JSON.stringify(log.details).length > 100
                                  ? JSON.stringify(log.details).substring(0, 100) + '...'
                                  : JSON.stringify(log.details)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Timestamp */}
                      <div className="text-right">
                        <div className="text-sm text-gray-900 font-medium">
                          {new Date(log.created_at).toLocaleDateString('vi-VN')}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(log.created_at).toLocaleTimeString('vi-VN')}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <Card className="mt-6">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600">
                    Hiển thị {(currentPage - 1) * PAGE_SIZE + 1} -{' '}
                    {Math.min(currentPage * PAGE_SIZE, totalCount)} trong tổng số {totalCount} logs
                  </p>

                  <div className="flex items-center gap-1">
                    {/* First Page */}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(1)}
                      disabled={currentPage === 1}
                      className="px-2"
                    >
                      <ChevronsLeft className="h-4 w-4" />
                    </Button>

                    {/* Previous Page */}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="px-2"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>

                    {/* Page Numbers */}
                    {getPageNumbers().map((page, index) =>
                      page === '...' ? (
                        <span key={`ellipsis-${index}`} className="px-2 text-gray-500">
                          ...
                        </span>
                      ) : (
                        <Button
                          key={page}
                          variant={currentPage === page ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => handlePageChange(page)}
                          className="min-w-[36px]"
                        >
                          {page}
                        </Button>
                      )
                    )}

                    {/* Next Page */}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                      className="px-2"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>

                    {/* Last Page */}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(totalPages)}
                      disabled={currentPage === totalPages}
                      className="px-2"
                    >
                      <ChevronsRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}