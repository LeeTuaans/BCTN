import { Stack, usePathname, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import React, { useEffect, useState } from 'react'
import BottomNav from '../components/BottomNav'
import ErrorBoundary from '../components/ErrorBoundary'
import { AuthProvider, useAuth } from '../contexts/AuthContext'
import { ChatProvider } from '../contexts/ChatContext'
import { ForumProvider } from '../contexts/ForumContext'
import { NotificationsProvider } from '../contexts/NotificationsContext'
import { PostsProvider } from '../contexts/PostsContext'
import { RealtimeProvider } from '../contexts/RealtimeContext'
import { ReportProvider } from '../contexts/ReportContext'
import { supabase } from '../lib/supabase'
import { getUserData } from '../services/userService'
import { logNavigationState, setupGlobalErrorHandlers, startMemoryMonitoring } from '../utils/errorTracking'
import { logMemoryUsage, requestGarbageCollection } from '../utils/memoryHelper'

const RootLayout = () => {
  // Setup global error handlers on mount
  useEffect(() => {
    setupGlobalErrorHandlers();
    const stopMonitoring = startMemoryMonitoring();
    return () => stopMonitoring();
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <RealtimeProvider>
          <PostsProvider>
            <ForumProvider>
              <NotificationsProvider>
                <ChatProvider>
                  <ReportProvider>
                    <MainLayout />
                    <StatusBar style='dark'/>
                  </ReportProvider>
                </ChatProvider>
              </NotificationsProvider>
            </ForumProvider>
          </PostsProvider>
        </RealtimeProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}
const MainLayout = () => {
  const {setAuth, setUserData} = useAuth();
  const router = useRouter();
  const pathname =usePathname();
  const segments = useSegments();
  const [isNavigationReady, setIsNavigationReady] = useState(false);
  const navigationInProgress = React.useRef(false); //  Prevent double navigation



   // Đợi navigation sẵn sàng
   useEffect(() => {
    setTimeout(() => {
      setIsNavigationReady(true);
    }, 300);
  }, []);

  //  Cleanup memory khi pathname thay đổi
  useEffect(() => {
    if (!pathname) return;
    
    // Log memory usage in development
    const isDev = typeof __DEV__ !== 'undefined' && __DEV__;
    if (isDev) {
      logMemoryUsage();
    }
    
    // Request GC after navigation settles
    const gcTimeout = setTimeout(() => {
      requestGarbageCollection();
    }, 2000);
    
    return () => clearTimeout(gcTimeout);
  }, [pathname]);

  useEffect(() => {
    // Chỉ setup auth listener khi navigation đã sẵn sàng
    if (!isNavigationReady) return;

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      console.log('[Auth] Event:', _event, 'Pathname:', pathname);
      logNavigationState(pathname, `AUTH_${_event}`);
      
      if (session) {
        setAuth(session?.user);
        updateUserData(session?.user, session?.user?.email);
        
        // KHÔNG redirect nếu đang ở trang reset password (đang đổi mật khẩu)
        const isResetPasswordFlow = pathname === '/resetPassword' || pathname === '/forgotPassword';
        if (isResetPasswordFlow) {
          console.log('[Auth] In reset password flow, skip redirect');
          return;
        }
        
        // Kiểm tra xem đã ở trang được bảo vệ chưa
        const inProtectedRoute = segments[0] === '(main)';
        
        // Các trang đặc biệt cũng được coi là protected (từ notification)
        const inSpecialRoute = pathname?.startsWith('/report-resolution') || 
                               pathname?.startsWith('/question-rejection') || 
                               pathname?.startsWith('/warning-detail');
        
        //  Prevent navigation loop
        if (!inProtectedRoute && !inSpecialRoute && !navigationInProgress.current) {
          navigationInProgress.current = true;
          router.replace('/home');
          setTimeout(() => { navigationInProgress.current = false; }, 1000);
        }
      } else {
        setAuth(null);
        
        // Kiểm tra xem có đang ở trang public không
        const inAuthRoute = pathname === '/welcome' || pathname === '/login' || pathname === '/signUp' || 
                           pathname === '/verifyEmail' || pathname === '/forgotPassword' || pathname === '/resetPassword';
        if (!inAuthRoute && !navigationInProgress.current) {
          navigationInProgress.current = true;
          router.replace('/welcome');
          setTimeout(() => { navigationInProgress.current = false; }, 1000);
        }
      }
    });

    // Cleanup subscription
    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, [isNavigationReady, pathname]);

  const updateUserData = async (user, email) => {
    let res = await getUserData(user?.id);
    if (res.success) {
      setUserData({...res.data, email});
    }
  }

    const HIDE_NAV_ROUTES = [
    "/welcome",
    "/login",
    "/register",
    "/newPost",
    "/postDetails",
    "/(main)/postDetails", // include both possible path forms
    "/chatDetail",
    "/createQuestion",
    "/questionDetail",
    "/writeAnswer",
    "/popularTags",       
    "/tagQuestions",       
    "/editQuestion",       
    "/(main)/popularTags", 
    "/(main)/tagQuestions",
    "/report-resolution",
    "/question-rejection",
    "/warning-detail",
    "/signUp",
    "/verifyEmail",
    "/forgotPassword",
    "/resetPassword",
    "/editProfile",
    "/forumSearch",
  ];
  const shouldHideNav = HIDE_NAV_ROUTES.some((r) => pathname?.startsWith(r));
  return (
    <>
    <Stack 
      screenOptions={{
        headerShown:false, // ẩn header mặc định đầu trang
        
      }}
    >
      <Stack.Screen 
        name="(main)/postDetails"
        options={{
          presentation: 'card',
          animation: "slide_from_right",
          headerShown: false,
        }}
        />
      <Stack.Screen
          name="(main)/popularTags"
          options={{ 
            headerShown: false,
            presentation: 'card',
            animation: "slide_from_right",
          }}
        />
        
        <Stack.Screen
          name="(main)/tagQuestions"
          options={{ 
            headerShown: false,
            presentation: 'card',
            animation: "slide_from_right",
          }}
        />
        
        
   
        <Stack.Screen
          name="(main)/forumSearch"
          options={{ 
            headerShown: false,
            presentation: 'card',
            animation: "fade",
          }}
        />
      </Stack>

  {!shouldHideNav && <BottomNav />}
  </>
  )
}

export default RootLayout