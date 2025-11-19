import { Stack, usePathname, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import React, { useEffect, useState } from 'react'
import BottomNav from '../components/BottomNav'
import { AuthProvider, useAuth } from '../contexts/AuthContext'
import { ChatProvider } from '../contexts/ChatContext'
import { NotificationsProvider } from '../contexts/NotificationsContext'
import { PostsProvider } from '../contexts/PostsContext'
import { RealtimeProvider } from '../contexts/RealtimeContext'
import { supabase } from '../lib/supabase'
import { getUserData } from '../services/userService'
const _layout = () => {
  return (
    <AuthProvider>
      <PostsProvider>
        <NotificationsProvider>
          <RealtimeProvider>
            <ChatProvider>
              <MainLayout />
              <StatusBar style='dark'/>
            </ChatProvider>
          </RealtimeProvider>
        </NotificationsProvider>
      </PostsProvider>
    </AuthProvider>
  )
}
const MainLayout = () => {
  const {setAuth, setUserData} = useAuth();
  const router = useRouter();
  const pathname =usePathname();
  const segments = useSegments();
  const [isNavigationReady, setIsNavigationReady] = useState(false);


   // Đợi navigation sẵn sàng
   useEffect(() => {
    setTimeout(() => {
      setIsNavigationReady(true);
    }, 300);
  }, []);

  // useEffect(() => {
  //   supabase.auth.onAuthStateChange((_event, session) => {
  //     // console.log('session user', session?.user?.id);

  //     if(session)
  //     {
  //       //set auth
  //       // move to home screen
  //       setAuth(session?.user);
  //       updateUserData(session?.user, session?.user?.email);
  //       router.replace('/home');
  //     }
  //     else{
  //       // set auth null
  //       // move to welcome screen
  //       setAuth(null);
  //       router.replace('/welcome');
  //     }
  //   })
  // }, []);
  useEffect(() => {
    // Chỉ setup auth listener khi navigation đã sẵn sàng
    if (!isNavigationReady) return;

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setAuth(session?.user);
        updateUserData(session?.user, session?.user?.email);
        
        // Kiểm tra xem đã ở trang được bảo vệ chưa
        const inProtectedRoute = segments[0] === '(main)';
        if (!inProtectedRoute) {
          router.replace('/home');
        }
      } else {
        setAuth(null);
        
        // Kiểm tra xem có đang ở trang public không
        const inAuthRoute = segments[0] === 'welcome' || segments[0] === 'login' || segments[0] === 'register';
        if (!inAuthRoute) {
          router.replace('/welcome');
        }
      }
    });

    // Cleanup subscription
    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, [isNavigationReady]);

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
    // "/(main)/search",
    "/chatDetail",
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
    </Stack>

  {!shouldHideNav && <BottomNav />}
  </>
  )
}

export default _layout