const ADMIN_MENU = [
  { path: '/admin', icon: 'Home', label: 'Tổng quan' },
  { path: '/admin/users', icon: 'Users', label: 'Người dùng' },
  { path: '/admin/posts', icon: 'FileText', label: 'Bài viết' },
  { path: '/admin/comments', icon: 'MessageSquare', label: 'Bình luận' },
  { path: '/admin/questions', icon: 'MessageCircle', label: 'Diễn đàn' },
  { path: '/admin/reports', icon: 'Flag', label: 'Báo cáo' },
  { path: '/admin/activity-logs', icon: 'ListChecks', label: 'Activity Logs' },
  { path: '/admin/categories', icon: 'Tags', label: 'Danh mục' },
];

const CONTENT_MENU = [
  { path: '/admin', icon: 'Home', label: 'Tổng quan' },
  { path: '/admin/posts', icon: 'FileText', label: 'Bài viết' },
  { path: '/admin/comments', icon: 'MessageSquare', label: 'Bình luận' },
  { path: '/admin/reports', icon: 'Flag', label: 'Báo cáo' },
];

const FORUM_MENU = [
  { path: '/admin', icon: 'Home', label: 'Tổng quan' },
  { path: '/admin/questions', icon: 'MessageCircle', label: 'Diễn đàn' },
  { path: '/admin/categories', icon: 'Tags', label: 'Danh mục' },
  { path: '/admin/reports', icon: 'Flag', label: 'Báo cáo' },
];

export const ROLE_DETAILS = {
  admin: {
    label: 'Administrator',
    menu: ADMIN_MENU,
    accessiblePaths: [
      '/admin',
      '/admin/users',
      '/admin/posts',
      '/admin/comments',
      '/admin/questions',
      '/admin/reports',
      '/admin/activity-logs',
      '/admin/categories',
    ],
    reportContentTypes: ['post', 'comment', 'question', 'answer', 'answer_comment'],
    warningContentTypes: ['post', 'comment', 'comment_reply', 'question', 'answer', 'answer_comment'],
    activityActions: null,
    dashboardStats: [
      'usersCount',
      'postsCount',
      'commentsCount',
      'questionsCount',
      'answersCount',
      'pendingReportsCount',
      'pendingQuestionsCount',
      'activeBansCount',
      'recentWarningsCount',
    ],
  },
  content_moderator: {
    label: 'Content Moderator',
    menu: CONTENT_MENU,
    accessiblePaths: ['/admin', '/admin/posts', '/admin/comments', '/admin/reports'],
    reportContentTypes: ['post', 'comment'],
    warningContentTypes: ['post', 'comment', 'comment_reply'],
    activityActions: ['delete_post', 'delete_comment', 'issue_warning', 'resolve_report', 'reject_report'],
    dashboardStats: ['postsCount', 'commentsCount', 'pendingContentReportsCount', 'recentWarningsCount'],
  },
  forum_moderator: {
    label: 'Forum Moderator',
    menu: FORUM_MENU,
    accessiblePaths: ['/admin', '/admin/questions', '/admin/categories', '/admin/reports'],
    reportContentTypes: ['question', 'answer', 'answer_comment'],
    warningContentTypes: ['question', 'answer', 'answer_comment'],
    activityActions: ['approve_question', 'reject_question', 'delete_question', 'delete_answer', 'issue_warning', 'resolve_report', 'reject_report'],
    dashboardStats: ['questionsCount', 'answersCount', 'pendingForumReportsCount', 'pendingQuestionsCount', 'recentWarningsCount'],
  },
};

export const DEFAULT_ROLE = 'content_moderator';

export const roleRoutes = {
  admin: ROLE_DETAILS.admin.menu,
  content_moderator: ROLE_DETAILS.content_moderator.menu,
  forum_moderator: ROLE_DETAILS.forum_moderator.menu,
};

const normalizePath = (value = '') => value.replace(/\/+$/, '') || '/';

const pathMatches = (pathname, base) => {
  const normalizedPath = normalizePath(pathname);
  const normalizedBase = normalizePath(base);

  if (normalizedBase === '/') {
    return true;
  }

  if (normalizedPath === normalizedBase) {
    return true;
  }

  return normalizedPath.startsWith(`${normalizedBase}/`);
};

export const getRoleConfig = (role) => ROLE_DETAILS[role] || ROLE_DETAILS[DEFAULT_ROLE];

export const getRoleLabel = (role) => getRoleConfig(role).label;

export const getAllowedRoutes = (role) => getRoleConfig(role).menu;

export const hasAccess = (role, pathname) => {
  if (!role) return false;
  if (role === 'admin') return true;

  const { accessiblePaths } = getRoleConfig(role);
  return accessiblePaths.some((base) => pathMatches(pathname, base));
};

export const getReportContentTypes = (role) => getRoleConfig(role).reportContentTypes;

export const getWarningContentTypes = (role) => getRoleConfig(role).warningContentTypes;

export const getActivityActions = (role) => getRoleConfig(role).activityActions;

export const getDashboardStatKeys = (role) => getRoleConfig(role).dashboardStats;