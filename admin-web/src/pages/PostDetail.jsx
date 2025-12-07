import { ArrowLeft, Calendar, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import MediaViewer from '../components/ui/MediaViewer'
import { getImageUrl, stripHtml } from '../lib/utils'
import { deletePost, getCommentsByPostId, getPostById } from '../services/postService'

export default function PostDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [post, setPost] = useState(null)
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [commentsLoading, setCommentsLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)

  const postId = useMemo(() => Number(id), [id])

  useEffect(() => {
    if (!postId) return
    const fetchPost = async () => {
      setLoading(true)
      const data = await getPostById(postId)
      setPost(data)
      setLoading(false)
    }

    fetchPost()
  }, [postId])

  useEffect(() => {
    if (!postId) return
    const fetchComments = async () => {
      setCommentsLoading(true)
      const data = await getCommentsByPostId(postId)
      setComments(data)
      setCommentsLoading(false)
    }

    fetchComments()
  }, [postId])

  const handleDeletePost = async () => {
    if (!post) return
    if (!confirm('Bạn có chắc muốn xóa bài viết này?')) return

    setActionLoading(true)
    const result = await deletePost(post.id)
    setActionLoading(false)

    if (result.success) {
      alert('Đã xóa bài viết!')
      navigate('/admin/posts')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  if (!postId) {
    return (
      <div className="p-8">
        <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Quay lại
        </Button>
        <p>Thiếu mã bài viết</p>
      </div>
    )
  }

  if (loading) {
    return <div className="p-8">Đang tải bài viết...</div>
  }

  if (!post) {
    return (
      <div className="p-8">
        <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Quay lại
        </Button>
        <p>Không tìm thấy bài viết</p>
      </div>
    )
  }

  const likeCount = post.like_count ?? post.likes ?? 0
  const commentCount = post.comment_count ?? comments.length ?? 0

  return (
    <div className="p-8">
      <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate(-1)}>
        <ArrowLeft className="h-4 w-4 mr-2" />
        Quay lại
      </Button>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Chi tiết bài viết</h1>
          <p className="text-gray-600 mt-1">ID: {post.id}</p>
        </div>
        <Button
          variant="destructive"
          onClick={handleDeletePost}
          disabled={actionLoading}
          className="gap-2"
        >
          <Trash2 className="h-4 w-4" />
          Xóa bài viết
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mt-8">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nội dung bài viết</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 mb-6">
              {post.user?.image ? (
                <img
                  src={getImageUrl(post.user.image)}
                  alt={post.user?.name}
                  className="h-14 w-14 rounded-full object-cover"
                />
              ) : (
                <div className="h-14 w-14 rounded-full bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center text-white text-xl font-semibold">
                  {post.user?.name?.[0]?.toUpperCase() || 'U'}
                </div>
              )}
              <div>
                <p className="font-semibold text-gray-900">{post.user?.name || 'Unknown user'}</p>
                <p className="text-sm text-gray-500">{post.user?.email}</p>
                <div className="flex items-center gap-2 text-sm text-gray-500 mt-1">
                  <Calendar className="h-4 w-4" />
                  {new Date(post.created_at).toLocaleString('vi-VN')}
                </div>
              </div>
            </div>

            <p className="whitespace-pre-wrap text-gray-800 leading-relaxed">{stripHtml(post.body)}</p>

            {post.file && (
              <div className="mt-4">
                <MediaViewer 
                  file={post.file} 
                  alt="Post media"
                  mediaClassName="max-h-96 rounded-xl border border-gray-100 cursor-pointer"
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Thống kê</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Lượt thích</span>
                <span className="text-lg font-semibold text-gray-900">{likeCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Bình luận</span>
                <span className="text-lg font-semibold text-gray-900">{commentCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Trạng thái</span>
                <span className="text-sm font-medium text-gray-900">
                  {post.visibility || 'public'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Bình luận ({comments.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {commentsLoading ? (
            <p className="text-gray-500">Đang tải bình luận...</p>
          ) : comments.length === 0 ? (
            <p className="text-gray-500">Chưa có bình luận nào</p>
          ) : (
            <div className="space-y-4">
              {comments.map((comment) => {
                const replies = comment.replies || []
                return (
                  <div key={comment.id} className="rounded-lg border p-4">
                    <div className="flex items-center gap-3 mb-2">
                      {comment.user?.image ? (
                        <img
                          src={getImageUrl(comment.user.image)}
                          alt={comment.user?.name}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-semibold">
                          {comment.user?.name?.[0]?.toUpperCase() || 'U'}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{comment.user?.name || 'User'}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(comment.created_at).toLocaleString('vi-VN')}
                        </p>
                      </div>
                    </div>
                    <p className="text-gray-800 text-sm whitespace-pre-wrap">{stripHtml(comment.text)}</p>

                    {replies.length > 0 && (
                      <div className="mt-4 space-y-3 border-l-2 border-gray-100 pl-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                          {replies.length} phản hồi
                        </p>
                        {replies.map((reply) => (
                          <div key={reply.id} className="rounded-lg bg-gray-50 p-3">
                            <div className="flex items-start gap-3">
                              {reply.user?.image ? (
                                <img
                                  src={getImageUrl(reply.user.image)}
                                  alt={reply.user?.name}
                                  className="h-8 w-8 rounded-full object-cover"
                                />
                              ) : (
                                <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-sm font-semibold">
                                  {reply.user?.name?.[0]?.toUpperCase() || 'R'}
                                </div>
                              )}
                              <div>
                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                  <span className="font-semibold text-gray-900">{reply.user?.name || 'User'}</span>
                                  <span className="text-xs text-gray-400">
                                    {new Date(reply.created_at).toLocaleString('vi-VN')}
                                  </span>
                                </div>
                                <p className="mt-1 text-sm text-gray-700 whitespace-pre-wrap">{stripHtml(reply.text)}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
