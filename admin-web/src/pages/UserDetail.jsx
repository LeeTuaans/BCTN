import { AlertTriangle, ArrowLeft, Ban, Calendar, Edit, Mail, Trash2, Unlock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import Input from '../components/ui/Input'
import { getImageUrl } from '../lib/utils'
import { banUser, deleteUser, getUserActivityStats, getUserById, unbanUser, updateUser, updateUserRole } from '../services/userService'
import { getUserWarnings } from '../services/warningService'

export default function UserDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [stats, setStats] = useState(null)
  const [warnings, setWarnings] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)

  // Ban dialog
  const [showBanDialog, setShowBanDialog] = useState(false)
  const [banReason, setBanReason] = useState('')
  const [banDuration, setBanDuration] = useState(7)

  // Role change
  const [showRoleDialog, setShowRoleDialog] = useState(false)
  const [newRole, setNewRole] = useState('')
  
  // Edit dialog
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [editData, setEditData] = useState({
    name: '',
    phoneNumber: '',
    address: '',
    bio: ''
  })

  const loadUserData = async () => {
    setLoading(true)
    const [userData, statsData, warningsData] = await Promise.all([
      getUserById(id),
      getUserActivityStats(id),
      getUserWarnings(id)
    ])
    setUser(userData)
    setStats(statsData)
    setWarnings(warningsData)
    setLoading(false)
  }

  useEffect(() => {
     
    loadUserData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const handleBanUser = async () => {
    if (!banReason.trim()) {
      alert('Vui lòng nhập lý do ban!')
      return
    }

    setActionLoading(true)
    const result = await banUser(id, banReason, banDuration)
    setActionLoading(false)

    if (result.success) {
      setShowBanDialog(false)
      setBanReason('')
      loadUserData()
      alert('Đã ban user thành công!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleUnbanUser = async () => {
    if (!confirm('Bạn có chắc muốn unban user này?')) return

    setActionLoading(true)
    const result = await unbanUser(id)
    setActionLoading(false)

    if (result.success) {
      loadUserData()
      alert('Đã unban user thành công!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleChangeRole = async () => {
    if (!newRole) {
      alert('Vui lòng chọn role!')
      return
    }

    if (!confirm(`Bạn có chắc muốn đổi role thành ${newRole}?`)) return

    setActionLoading(true)
    const result = await updateUserRole(id, newRole)
    setActionLoading(false)

    if (result.success) {
      setShowRoleDialog(false)
      setNewRole('')
      loadUserData()
      alert('Đã đổi role thành công!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleEditUser = async () => {
    if (!editData.name?.trim()) {
      alert('Vui lòng nhập tên!')
      return
    }

    setActionLoading(true)
    const result = await updateUser(id, editData)
    setActionLoading(false)

    if (result.success) {
      setShowEditDialog(false)
      loadUserData()
      alert('Cập nhật thông tin thành công!')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  const handleDeleteUser = async () => {
    if (!confirm('⚠️ BẠN CÓ CHẮC MUỐN XÓA USER NÀY?\n\nHành động này không thể hoàn tác. Tất cả dữ liệu của user sẽ bị xóa vĩnh viễn.')) return
    
    if (!confirm('XÁC NHẬN LẦN CUỐI: Xóa user ' + user.email + '?')) return

    setActionLoading(true)
    const result = await deleteUser(id)
    setActionLoading(false)

    if (result.success) {
      alert('Đã xóa user thành công!')
      navigate('/admin/users')
    } else {
      alert('Lỗi: ' + result.error)
    }
  }

  if (loading) {
    return <div className="p-8">Đang tải...</div>
  }

  if (!user) {
    return <div className="p-8">Không tìm thấy user</div>
  }

  const getRoleBadgeVariant = (role) => {
    switch (role) {
      case 'admin': return 'destructive'
      case 'content_moderator': return 'default'
      case 'forum_moderator': return 'default'
      default: return 'secondary'
    }
  }

  const getRoleLabel = (role) => {
    switch (role) {
      case 'admin': return 'Admin'
      case 'content_moderator': return 'Content Moderator'
      case 'forum_moderator': return 'Forum Moderator'
      default: return 'User'
    }
  }

  return (
    <div className="p-8">
      <Link to="/admin/users">
        <Button variant="ghost" size="sm" className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Quay lại
        </Button>
      </Link>

      <h1 className="text-3xl font-bold text-gray-900 mb-8">Chi tiết người dùng</h1>

      {/* Action Buttons */}
      <div className="flex gap-3 mb-6">
        <Button
          onClick={() => {
            setEditData({
              name: user.name || '',
              phoneNumber: user.phoneNumber || '',
              address: user.address || '',
              bio: user.bio || ''
            })
            setShowEditDialog(true)
          }}
          variant="outline"
          className="gap-2"
        >
          <Edit className="h-4 w-4" />
          Sửa thông tin
        </Button>
        <Button
          onClick={handleDeleteUser}
          variant="destructive"
          className="gap-2"
          disabled={actionLoading}
        >
          <Trash2 className="h-4 w-4" />
          Xóa user
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* User Info Card */}
        <Card className="md:col-span-1 overflow-hidden">
          {/* Cover Image */}
          <div className="relative h-32 bg-gradient-to-r from-blue-400 to-purple-500">
            {user.coverImage && (
              <img
                src={getImageUrl(user.coverImage)}
                alt="Cover"
                className="w-full h-full object-cover"
              />
            )}
          </div>
          
          <CardHeader className="pt-0">
            <CardTitle className="sr-only">Thông tin cá nhân</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-col items-center text-center mb-6 -mt-14">
              {user.image ? (
                <img
                  src={getImageUrl(user.image)}
                  alt={user.name || 'User'}
                  className="w-28 h-28 rounded-full object-cover border-4 border-white shadow-lg"
                />
              ) : (
                <div className="w-28 h-28 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-4xl font-bold border-4 border-white shadow-lg">
                  {user.name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || '?'}
                </div>
              )}
              <h2 className="text-xl font-bold text-gray-900 mt-3">{user.name || 'Chưa đặt tên'}</h2>
              <Badge variant={getRoleBadgeVariant(user.role)} className="mt-2">
                {getRoleLabel(user.role)}
              </Badge>
            </div>

            <div className="space-y-3">
              <div className="flex items-start gap-3 text-sm">
                <Mail className="h-5 w-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-500">Email</p>
                  <p className="text-gray-900 font-medium">{user.email || 'Không có'}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 text-sm">
                <Calendar className="h-5 w-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-500">Ngày tham gia</p>
                  <p className="text-gray-900 font-medium">
                    {new Date(user.created_at).toLocaleDateString('vi-VN')}
                  </p>
                </div>
              </div>

              {user.phoneNumber && (
                <div className="flex items-start gap-3 text-sm">
                  <p className="text-gray-500">Số điện thoại:</p>
                  <p className="text-gray-900 font-medium">{user.phoneNumber}</p>
                </div>
              )}

              {user.address && (
                <div className="flex items-start gap-3 text-sm">
                  <p className="text-gray-500">Địa chỉ:</p>
                  <p className="text-gray-900 font-medium">{user.address}</p>
                </div>
              )}

              {user.bio && (
                <div className="mt-4">
                  <p className="text-gray-500 text-sm mb-1">Bio:</p>
                  <p className="text-gray-700 text-sm">{user.bio}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right Column */}
        <div className="md:col-span-2 space-y-6">
          {/* Account Status */}
          <Card>
            <CardHeader>
              <CardTitle>Trạng thái tài khoản</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Status Badge */}
                <div>
                  {user.is_banned ? (
                    <div>
                      <Badge variant="destructive" className="gap-1 mb-2">
                        <Ban className="h-3 w-3" />
                        Đã bị khóa
                      </Badge>
                      <p className="text-sm text-gray-600">
                        Lý do: {user.ban_reason || 'Không rõ'}
                      </p>
                      {user.ban_expires_at && (
                        <p className="text-sm text-gray-600">
                          Hết hạn: {new Date(user.ban_expires_at).toLocaleString('vi-VN')}
                        </p>
                      )}
                    </div>
                  ) : (
                    <Badge variant="outline" className="gap-1">
                      <Unlock className="h-3 w-3" />
                      Bình thường
                    </Badge>
                  )}
                </div>

                {/* Warning Count */}
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <AlertTriangle className="h-5 w-5 text-yellow-600" />
                    <span className="font-semibold text-gray-900">Cảnh báo</span>
                  </div>
                  <p className="text-2xl font-bold text-gray-900">
                    {user.warning_count || 0} / 5
                  </p>
                  <p className="text-sm text-gray-600 mt-1">
                    {user.warning_count >= 5 ? 'Đã đạt giới hạn' : `Còn ${5 - (user.warning_count || 0)} cảnh báo`}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex gap-3">
                  {user.is_banned ? (
                    <Button
                      onClick={handleUnbanUser}
                      disabled={actionLoading}
                      className="gap-2"
                    >
                      <Unlock className="h-4 w-4" />
                      Mở khóa
                    </Button>
                  ) : (
                    <Button
                      onClick={() => setShowBanDialog(true)}
                      variant="destructive"
                      disabled={actionLoading}
                      className="gap-2"
                    >
                      <Ban className="h-4 w-4" />
                      Khóa tài khoản
                    </Button>
                  )}

                  <Button
                    onClick={() => {
                      setNewRole(user.role)
                      setShowRoleDialog(true)
                    }}
                    variant="outline"
                    disabled={actionLoading}
                  >
                    Đổi vai trò
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Activity Stats */}
          {stats && (
            <Card>
              <CardHeader>
                <CardTitle>Thống kê hoạt động</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-blue-50 rounded-lg p-4 text-center">
                    <p className="text-3xl font-bold text-blue-600">{stats.postsCount}</p>
                    <p className="text-sm text-gray-600 mt-1">Bài viết</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-4 text-center">
                    <p className="text-3xl font-bold text-purple-600">{stats.questionsCount}</p>
                    <p className="text-sm text-gray-600 mt-1">Câu hỏi</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4 text-center">
                    <p className="text-3xl font-bold text-green-600">{stats.answersCount}</p>
                    <p className="text-sm text-gray-600 mt-1">Câu trả lời</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Warnings History */}
          <Card>
            <CardHeader>
              <CardTitle>Lịch sử cảnh báo ({warnings.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {warnings.length === 0 ? (
                <p className="text-gray-500">Chưa có cảnh báo nào</p>
              ) : (
                <div className="space-y-4">
                  {warnings.map((warning) => (
                    <div key={warning.id} className="border-b pb-4 last:border-0">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <span className="font-semibold text-gray-900">
                            {warning.reason}
                          </span>
                          <span className="text-gray-500 text-sm ml-2">
                            • {warning.content_type}
                          </span>
                        </div>
                        <span className="text-sm text-gray-500">
                          {new Date(warning.created_at).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                      {warning.description && (
                        <p className="text-sm text-gray-600 mb-2">{warning.description}</p>
                      )}
                      <p className="text-xs text-gray-500">
                        Bởi: {warning.moderator?.name || warning.moderator?.email || 'Unknown'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Ban Dialog */}
      {showBanDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Khóa tài khoản</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lý do khóa
                </label>
                <textarea
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows="3"
                  placeholder="Nhập lý do khóa tài khoản..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Thời gian khóa (ngày)
                </label>
                <input
                  type="number"
                  value={banDuration}
                  onChange={(e) => setBanDuration(parseInt(e.target.value))}
                  min="1"
                  max="365"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                onClick={handleBanUser}
                variant="destructive"
                disabled={actionLoading}
                className="flex-1"
              >
                {actionLoading ? 'Đang xử lý...' : 'Khóa'}
              </Button>
              <Button
                onClick={() => {
                  setShowBanDialog(false)
                  setBanReason('')
                }}
                variant="outline"
                disabled={actionLoading}
                className="flex-1"
              >
                Hủy
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Role Change Dialog */}
      {showRoleDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Đổi vai trò</h3>
            
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Chọn vai trò mới
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="user">User</option>
                <option value="content_moderator">Content Moderator</option>
                <option value="forum_moderator">Forum Moderator</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                onClick={handleChangeRole}
                disabled={actionLoading}
                className="flex-1"
              >
                {actionLoading ? 'Đang xử lý...' : 'Lưu'}
              </Button>
              <Button
                onClick={() => {
                  setShowRoleDialog(false)
                  setNewRole('')
                }}
                variant="outline"
                disabled={actionLoading}
                className="flex-1"
              >
                Hủy
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Dialog */}
      {showEditDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Sửa thông tin user</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Họ và tên
                </label>
                <Input
                  value={editData.name}
                  onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  placeholder="Nguyễn Văn A"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Số điện thoại
                </label>
                <Input
                  value={editData.phoneNumber}
                  onChange={(e) => setEditData({ ...editData, phoneNumber: e.target.value })}
                  placeholder="0123456789"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Địa chỉ
                </label>
                <Input
                  value={editData.address}
                  onChange={(e) => setEditData({ ...editData, address: e.target.value })}
                  placeholder="123 Đường ABC, Quận XYZ"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bio
                </label>
                <textarea
                  value={editData.bio}
                  onChange={(e) => setEditData({ ...editData, bio: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows="4"
                  placeholder="Giới thiệu về bản thân..."
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                onClick={handleEditUser}
                disabled={actionLoading}
                className="flex-1"
              >
                {actionLoading ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
              <Button
                onClick={() => setShowEditDialog(false)}
                variant="outline"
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