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
import { getFriendIds } from "../../services/friendService";
import {
  createPostLike,
  fetchPost,
  removePostLike
} from "../../services/postService";
import { getUserData } from "../../services/userService";

let limit = 0;
const Home = () => {
  const { user, setAuth } = useAuth();
  const router = useRouter();
  const { posts, setPosts, hasMore, setHasMore, hasInitiallyLoaded } = usePosts();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const { totalUnreadCount } = useChat();
  const { setupChannel, cleanupChannel } = useRealtime();
  
  // Thêm ref cho FlatList
  const flatListRef = useRef(null);


  //  Wrap với useCallback để stable reference
  const checkIfFriendOrMe = useCallback(async (postUserId) => {
    if (!postUserId) return false;
    if (postUserId === user?.id) return true;
    if (!user?.id) return false;

    const friendRes = await getFriendIds(user.id);
    if (!friendRes.success) return false;
    const friendIds = Array.isArray(friendRes.data) ? friendRes.data : [];
    return friendIds.includes(postUserId);
  }, [user?.id]); // Chỉ depend on user.id


  const handlePostEvent = useCallback(async (payload) => {
    try {
      console.log("Realtime event:", payload.eventType, payload.new?.id || payload.old?.id);

      if (payload.eventType === "INSERT" && payload?.new?.id) {
        const newPost = { ...payload.new };

        // CHANGED: ensure user.id ready and check friend relation safely
        const allowed = await checkIfFriendOrMe(newPost.userId);
        if (!allowed) {
          console.log('Post from non-friend, skipping...');
          return;
        }

        // fetch author
        const res = await getUserData(newPost.userId);
        newPost.user = res.success ? res.data : {};
        newPost.postLikes = newPost.postLikes || [];
        newPost.comments = newPost.comments || [{ count: 0 }];

        // CHANGED: guard when sharedPostId exists and is valid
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
        setPosts((prevPosts) =>
          prevPosts.map((p) => (p.id === payload.new.id ? { ...p, ...payload.new } : p))
        );
      }
    } catch (err) {
      console.log("handlePostEvent error:", err);
    }
  }, [setPosts, user?.id, checkIfFriendOrMe]);

  useEffect(() => {
    if (!user?.id) return;

    console.log("📡 [Home] Setting up posts realtime channel");

    // Setup channel qua RealtimeContext
    setupChannel({
      name: "posts",
      table: "posts",
      event: "*",
      onChange: handlePostEvent, // iOS dùng onChange
      onInsert: handlePostEvent,  // Android dùng riêng
      onUpdate: handlePostEvent,
      onDelete: handlePostEvent,
    });

    // Cleanup
    return () => {
      console.log("🧹 [Home] Cleanup posts channel");
      cleanupChannel("posts");
    };
  }, [handlePostEvent, user?.id]); // ✅ Removed setupChannel, cleanupChannel from deps

  // Re-render when returning to Home screen to reflect context changes
  useFocusEffect(
    useCallback(() => {
      // Just force re-render - DON'T fetch data, context is already updated
      setRefreshKey(prev => prev + 1);
      // console.log(" Home screen focused - context already synced");
    }, [])
  );


  
  const refreshPosts = useCallback(async () => {
    setRefreshing(true);
    limit = 0;
    setHasMore(true);
    await getPosts();
    setRefreshing(false);
  }, []);

  // ✅ Scroll to top function
  const scrollToTop = useCallback(() => {
    if (flatListRef.current) {
      flatListRef.current.scrollToOffset({ offset: 0, animated: true });
    }
  }, []);

  // ✅ Handle home press function - exposed to BottomNav
  const handleHomePress = useCallback(() => {
    console.log("🏠 Home button pressed");
    scrollToTop();
    // Refresh data after scroll
    setTimeout(() => {
      refreshPosts();
    }, 300);
  }, [scrollToTop, refreshPosts]);

  const getPosts = async () => {

    if (!user?.id) {
      console.log('getPosts skipped: user.id not ready');
      return null;
    }
    if (!hasMore || loading) return null;
  
    setLoading(true);
    limit = limit + 10;
  
    let res;
    try {
      res = await fetchPost(limit, null, true, user.id);
    } catch (e) {
      console.log('fetchPost threw:', e);
      setLoading(false);
      return;
    }
  
    if (res && res.success) {
      if ((posts || []).length === res.data.length) {
        setHasMore(false);
      }
      setPosts(res.data);
    } else {
      console.log('fetchPost failed:', res?.msg || 'unknown');
    }
  
    setLoading(false);
  };






  // Handler to update likes in context
  const handleLike = useCallback(async (postId) => {
    if (!user) return;

    console.log(`🎯 handleLike called for post ${postId}`);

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
          
          console.log(`🔄 Updated likes for post ${postId}: ${post.postLikes?.length || 0} -> ${newPostLikes.length}`);
          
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
          
          // console.log(`🔄 Updated likes for shared post ${postId}: ${post.sharedPost.postLikes?.length || 0} -> ${newPostLikes.length}`);
          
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
  // }, [user, setPosts, setRefreshKey]);
}, [user, setPosts]);

  // ✅ Expose handleHomePress to global scope for BottomNav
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
          <Text style={styles.title}>EduLink</Text>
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
          // extraData={[refreshKey, handleLike]}
          extraData={refreshKey}
          refreshing={refreshing}
          onRefresh={refreshPosts}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listStyle}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            // console.log(` Rendering PostCard ${item.id}, handleLike=${typeof handleLike}, user=${!!user}`);
            const likePropHandler = handleLike ? () => handleLike(item.id) : undefined;
            // console.log(`Created likePropHandler for ${item.id}: ${typeof likePropHandler}`);
            return (
              <PostCard 
                // key={`${item.id}-${refreshKey}`}
                key={item.id}
                item={item} 
                currentUser={user} 
                router={router}
                onLikeProp={likePropHandler}
              />
            );
          }}
          onEndReached={() => {
            getPosts();
            console.log("got to the end");
          }}
          onEndReachedThreshold={0}
          ListFooterComponent={
            hasMore ? (
              <View style={{ marginVertical: posts.length == 0 ? 200 : 30 }}>
                <Loading />
              </View>
            ) : (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noPosts}>No more posts</Text>
              </View>
            )
          }
        />
      </View>


      {/* <Button title='Đăng xuất' onPress={onLogout}/> */}
    </ScreenWrapper>
  );
};

// ✅ Export handle function for BottomNav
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