import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import DashboardLayout from './components/DashboardLayout'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './contexts/AuthProvider'
import { RealtimeProvider } from './contexts/RealtimeContext'
import ActivityLogs from './pages/ActivityLogs'
import Categories from './pages/Categories'
import Comments from './pages/Comments'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import PostDetail from './pages/PostDetail'
import Posts from './pages/Posts'
import QuestionDetail from './pages/QuestionDetail'
import Questions from './pages/Questions'
import Reports from './pages/Reports'
import UserDetail from './pages/UserDetail'
import Users from './pages/Users'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RealtimeProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            
            {/*  Chỉ wrap ProtectedRoute 1 lần ở ngoài cùng */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              {/*  Các route con KHÔNG CẦN ProtectedRoute nữa */}
              <Route index element={<Dashboard />} />
              <Route path="users" element={<Users />} />
              <Route path="users/:id" element={<UserDetail />} />
              <Route path="activity-logs" element={<ActivityLogs />} />
              <Route path="categories" element={<Categories />} />
              <Route path="posts" element={<Posts />} />
              <Route path="posts/:id" element={<PostDetail />} />
              <Route path="comments" element={<Comments />} />
              <Route path="questions" element={<Questions />} />
              <Route path="questions/:id" element={<QuestionDetail />} />
              <Route path="reports" element={<Reports />} />
            </Route>
            
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </RealtimeProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App