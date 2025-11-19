import { useFocusEffect } from '@react-navigation/native'
import { useRouter } from 'expo-router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, FlatList, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import Icon from '../../assets/icons'
import Avatar from '../../components/Avatar'
import Header from '../../components/Header'
import Loading from '../../components/Loading'
import PostCard from '../../components/PostCard'
import ScreenWrapper from '../../components/ScreenWrapper'
import { theme } from '../../constants/theme'
import { useAuth } from '../../contexts/AuthContext'
import { hp, wp } from '../../helpers/common'
import { supabase } from '../../lib/supabase'
import { createPostLike, fetchPost, removePostLike } from '../../services/postService'


let limit = 0;
const Profile = () => {
  const {user, setAuth} = useAuth();
  const router = useRouter();
  // const { posts, setPosts, hasMore, setHasMore } = usePosts();
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const scrollRef = useRef(null);
  const hasInitiallyLoaded = useRef(false);

  const onLogout = async () => {
      setAuth(null);
      const {error} = await supabase.auth.signOut();
      if (error) {
        Alert.alert('Sign out', "Error signing out")
      }
    }
  
  useEffect(() => {
    if(!hasInitiallyLoaded.current && user?.id){
      console.log('🔄 Profile: Initial load');
      getPosts();
      hasInitiallyLoaded.current = true;
    }
  },[user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (hasInitiallyLoaded.current && user?.id) {
        console.log('👁️ Profile focused, refreshing...');
        refreshPosts();
      }
    }, [user?.id])
  );

  const getPosts = async () =>{

    if(!hasMore || !user?.id) return null;
    limit = limit + 10;
    console.log('📍 Profile fetching posts for user: ', user.id, 'limit:', limit);

    let res = await fetchPost(limit, user.id, false, user.id);
    if(res.success){
      console.log(`✅ Profile loaded ${res.data.length} posts`);
      if(posts.length === res.data.length) {
        setHasMore(false);
      }
      setPosts(res.data);
    } else {
      console.log('❌ Profile fetch failed:', res.msg);
    }
  };
    
  const handleLogout = () => {
    // show confim modal
    Alert.alert('Confirm', 'Are you sure you want to logout?', [
      {
        text: 'Cancel',
        onPress: () => console.log('modal cancelled'),
        style: 'cancel'
      },
      {
        text: 'Logout',
        onPress: () => onLogout(),
        style: 'destructive',
      }
    ])
  };

   const refreshPosts = useCallback(async () => {
      setRefreshing(true);
      limit = 0;
      setHasMore(true);
      await getPosts();
      setRefreshing(false);
    }, []);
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

  return (
    <ScreenWrapper bg="white">
              <FlatList
                ref={scrollRef}
                data={posts}
                ListHeaderComponent={<UserHeader user={user} router={router} handleLogout={handleLogout}/>}
                ListHeaderComponentStyle={{marginBottom: 30}}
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
                      currentScreen="profile"
                      screenUserId={user.id}
                      scrollToTopRef={scrollRef}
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
                    <View style={{ marginVertical: posts.length == 0 ? 100 : 30 }}>
                      <Loading />
                    </View>
                  ) : (
                    <View style={{ marginVertical: 30 }}>
                      <Text style={styles.noPosts}>No more posts</Text>
                    </View>
                  )
                }
              />
      
    </ScreenWrapper>
  )
}

const UserHeader = ({user, router, handleLogout}) => {
  return(
    <View style={{flex:1, backgroundColor: 'white', paddingHorizontal: wp(4)}}>
      <View>
        <Header title="Profile" mb={30}/>
        {/* <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Icon name="logout" color={theme.colors.rose}/>
        </TouchableOpacity> */}

      </View>
      <View style={styles.container}>
        <View style={{gap: 15}}>
          <View style={styles.avatarContainer}>
            <Avatar
              uri ={user?.image}
              size = {hp(12)}
              rounded={theme.radius.xxl*1.4}

            />
            <Pressable style={styles.editIcon} onPress={() => router.push('editProfile')}>
              <Icon name="edit" strokeWidth={2.5} size={20}/>
            </Pressable>
          </View>
          {/* username and address */}
          <View style={{alignItems: 'center', gap: 4}}>
            <Text style={styles.userName}>{user && user.name}</Text>
            <Text style={styles.infoText}>{user && user.address}</Text>
          </View>

          {/* Friends button */}
          <TouchableOpacity
            style={styles.friendsButton}
            onPress={() => router.push('/friendsList')}
            activeOpacity={0.7}
          >
            <View style={styles.friendsButtonContent}>
              <Icon name="user" size={hp(2.5)} color={theme.colors.textDark} strokeWidth={2.5}/>
              <View style={styles.friendsButtonText}>
                <Text style={styles.friendsCount}>
                  {user?.friendCount || 0}
                </Text>
                <Text style={styles.friendsLabel}>Bạn bè</Text>
              </View>
            </View>
            <Icon name="arrowLeft" size={hp(2.5)} color={theme.colors.textLight} strokeWidth={2.5}/>
          </TouchableOpacity>
          {/* email, phone, bio */}
          <View style={{gap:10}}>
            <View style={styles.info}>
              <Icon name="mail" size={20} color={theme.colors.textLight}/>
              <Text style={styles.infoText}>
                {user && user.email}
              </Text>
            </View>
            {
              user && user.phoneNumber && (
                <View style={styles.info}>
                  <Icon name="call" size={20} color={theme.colors.textLight}/>
                  <Text style={styles.infoText}>
                    {user && user.phoneNumber}
                  </Text>
                </View>
              )
            }
            {
              user && user.bio && (
                  <Text style={styles.infoText}>{user.bio}</Text>
                
              )
            }
            

          </View>
        </View>  
      </View>
    </View>
  )
}


export default Profile

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerContainner: {
    marginHorizontal: wp(4),
    marginBottom: 20,
  },
  headerShape:{
    width: wp(100),
    height: hp(20),
  },
  avatarContainer: {
    height: hp(12),
    width: hp(12),
    alignSelf: 'center',
  },
  editIcon: {
    position: 'absolute',
    bottom: 0,
    right: -12,
    padding: 7,
    borderRadius: 50,
    backgroundColor: 'white',
    shadowColor: theme.colors.textLight,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 7,
  },
  userName:{
    fontSize: hp(3),
    fontWeight: '500',
    color: theme.colors.textDark,
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  infoText: {
    fontSize: hp(1.6),
    fontWeight: '500',
    color: theme.colors.textLight,
  },
  logoutButton: {
    position: 'absolute',
    right: 0,
    padding: 5,
    borderRadius: theme.radius.sm,
    backgroundColor: '#fee2e2',
  },
  listStyle: {
    paddingHorizontal: wp(4),
    paddingBottom: 30,
  },
  noPosts: {
    fontSize: hp(2),
    textAlign: 'center',
    color: theme.colors.text,
  },
  // Friends button styles
  friendsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.gray,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderRadius: theme.radius.xl,
    marginTop: hp(1),
  },
  friendsButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  friendsButtonText: {
    gap: 2,
  },
  friendsCount: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  friendsLabel: {
    fontSize: hp(1.5),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textLight,
  },

})