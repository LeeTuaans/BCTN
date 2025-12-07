import { supabase } from '../lib/supabase'

/**
 * Get dashboard overview stats
 */
export async function getDashboardStats() {
  try {
    const nowIso = new Date().toISOString()
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const [
      { count: usersCount },
      { count: pendingQuestionsCount },
      { count: pendingReportsCount },
      { count: activeBansCount },
      { count: postsCount },
      { count: commentsCount },
      { count: questionsCount },
      { count: answersCount },
      { count: pendingContentReportsCount },
      { count: pendingForumReportsCount },
      { count: recentWarningsCount },
    ] = await Promise.all([
      supabase
        .from('users')
        .select('*', { count: 'exact', head: true }),
      supabase
        .from('forum_questions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending'),
      supabase
        .from('reports')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending'),
      supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('is_banned', true)
        .or(`ban_expires_at.is.null,ban_expires_at.gt.${nowIso}`),
      supabase
        .from('posts')
        .select('*', { count: 'exact', head: true }),
      supabase
        .from('comments')
        .select('*', { count: 'exact', head: true }),
      supabase
        .from('forum_questions')
        .select('*', { count: 'exact', head: true }),
      supabase
        .from('forum_answers')
        .select('*', { count: 'exact', head: true }),
      supabase
        .from('reports')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending')
        .in('content_type', ['post', 'comment']),
      supabase
        .from('reports')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending')
        .in('content_type', ['question', 'answer']),
      supabase
        .from('warnings')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', thirtyDaysAgo.toISOString()),
    ])

    return {
      usersCount: usersCount || 0,
      pendingQuestionsCount: pendingQuestionsCount || 0,
      pendingReportsCount: pendingReportsCount || 0,
      pendingContentReportsCount: pendingContentReportsCount || 0,
      pendingForumReportsCount: pendingForumReportsCount || 0,
      activeBansCount: activeBansCount || 0,
      postsCount: postsCount || 0,
      commentsCount: commentsCount || 0,
      questionsCount: questionsCount || 0,
      answersCount: answersCount || 0,
      recentWarningsCount: recentWarningsCount || 0,
    }
  } catch (error) {
    console.error('Get dashboard stats error:', error)
    return {
      usersCount: 0,
      pendingQuestionsCount: 0,
      pendingReportsCount: 0,
      pendingContentReportsCount: 0,
      pendingForumReportsCount: 0,
      activeBansCount: 0,
      postsCount: 0,
      commentsCount: 0,
      questionsCount: 0,
      answersCount: 0,
      recentWarningsCount: 0
    }
  }
}

/**
 * Get recent activity (last 10 actions)
 */
export async function getRecentActivity(limit = 10, filters = {}) {
  try {
    let query = supabase
      .from('activity_logs')
      .select(`
        *,
        moderator:users!activity_logs_moderator_id_fkey(id, name, email, image)
      `)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (filters.actions && filters.actions.length > 0) {
      query = query.in('action', filters.actions)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get recent activity error:', error)
    return []
  }
}

/**
 * Get warnings chart data (last N days)
 */
export async function getWarningsChartData(days = 7, options = {}) {
  try {
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)

    let query = supabase
      .from('warnings')
      .select('created_at, content_type')
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: true })

    if (options.contentTypes && options.contentTypes.length > 0) {
      query = query.in('content_type', options.contentTypes)
    }

    const { data, error } = await query

    if (error) throw error

    // Group by date
    const dateMap = {}
    for (let i = 0; i < days; i++) {
      const date = new Date()
      date.setDate(date.getDate() - (days - 1 - i))
      const dateStr = date.toISOString().split('T')[0]
      dateMap[dateStr] = 0
    }

    data.forEach(item => {
      const dateStr = item.created_at.split('T')[0]
      if (dateMap[dateStr] !== undefined) {
        dateMap[dateStr]++
      }
    })

    const dates = Object.keys(dateMap)
    const counts = Object.values(dateMap)

    return { dates, counts }
  } catch (error) {
    console.error('Get warnings chart data error:', error)
    return { dates: [], counts: [] }
  }
}

/**
 * Get all activity logs with filters
 */
export async function getAllActivityLogs(filters = {}) {
  try {
    let query = supabase
      .from('activity_logs')
      .select(`
        *,
        moderator:users!activity_logs_moderator_id_fkey(id, name, email, image, role)
      `)
      .order('created_at', { ascending: false })

    // Apply filters
    if (filters.moderatorId) {
      query = query.eq('moderator_id', filters.moderatorId)
    }

    if (filters.action) {
      query = query.eq('action', filters.action)
    }

    if (filters.startDate) {
      query = query.gte('created_at', filters.startDate)
    }

    if (filters.endDate) {
      query = query.lte('created_at', filters.endDate)
    }

    if (filters.limit) {
      query = query.limit(filters.limit)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get activity logs error:', error)
    return []
  }
}

/**
 * Get activity logs with pagination
 * @param {Object} filters - Filter options
 * @param {number} page - Current page (1-based)
 * @param {number} pageSize - Number of items per page
 * @returns {Object} { data, totalCount, totalPages }
 */
export async function getActivityLogsPaginated(filters = {}, page = 1, pageSize = 25) {
  try {
    const from = (page - 1) * pageSize
    const to = from + pageSize - 1

    // Build base query for count
    let countQuery = supabase
      .from('activity_logs')
      .select('*', { count: 'exact', head: true })

    // Build data query
    let dataQuery = supabase
      .from('activity_logs')
      .select(`
        *,
        moderator:users!activity_logs_moderator_id_fkey(id, name, email, image, role)
      `)
      .order('created_at', { ascending: false })
      .range(from, to)

    // Apply filters to both queries
    if (filters.moderatorId) {
      countQuery = countQuery.eq('moderator_id', filters.moderatorId)
      dataQuery = dataQuery.eq('moderator_id', filters.moderatorId)
    }

    if (filters.action) {
      countQuery = countQuery.eq('action', filters.action)
      dataQuery = dataQuery.eq('action', filters.action)
    }

    if (filters.startDate) {
      countQuery = countQuery.gte('created_at', filters.startDate)
      dataQuery = dataQuery.gte('created_at', filters.startDate)
    }

    if (filters.endDate) {
      countQuery = countQuery.lte('created_at', filters.endDate)
      dataQuery = dataQuery.lte('created_at', filters.endDate)
    }

    // Execute both queries
    const [{ count: totalCount }, { data, error }] = await Promise.all([
      countQuery,
      dataQuery
    ])

    if (error) throw error

    const totalPages = Math.ceil((totalCount || 0) / pageSize)

    return {
      data: data || [],
      totalCount: totalCount || 0,
      totalPages,
      currentPage: page,
      pageSize
    }
  } catch (error) {
    console.error('Get activity logs paginated error:', error)
    return {
      data: [],
      totalCount: 0,
      totalPages: 0,
      currentPage: page,
      pageSize
    }
  }
}

/**
 * Get all activity logs for export (no limit)
 */
export async function getAllActivityLogsForExport(filters = {}) {
  try {
    let query = supabase
      .from('activity_logs')
      .select(`
        *,
        moderator:users!activity_logs_moderator_id_fkey(id, name, email, image, role)
      `)
      .order('created_at', { ascending: false })

    // Apply filters
    if (filters.moderatorId) {
      query = query.eq('moderator_id', filters.moderatorId)
    }

    if (filters.action) {
      query = query.eq('action', filters.action)
    }

    if (filters.startDate) {
      query = query.gte('created_at', filters.startDate)
    }

    if (filters.endDate) {
      query = query.lte('created_at', filters.endDate)
    }

    // No limit - get all logs matching filters
    const { data, error } = await query

    if (error) throw error
    return data || []
  } catch (error) {
    console.error('Get all activity logs for export error:', error)
    return []
  }
}

/**
 * Get moderator stats
 */
export async function getModeratorStats(moderatorId) {
  try {
    // Count actions by type
    const { data: actions, error } = await supabase
      .from('activity_logs')
      .select('action')
      .eq('moderator_id', moderatorId)

    if (error) throw error

    const actionCounts = {}
    actions.forEach(item => {
      actionCounts[item.action] = (actionCounts[item.action] || 0) + 1
    })

    // Get warnings issued
    const { count: warningsIssued } = await supabase
      .from('warnings')
      .select('*', { count: 'exact', head: true })
      .eq('moderator_id', moderatorId)

    // Get reports processed
    const { count: reportsProcessed } = await supabase
      .from('reports')
      .select('*', { count: 'exact', head: true })
      .eq('reviewed_by', moderatorId)

    return {
      actionCounts,
      warningsIssued: warningsIssued || 0,
      reportsProcessed: reportsProcessed || 0
    }
  } catch (error) {
    console.error('Get moderator stats error:', error)
    return {
      actionCounts: {},
      warningsIssued: 0,
      reportsProcessed: 0
    }
  }
}

/**
 * Export activity logs to CSV format
 */
export function exportLogsToCSV(logs) {
  try {
    const headers = ['Date', 'Moderator', 'Action', 'Target Type', 'Target ID', 'Details']
    
    const rows = logs.map(log => [
      new Date(log.created_at).toLocaleString(),
      log.moderator?.name || log.moderator?.email || 'Unknown',
      log.action,
      log.target_type || '',
      log.target_id || '',
      JSON.stringify(log.details || {})
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n')

    return csvContent
  } catch (error) {
    console.error('Export logs to CSV error:', error)
    return ''
  }
}

/**
 * Download CSV file
 */
export function downloadCSV(csvContent, filename = 'activity_logs.csv') {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}