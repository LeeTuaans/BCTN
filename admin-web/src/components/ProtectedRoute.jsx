import { Navigate } from 'react-router-dom'
import { getActivityActions, getDashboardStatKeys, getReportContentTypes, getWarningContentTypes, hasAccess } from '../config/routes'
import { useAuth } from '../hooks/useAuth'

export default function ProtectedRoute({ children, path, permissions = {}, requiredRole }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Đang tải...</div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (requiredRole && user.role !== requiredRole) {
    console.warn(`User ${user.role} tried to access ${path || 'route'} - Required ${requiredRole}`)
    return <Navigate to="/admin" replace />
  }

  // Check if user has access to this path
  if (path && !hasAccess(user.role, path)) {
    console.warn(`User ${user.role} tried to access ${path} - Access denied`)
    return <Navigate to="/admin" replace />
  }

  if (permissions.allowedContentTypes) {
    const allowed = new Set(getReportContentTypes(user.role))
    const requested = permissions.allowedContentTypes
    const allowedAll = requested.every((type) => allowed.has(type))
    if (!allowedAll) {
      return <Navigate to="/admin" replace />
    }
  }

  if (permissions.warningContentTypes) {
    const allowed = new Set(getWarningContentTypes(user.role))
    const requested = permissions.warningContentTypes
    const allowedAll = requested.every((type) => allowed.has(type))
    if (!allowedAll) {
      return <Navigate to="/admin" replace />
    }
  }

  if (permissions.requiredActions) {
    const allowedActions = getActivityActions(user.role)
    if (allowedActions) {
      const missing = permissions.requiredActions.filter((action) => !allowedActions.includes(action))
      if (missing.length > 0) {
        return <Navigate to="/admin" replace />
      }
    }
  }

  if (permissions.dashboardKeys) {
    const allowedKeys = new Set(getDashboardStatKeys(user.role))
    const requested = permissions.dashboardKeys
    const hasAll = requested.every((key) => allowedKeys.has(key))
    if (!hasAll) {
      return <Navigate to="/admin" replace />
    }
  }

  return children
}