import { AlertTriangle, Ban, FileText, MessageSquare, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { getActivityActions, getDashboardStatKeys, getWarningContentTypes } from '../config/routes'
import { useAuth } from '../hooks/useAuth'
import { getDashboardStats, getRecentActivity, getWarningsChartData } from '../services/statsService'

const STAT_META = {
  usersCount: {
    title: 'Tổng người dùng',
    icon: Users,
    color: 'bg-blue-500',
  },
  pendingQuestionsCount: {
    title: 'Câu hỏi chờ duyệt',
    icon: MessageSquare,
    color: 'bg-yellow-500',
  },
  pendingReportsCount: {
    title: 'Reports chờ xử lý',
    icon: FileText,
    color: 'bg-orange-500',
  },
  pendingContentReportsCount: {
    title: 'Reports nội dung',
    icon: FileText,
    color: 'bg-orange-500',
  },
  pendingForumReportsCount: {
    title: 'Reports diễn đàn',
    icon: MessageSquare,
    color: 'bg-orange-500',
  },
  activeBansCount: {
    title: 'Users bị ban',
    icon: Ban,
    color: 'bg-red-500',
  },
  postsCount: {
    title: 'Tổng bài viết',
    icon: FileText,
    color: 'bg-purple-500',
  },
  commentsCount: {
    title: 'Tổng bình luận',
    icon: MessageSquare,
    color: 'bg-indigo-500',
  },
  questionsCount: {
    title: 'Tổng câu hỏi',
    icon: MessageSquare,
    color: 'bg-green-500',
  },
  answersCount: {
    title: 'Tổng câu trả lời',
    icon: MessageSquare,
    color: 'bg-emerald-500',
  },
  recentWarningsCount: {
    title: 'Cảnh báo (30 ngày)',
    icon: AlertTriangle,
    color: 'bg-pink-500',
  },
}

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
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [recentActivity, setRecentActivity] = useState([])
  const [warningsChart, setWarningsChart] = useState({ dates: [], counts: [] })
  const [loading, setLoading] = useState(true)
  const { user } = useAuth()

  const allowedKeys = useMemo(() => (
    user ? getDashboardStatKeys(user.role) : []
  ), [user])

  const loadDashboardData = useCallback(async () => {
    if (!user) {
      return
    }

    setLoading(true)

    const actionsFilter = getActivityActions(user.role)
    const warningTypes = getWarningContentTypes(user.role)

    const [statsData, activityData, chartData] = await Promise.all([
      getDashboardStats(),
      getRecentActivity(10, actionsFilter ? { actions: actionsFilter } : {}),
      getWarningsChartData(7, { contentTypes: warningTypes })
    ])

    setStats(statsData)
    setRecentActivity(activityData)
    setWarningsChart(chartData)
    setLoading(false)
  }, [user])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  if (loading) {
    return (
      <div className="p-8">
        <div className="text-xl">Đang tải...</div>
      </div>
    )
  }

  const statCards = allowedKeys
    .map((key) => ({ key, meta: STAT_META[key] }))
    .filter(({ meta }) => Boolean(meta))
    .map(({ key, meta }) => ({
      ...meta,
      value: stats?.[key] ?? 0,
    }))

  const maxWarningCount = warningsChart.counts.length > 0
    ? Math.max(...warningsChart.counts)
    : 0

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Tổng quan</h1>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
        {statCards.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                {stat.title}
              </CardTitle>
              <div className={`p-2 rounded-lg ${stat.color}`}>
                <stat.icon className="h-4 w-4 text-white" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Hoạt động gần đây</CardTitle>
        </CardHeader>
        <CardContent>
          {recentActivity.length === 0 ? (
            <p className="text-gray-500">Chưa có hoạt động nào</p>
          ) : (
            <div className="space-y-4">
              {recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-start gap-4 pb-4 border-b last:border-0">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900">
                        {activity.moderator?.name || activity.moderator?.email || 'Unknown'}
                      </span>
                      <span className="text-gray-500">•</span>
                      <span className="text-sm text-gray-500">
                        {ACTION_NAMES[activity.action] || activity.action}
                      </span>
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {activity.target_type && (
                        <span>
                          Target: {activity.target_type} #{activity.target_id}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-sm text-gray-500 whitespace-nowrap">
                    {new Date(activity.created_at).toLocaleString('vi-VN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cảnh báo 7 ngày qua</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {warningsChart.dates.map((date, index) => {
              const count = warningsChart.counts[index] || 0
              const widthPercent = count > 0 && maxWarningCount > 0
                ? Math.max(20, (count / maxWarningCount) * 100)
                : 0

              return (
                <div key={date} className="flex items-center gap-4">
                  <div className="text-sm text-gray-600 w-24">
                    {new Date(date).toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' })}
                  </div>
                  <div className="flex-1">
                    <div className="bg-gray-200 rounded-full h-6 overflow-hidden">
                      <div
                        className="bg-pink-500 h-full flex items-center justify-end pr-2 text-white text-xs font-semibold"
                        style={{ width: `${widthPercent}%` }}
                      >
                        {count > 0 ? count : ''}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}