import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Icon from "../../assets/icons";
import Avatar from "../../components/Avatar";
import Loading from "../../components/Loading";
import PostCard from "../../components/PostCard";
import ScreenWrapper from "../../components/ScreenWrapper";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { useChat } from "../../contexts/ChatContext";
import { usePosts } from "../../contexts/PostsContext";
import { useRealtime } from "../../contexts/RealtimeContext";
import { hp, wp } from "../../helpers/common";
import { supabase } from "../../lib/supabase";
import { getFriendIds, getUsersWithMutualFriends } from "../../services/friendService";
import {
  createPostLike,
  fetchPost,
  removePostLike
} from "../../services/postService";
import { getUserData } from "../../services/userService";

const Home = () => {
  const { user } = useAuth();
  const router = useRouter();
  const { posts, setPosts, hasMore, setHasMore, hasInitiallyLoaded } = usePosts();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const { totalUnreadCount } = useChat();
  const { setupChannel, cleanupChannel } = useRealtime();
  const PAGE_SIZE = 5; // load fewer posts per page to reduce UI load
  const cursorRef = useRef(null); // Tracks created_at cursor for pagination
  
  // Thêm ref cho FlatList
  const flatListRef = useRef(null);


  const handlePostEvent = useCallback(async (payload, abortSignal) => {
    try {
      if (abortSignal?.aborted) return;
      console.log("Realtime event:", payload.eventType, payload.new?.id || payload.old?.id);

      if (payload.eventType === "INSERT" && payload?.new?.id) {
        if (abortSignal?.aborted) return;
        const newPost = { ...payload.new };

        // ================================================================
        // VISIBILITY CHECK CHO REALTIME (ĐÃ CẬP NHẬT)
        // ================================================================
        const postVisibility = newPost.visibility || 'public';
        const postUserId = newPost.userId;
        
        // Post private KHÔNG BAO GIỜ hiện ở Home
        if (postVisibility === 'private') {
          console.log('Post private, skipping from home feed...');
          return;
        }
        
        // Nếu là post của chính mình → cho phép (trừ private đã check ở trên)
        if (postUserId === user?.id) {
          // Allowed - post của chính mình
        } else {
          // Kiểm tra quan hệ bạn bè
          const friendRes = await getFriendIds(user?.id);
          const friendIds = friendRes.success ? friendRes.data : [];
          const isFriend = friendIds.includes(postUserId);
          
          if (isFriend) {
            // Bạn bè: cho phép public và friends
            if (postVisibility === 'friends' || postVisibility === 'public') {
              // Allowed
            } else {
              return;
            }
          } else {
            // Người lạ: chỉ cho phép PUBLIC + phải có ≥5 bạn chung
            if (postVisibility !== 'public') {
              console.log('Post from stranger is not public, skipping...');
              return;
            }
            
            // Kiểm tra có đủ bạn chung không
            if (friendIds.length > 0) {
              // User có bạn bè → kiểm tra bạn chung
              const mutualUsersRes = await getUsersWithMutualFriends(user?.id, 5, 50);
              const mutualUserIds = mutualUsersRes.success ? mutualUsersRes.data : [];
              
              if (!mutualUserIds.includes(postUserId)) {
                console.log('Stranger with <5 mutual friends, skipping...');
                return;
              }
            }
            // User mới (0 bạn) → cho phép xem posts public (sẽ được giới hạn bởi query)
          }
        }

        // fetch author
        if (abortSignal?.aborted) return;
        const res = await getUserData(newPost.userId);
        if (abortSignal?.aborted) return;
        newPost.user = res.success ? res.data : {};
        newPost.postLikes = newPost.postLikes || [];
        newPost.comments = newPost.comments || [{ count: 0 }];

        // guard when sharedPostId exists and is valid
        if (newPost.sharedPostId) {
          const sharedId = String(newPost.sharedPostId || "").trim();
          if (sharedId) {
            const { data: sharedPostData } = await supabase
              .from("posts")
              .select(`*, user: users(id,name,image)`)
              .eq("id", sharedId)
              .maybeSingle(); // maybeSingle -> safe if not found
            if (sharedPostData) newPost.sharedPost = sharedPostData;
          }
        }

        setPosts((prevPosts) => {
          const exists = prevPosts.some((post) => post.id === newPost.id);
          if (exists) return prevPosts;
          return [newPost, ...prevPosts];
        });
      }

      if (payload.eventType === "DELETE" && payload.old?.id) {
        setPosts((prevPosts) => prevPosts.filter((post) => post.id != payload.old.id));
      }

      if (payload.eventType === "UPDATE" && payload?.new?.id) {
        // Simple merge for post updates (body, visibility, etc)
        setPosts((prevPosts) =>
          prevPosts.map((p) => (p.id === payload.new.id ? { ...p, ...payload.new } : p))
        );
      }
    } catch (err) {
      console.log("handlePostEvent error:", err);
    }
  }, [setPosts, user?.id]);

  // ✅ Handler cho likes - đưa ra ngoài để stable
  const handleLikeEvent = useCallback(async (payload) => {
    try {
      const postId = payload.new?.postId || payload.old?.postId;
      if (!postId) return;

      console.log('[Home] 🔥 Like event:', payload.eventType, 'postId:', postId);

      // Fetch lại post để update likes count
      const { data: updatedPost, error } = await supabase
        .from("posts")
        .select(`
          *,
          user: users(id, name, image),
          postLikes(*),
          comments(count)
        `)
        .eq("id", postId)
        .single();

      if (!error && updatedPost) {
        console.log('[Home] ✅ Updated post likes:', updatedPost.postLikes?.length || 0);
        setPosts((prevPosts) =>
          prevPosts.map((p) => (p.id === postId ? updatedPost : p))
        );
      } else {
        console.log('[Home] ❌ Failed to fetch updated post:', error);
      }
    } catch (err) {
      console.log('[Home] handleLikeEvent error:', err);
    }
  }, [setPosts]);

  // ✅ Handler cho comments - đưa ra ngoài để stable
  const handleCommentEvent = useCallback(async (payload) => {
    try {
      const postId = payload.new?.postId || payload.old?.postId;
      if (!postId) return;

      console.log('[Home] 💬 Comment event:', payload.eventType, 'postId:', postId);

      // Fetch lại post để update comments count
      const { data: updatedPost, error } = await supabase
        .from("posts")
        .select(`
          *,
          user: users(id, name, image),
          postLikes(*),
          comments(count)
        `)
        .eq("id", postId)
        .single();

      if (!error && updatedPost) {
        console.log('[Home] ✅ Updated post comments:', updatedPost.comments?.[0]?.count || 0);
        setPosts((prevPosts) =>
          prevPosts.map((p) => (p.id === postId ? updatedPost : p))
        );
      }
    } catch (err) {
      console.log('[Home] handleCommentEvent error:', err);
    }
  }, [setPosts]);

  // ✅ Use ref to avoid recreating handler on every render
  const handlePostEventRef = useRef(handlePostEvent);
  useEffect(() => {
    handlePostEventRef.current = handlePostEvent;
  }, [handlePostEvent]);

  useEffect(() => {
    if (!user?.id) return;

    console.log("📡 [Home] Setting up posts realtime channels");
    const abortController = new AbortController();
    const signal = abortController.signal;

    // Stable handler - sử dụng ref để tránh recreate channel
    const wrappedHandler = (payload) => {
      try {
        // Lấy latest handler từ ref
        if (handlePostEventRef.current) {
          handlePostEventRef.current(payload, signal);
        }
      } catch (error) {
        console.error('[Home] Error in realtime handler:', error);
      }
    };

    try {
      // 1. Setup posts channel
      setupChannel({
        name: "posts",
        table: "posts",
        event: "*",
        onChange: wrappedHandler,
        onInsert: wrappedHandler,
        onUpdate: wrappedHandler,
        onDelete: wrappedHandler,
      });

      // 2. Setup post_likes channel
      setupChannel({
        name: "home_post_likes",
        table: "postLikes",
        event: "*",
        onChange: handleLikeEvent,
        onInsert: handleLikeEvent,
        onDelete: handleLikeEvent,
      });

      // 3. Setup comments channel
      setupChannel({
        name: "home_comments",
        table: "comments",
        event: "*",
        onChange: handleCommentEvent,
        onInsert: handleCommentEvent,
        onDelete: handleCommentEvent,
      });
    } catch (error) {
      console.error('[Home] Error setting up channels:', error);
    }

    // ✅ CLEANUP
    return () => {
      console.log("🧹 [Home] Cleaning up realtime channels");
      abortController.abort();
      cleanupChannel("posts");
      cleanupChannel("home_post_likes");
      cleanupChannel("home_comments");
    };
  }, [user?.id, setupChannel, cleanupChannel, setPosts]);
  
  // Re-render when returning to Home screen to reflect context changes
  useFocusEffect(
    useCallback(() => {
      // Just force re-render - DON'T fetch data, context is already updated
      setRefreshKey(prev => prev + 1);
      // console.log("🏠 Home screen focused - context already synced");
    }, [])
  );


  const getPosts = useCallback(async (isRefresh = false) => {

    if (!user?.id) {
      console.log('getPosts skipped: user.id not ready');
      return null;
    }

    if (loading) return null;
    if (!hasMore && !isRefresh) return null;
  
    const cursor = isRefresh ? null : cursorRef.current;
    setLoading(true);
  
    let res;
    try {
      res = await fetchPost(PAGE_SIZE, null, true, user.id, cursor);
    } catch (e) {
      console.log('fetchPost threw:', e);
      setLoading(false);
      return;
    }
  
    if (res && res.success) {
      const newPosts = res.data || [];

      setPosts((prevPosts) => {
        if (isRefresh) return newPosts;

        const existingIds = new Set(prevPosts.map((p) => p.id));
        const merged = [...prevPosts];
        newPosts.forEach((post) => {
          if (!existingIds.has(post.id)) {
            merged.push(post);
          }
        });
        return merged;
      });

      if (newPosts.length < PAGE_SIZE) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }

      if (newPosts.length > 0) {
        cursorRef.current = newPosts[newPosts.length - 1].created_at;
      } else if (isRefresh) {
        cursorRef.current = null;
      }
    } else {
      console.log('fetchPost failed:', res?.msg || 'unknown');
    }
  
    setLoading(false);
  }, [user?.id, loading, hasMore, setHasMore, setPosts]);

  const refreshPosts = useCallback(async () => {
    setRefreshing(true);
    cursorRef.current = null;
    setHasMore(true);
    await getPosts(true);
    setRefreshing(false);
  }, [getPosts, setHasMore]);

  useEffect(() => {
    if (user?.id && !hasInitiallyLoaded.current) {
      hasInitiallyLoaded.current = true;
      refreshPosts();
    }
  }, [user?.id, hasInitiallyLoaded, refreshPosts]);

  //  Scroll to top function
  const scrollToTop = useCallback(() => {
    if (flatListRef.current) {
      flatListRef.current.scrollToOffset({ offset: 0, animated: true });
    }
  }, []);

  //  Handle home press function - exposed to BottomNav
  const handleHomePress = useCallback(() => {
    console.log("🏠 Home button pressed");
    scrollToTop();
    // Refresh data after scroll
    setTimeout(() => {
      refreshPosts();
    }, 300);
  }, [scrollToTop, refreshPosts]);


  // Handler to update likes in context
  const handleLike = useCallback(async (postId) => {
    if (!user) return;

    console.log(`handleLike called for post ${postId}`);

    // Variable to store original state and liked status
    let originalPosts = null;
    let liked = false;

    // Optimistic update - update context immediately
    setPosts((prevPosts) => {
      // Save for rollback
      originalPosts = [...prevPosts];
      
      // Find post and determine liked status
      const currentPost = prevPosts.find(p => p.id === postId || p.sharedPost?.id === postId);
      if (currentPost) {
        if (currentPost.id === postId) {
          liked = currentPost.postLikes?.some(like => like.userId === user.id) || false;
        } else if (currentPost.sharedPost?.id === postId) {
          liked = currentPost.sharedPost.postLikes?.some(like => like.userId === user.id) || false;
        }
      }

      const updatedPosts = prevPosts.map((post) => {
        // Update the post itself
        if (post.id === postId) {
          const newPostLikes = liked
            ? post.postLikes.filter(like => like.userId !== user.id)
            : [...(post.postLikes || []), { userId: user.id, postId: post.id }];
          
          console.log(`Updated likes for post ${postId}: ${post.postLikes?.length || 0} -> ${newPostLikes.length}`);
          
          return {
            ...post,
            postLikes: newPostLikes
          };
        }
        
        // Update shared post if this post contains the liked post
        if (post.sharedPost && post.sharedPost.id === postId) {
          const newPostLikes = liked
            ? post.sharedPost.postLikes.filter(like => like.userId !== user.id)
            : [...(post.sharedPost.postLikes || []), { userId: user.id, postId: postId }];
          
          return {
            ...post,
            sharedPost: {
              ...post.sharedPost,
              postLikes: newPostLikes
            }
          };
        }
        
        return post;
      });
      
      // Return new array to trigger re-render
      // return [...updatedPosts];
      return updatedPosts;
    });

    // API call
    let res;
    if (liked) {
      res = await removePostLike(postId, user.id);
    } else {
      res = await createPostLike({ postId: postId, userId: user.id });
    }

    // Rollback if failed
    if (!res.success) {
      if (originalPosts) {
        setPosts(originalPosts);
      }
      Alert.alert('Like', res.msg || 'Something went wrong');
    } else {
      // Force FlatList re-render to update UI
      // setRefreshKey(prev => prev + 1);
    }
}, [user, setPosts]);

  //  Expose handleHomePress to global scope for BottomNav
  useEffect(() => {
    homeHandlers.handleHomePress = handleHomePress;
    return () => {
      homeHandlers.handleHomePress = null;
    };
  }, [handleHomePress]);


  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        {/* header */}
        <View style={styles.header}>
          <Text style={styles.title}>Mini_Social</Text>
          <View style={styles.icons}>
            <Pressable onPress={() => router.push("search")}>
              <Icon
                name="search"
                size={hp(3.2)}
                strokeWidth={2}
                color={theme.colors.text}
              />
            </Pressable>
            <Pressable onPress={() => router.push("chat")} style={{ position: 'relative' }}>
              <Icon
                name="message"
                size={hp(3.2)}
                strokeWidth={2}
                color={theme.colors.text}
              />
              {/* Unread badge */}
              {totalUnreadCount > 0 && (
                <View style={styles.pill}>
                  <Text style={styles.pillText}>
                    {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                  </Text>
                </View>
              )}
            </Pressable>
            <Pressable onPress={() => router.push("profile")}>              
              <Avatar
                uri={user?.image}
                size={hp(4.3)}
                rounded={theme.radius.sm}
                style={{ borderWidth: 2 }}
              />
            </Pressable>
          </View>
        </View>

        {/* post */}
        <FlatList
          ref={flatListRef}
          data={posts}
          extraData={refreshKey}
          refreshing={refreshing}
          onRefresh={refreshPosts}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listStyle}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            const likePropHandler = handleLike ? () => handleLike(item.id) : undefined;
            return (
              <PostCard 
                key={item.id}
                item={item} 
                currentUser={user} 
                router={router}
                onLikeProp={likePropHandler}
              />
            );
          }}
          onEndReached={() => {
            if (!loading && hasMore) {
              getPosts();
              console.log("got to the end");
            }
          }}
          onEndReachedThreshold={0.2}
          // Performance optimizations
          removeClippedSubviews={true}
          maxToRenderPerBatch={10}
          updateCellsBatchingPeriod={50}
          initialNumToRender={10}
          windowSize={10}
          getItemLayout={(data, index) => ({
            length: 500,
            offset: 500 * index,
            index,
          })}
          ListFooterComponent={
            loading ? (
              <View style={{ marginVertical: posts.length == 0 ? 200 : 30 }}>
                <Loading />
              </View>
            ) : !hasMore ? (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noPosts}>No more posts</Text>
              </View>
            ) : null
          }
        />
      </View>


      {/* <Button title='Đăng xuất' onPress={onLogout}/> */}
    </ScreenWrapper>
  );
};

// Export handle function for BottomNav
export { Home as default };
export const homeHandlers = {
  handleHomePress: null, // Will be set by Home component
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    marginHorizontal: wp(4),
  },
  title: {
    color: theme.colors.text,
    fontSize: hp(3.2),
    fontWeight: theme.fonts.bold,
  },
  avatarImage: {
    height: hp(4.3),
    width: hp(4.3),
    borderRadius: theme.radius.sm,
    borderCurve: "continuous",
    borderColor: theme.colors.gray,
    borderWidth: 3,
  },
  icons: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 18,
  },
  listStyle: {
    paddingTop: 20,
    paddingHorizontal: wp(4),
  },
  noPosts: {
    fontSize: hp(2),
    textAlign: "center",
    color: theme.colors.text,
  },
  pill: {
    position: "absolute",
    right: -10,
    top: -4,
    height: hp(2.2),
    width: hp(2.2),
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 20,
    backgroundColor: theme.colors.roseLight,
  },
  pillText: {
    color: "white",
    fontSize: hp(1.2),
    fontWeight: theme.fonts.bold,
  },
  // bottomNav: {
  //   flexDirection: "row",
  //   justifyContent: "space-around",
  //   alignItems: "center",
  //   paddingVertical: hp(1.5),
  //   paddingHorizontal: wp(4),
  //   backgroundColor: "white",
  //   borderTopWidth: 1,
  //   borderTopColor: theme.colors.gray,
  //   position: "absolute",
  //   bottom: 0,
  //   left: 0,
  //   right: 0,
  // },
  // navItem: {
  //   justifyContent: "center",
  //   alignItems: "center",
  //   padding: hp(1),
  // },
});
