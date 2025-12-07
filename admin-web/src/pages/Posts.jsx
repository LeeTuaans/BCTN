import { AlertTriangle, Calendar, Eye, Flag, Globe, Lock, MessageSquare, Search, Trash2, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import Input from '../components/ui/Input'
import { MediaPreview } from '../components/ui/MediaViewer'
import { getWarningContentTypes } from '../config/routes'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { getImageUrl, stripHtml } from '../lib/utils'
import { deleteComment, deletePost, getAllComments, getAllPosts } from '../services/postService'
import { issueWarning } from '../services/warningService'

export default function Posts() {
  const [activeTab, setActiveTab] = useState('posts')
  const [posts, setPosts] = useState([])
  const [filteredPosts, setFilteredPosts] = useState([])
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const { user } = useAuth()

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // all, reported, normal
  const [dateFilter, setDateFilter] = useState('all') // all, today, week, month

  const allowedWarningTypes = useMemo(() => (
    user ? getWarningContentTypes(user.role) : []
  ), [user])

  // Warning dialog
  const [showWarningDialog, setShowWarningDialog] = useState(false)
  const [warningTarget, setWarningTarget] = useState(null)
  const [warningReason, setWarningReason] = useState('spam')
  const [warningDescription, setWarningDescription] = useState('')

  const loadData = async () => {
    setLoading(true)
    if (activeTab === 'posts') {
      const data = await getAllPosts()
      
      // Lấy số lượng reports cho mỗi post
      const postsWithReports = await Promise.all(
        (data || []).map(async (post) => {
          const { count } = await supabase
            .from('reports')
            .select('*', { count: 'exact', head: true })
            .eq('content_type', 'post')
            .eq('content_id', post.id)
            .eq('status', 'pending')

          return {
            ...post,
            reportCount: count || 0
          }
        })
      )
      
      setPosts(postsWithReports)
      setFilteredPosts(postsWithReports)
    } else {
      const data = await getAllComments()
      setComments(data)
    }
    setLoading(false)
  }

  // Filter posts
  useEffect(() => {
    let filtered = [...posts]

    // Search filter (by user name or email)
    if (searchQuery) {
      filtered = filtered.filter(post =>
        post.body?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        post.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        post.user?.email?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }

    // Status filter
    if (statusFilter === 'reported') {
      filtered = filtered.filter(post => post.reportCount > 0)
    } else if (statusFilter === 'normal') {
      filtered = filtered.filter(post => post.reportCount === 0)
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
      
      filtered = filtered.filter(post => {
        const postDate = new Date(post.created_at)
        return postDate >= startDate
      })
    }

    setFilteredPosts(filtered)
  }, [searchQuery, statusFilter, dateFilter, posts])

  useEffect(() => {
     
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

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

  const handleDeletePost = async (postId, userId) => {
    if (!confirm('Bạn có chắc muốn xóa bài viết này?')) return

    const result = await deletePost(postId)
    if (result.success) {
      setPosts(posts.filter(p => p.id !== postId))
      alert('Đã xóa bài viết!')
      
      // Ask if want to issue warning
      if (confirm('Bạn có muốn gửi cảnh báo cho user này?')) {
        if (!allowedWarningTypes.includes('post')) {
          alert('Bạn không có quyền gửi cảnh báo cho bài viết.')
        } else {
          setWarningTarget({ type: 'post', id: postId, userId })
          setShowWarningDialog(true)
        }
      }
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleDeleteComment = async (commentId, userId) => {
    if (!confirm('Bạn có chắc muốn xóa bình luận này?')) return

    const result = await deleteComment(commentId)
    if (result.success) {
      setComments(comments.filter(c => c.id !== commentId))
      alert('Đã xóa bình luận!')
      
      // Ask if want to issue warning
      if (confirm('Bạn có muốn gửi cảnh báo cho user này?')) {
        if (!allowedWarningTypes.includes('comment')) {
          alert('Bạn không có quyền gửi cảnh báo cho bình luận.')
        } else {
          setWarningTarget({ type: 'comment', id: commentId, userId })
          setShowWarningDialog(true)
        }
      }
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleIssueWarning = async () => {
    if (!warningTarget) {
      return
    }

    if (!warningDescription.trim()) {
      alert('Vui lòng nhập mô tả!')
      return
    }

    const result = await issueWarning(
      warningTarget.userId,
      warningTarget.type,
      warningTarget.id,
      warningReason,
      warningDescription,
      { allowedContentTypes: allowedWarningTypes }
    )

    if (result.success) {
      setShowWarningDialog(false)
      setWarningTarget(null)
      setWarningReason('spam')
      setWarningDescription('')
      
      if (result.autoBanned) {
        alert(`Đã gửi cảnh báo! User đã bị tự động ban (${result.newWarningCount} cảnh báo)`)
      } else {
        alert(`Đã gửi cảnh báo! (${result.newWarningCount}/5)`)
      }
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  if (loading) {
    return <div className="p-8">Đang tải...</div>
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Quản lý nội dung</h1>
        <p className="text-gray-600 mt-1">Kiểm duyệt posts và comments</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex gap-8">
          <button
            onClick={() => setActiveTab('posts')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'posts'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Bài viết ({filteredPosts.length}/{posts.length})
          </button>
        </nav>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border p-4 mb-6">
        <div className="grid gap-4 md:grid-cols-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Tìm theo nội dung hoặc người dùng..."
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

      {/* Posts Tab */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          {filteredPosts.length === 0 ? (
            <p className="text-gray-500">Không tìm thấy bài viết nào</p>
          ) : (
            filteredPosts.map((post) => (
              <Card key={post.id}>
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    {/* Avatar */}
                    {post.user?.image ? (
                      <img
                        src={getImageUrl(post.user.image)}
                        alt={post.user.name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-semibold">
                        {post.user?.name?.[0]?.toUpperCase() || '?'}
                      </div>
                    )}

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-sm font-medium text-gray-900">
                          {post.user?.name || 'Unknown'}
                        </span>
                        <span className="text-sm text-gray-500">•</span>
                        <span className="text-sm text-gray-500">
                          {formatDate(post.created_at)}
                        </span>
                        <span className="text-sm text-gray-500">•</span>
                        {post.reportCount > 0 ? (
                          <Badge variant="destructive" className="gap-1">
                            <Flag className="h-3 w-3" />
                            {post.reportCount} báo cáo
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-green-600 border-green-300">Bình thường</Badge>
                        )}
                        <span className="text-sm text-gray-500">•</span>
                        {post.visibility === 'private' ? (
                          <span className="flex items-center gap-1 text-sm text-orange-600" title="Riêng tư">
                            <Lock className="h-3.5 w-3.5" />
                          </span>
                        ) : post.visibility === 'friends' ? (
                          <span className="flex items-center gap-1 text-sm text-blue-600" title="Bạn bè">
                            <Users className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-sm text-green-600" title="Công khai">
                            <Globe className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-gray-700 whitespace-pre-wrap line-clamp-3">{stripHtml(post.body)}</p>
                      
                      {post.file && (
                        <div className="mt-2">
                          <MediaPreview 
                            file={post.file} 
                            alt="Post media"
                            className="max-h-40 rounded-lg object-cover"
                          />
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/posts/${post.id}`)}
                        className="gap-2"
                      >
                        <Eye className="h-4 w-4" />
                        Xem
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                        disabled={!allowedWarningTypes.includes('post')}
                        onClick={() => {
                          if (!allowedWarningTypes.includes('post')) {
                            alert('Bạn không có quyền gửi cảnh báo cho bài viết.')
                            return
                          }
                          setWarningTarget({ type: 'post', id: post.id, userId: post.userId || post.user?.id })
                          setShowWarningDialog(true)
                        }}
                      >
                        <AlertTriangle className="h-4 w-4" />
                        Cảnh báo
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeletePost(post.id, post.userId)}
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
      )}

      {/* Comments Tab */}
      {activeTab === 'comments' && (
        <div className="space-y-4">
          {comments.length === 0 ? (
            <p className="text-gray-500">Chưa có bình luận nào</p>
          ) : (
            comments.map((comment) => (
              <Card key={comment.id}>
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    {/* Avatar */}
                    {comment.user?.image ? (
                      <img
                        src={getImageUrl(comment.user.image)}
                        alt={comment.user.name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-semibold">
                        {comment.user?.name?.[0]?.toUpperCase() || '?'}
                      </div>
                    )}

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-sm font-medium text-gray-900">
                          {comment.user?.name || 'Unknown'}
                        </span>
                        <span className="text-sm text-gray-500">•</span>
                        <span className="text-sm text-gray-500">
                          {new Date(comment.created_at).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                      <p className="text-gray-700 whitespace-pre-wrap">{stripHtml(comment.body)}</p>
                      
                      {comment.post && (
                        <div className="mt-2 p-2 bg-gray-50 rounded border-l-2 border-gray-300">
                          <div className="flex items-center gap-1 text-xs text-gray-500 mb-1">
                            <MessageSquare className="h-3 w-3" />
                            Bình luận trong bài viết:
                          </div>
                          <p className="text-sm text-gray-600 line-clamp-2">{stripHtml(comment.post.body)}</p>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteComment(comment.id, comment.userId)}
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
      )}

      {/* Warning Dialog */}
      {showWarningDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="h-6 w-6 text-yellow-600" />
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
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                onClick={handleIssueWarning}
                className="flex-1"
              >
                Gửi cảnh báo
              </Button>
              <Button
                onClick={() => {
                  setShowWarningDialog(false)
                  setWarningTarget(null)
                  setWarningReason('spam')
                  setWarningDescription('')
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