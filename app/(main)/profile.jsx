import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useFocusEffect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActionSheetIOS, Alert, Dimensions, FlatList, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Icon from '../../assets/icons'
import Avatar from '../../components/Avatar'
import ImageViewer from '../../components/ImageViewer'
import Loading from '../../components/Loading'
import PostCard from '../../components/PostCard'
import { theme } from '../../constants/theme'
import { useAuth } from '../../contexts/AuthContext'
import { usePosts } from '../../contexts/PostsContext'
import { useRealtime } from '../../contexts/RealtimeContext'
import { hp, wp } from '../../helpers/common'
import { supabase } from '../../lib/supabase'
import { getSupabaseFileUrl, uploadFile } from '../../services/imageService'
import { createOrUpdatePost, createPostLike, fetchPost, removePostLike } from '../../services/postService'
import { updateUser } from '../../services/userService'

const { width: screenWidth } = Dimensions.get('window');
const MEDIA_ITEM_SIZE = (screenWidth - 4) / 3; // 3 columns with small gap

// Component for video thumbnail
const VideoThumbnail = ({ uri, onPress }) => {
  const player = useVideoPlayer(uri, (player) => {
    player.pause();
  });

  return (
    <TouchableOpacity
      style={styles.mediaItem}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <VideoView
        player={player}
        style={styles.mediaImage}
        nativeControls={false}
        contentFit="cover"
      />
      <View style={styles.playIconContainer}>
        <Icon name="play" size={30} color="white" />
      </View>
    </TouchableOpacity>
  );
};

let limit = 0;
const Profile = () => {
  const { user, setAuth, setUserData } = useAuth();
  const { setupChannel, cleanupChannel } = useRealtime();
  const { deletedPostIds, clearDeletedPostId } = usePosts();
  const router = useRouter();
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'photos' | 'videos'
  const [updatingImage, setUpdatingImage] = useState(false); // Loading state for image update
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [viewingImage, setViewingImage] = useState(null);
  const scrollRef = useRef(null);
  const hasInitiallyLoaded = useRef(false);

  // ===== IMAGE VIEWER =====
  const openImageViewer = (imageUri) => {
    setViewingImage(imageUri);
    setImageViewerVisible(true);
  };

  const closeImageViewer = () => {
    setImageViewerVisible(false);
    setViewingImage(null);
  };

  // ===== AVATAR PICKER =====
  const onPickAvatar = async () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Hủy', 'Chụp ảnh', 'Chọn từ thư viện'],
          cancelButtonIndex: 0,
        },
        async (buttonIndex) => {
          if (buttonIndex === 1) {
            await openCameraForAvatar();
          } else if (buttonIndex === 2) {
            await openGalleryForAvatar();
          }
        }
      );
    } else {
      Alert.alert(
        'Đổi ảnh đại diện',
        'Bạn muốn lấy ảnh từ đâu?',
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Chụp ảnh', onPress: openCameraForAvatar },
          { text: 'Thư viện', onPress: openGalleryForAvatar },
        ]
      );
    }
  };

  const openCameraForAvatar = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Thông báo', 'Cần cấp quyền truy cập camera để chụp ảnh');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      await updateAvatarImage(result.assets[0]);
    }
  };

  const openGalleryForAvatar = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      await updateAvatarImage(result.assets[0]);
    }
  };

  const updateAvatarImage = async (imageAsset) => {
    setUpdatingImage(true);
    try {
      // Upload ảnh vào postImages
      const uploadRes = await uploadFile('postImages', imageAsset.uri, true);
      if (!uploadRes.success) {
        Alert.alert('Lỗi', 'Không thể tải ảnh lên');
        setUpdatingImage(false);
        return;
      }

      const newImagePath = uploadRes.data;

      // Cập nhật user
      const updateRes = await updateUser(user?.id, { image: newImagePath });
      if (!updateRes.success) {
        Alert.alert('Lỗi', 'Không thể cập nhật ảnh đại diện');
        setUpdatingImage(false);
        return;
      }

      // Tạo post thông báo (không có body, trạng thái sẽ hiển thị dựa vào post_type)
      const postRes = await createOrUpdatePost({
        userId: user?.id,
        file: newImagePath,
        post_type: 'avatar_update'
      });

      // Cập nhật context với ảnh mới
      const updatedUser = { ...user, image: newImagePath };
      setUserData(updatedUser);

      // Thêm post mới vào đầu danh sách với đầy đủ thông tin user
      if (postRes.success && postRes.data) {
        const newPost = {
          ...postRes.data,
          user: updatedUser,
          postLikes: [],
          comments: []
        };
        setPosts(prev => [newPost, ...prev]);
      }

      setUpdatingImage(false);
      Alert.alert('Thành công', 'Đã cập nhật ảnh đại diện!');
    } catch (error) {
      console.log('Error updating avatar:', error);
      setUpdatingImage(false);
      Alert.alert('Lỗi', 'Đã xảy ra lỗi khi cập nhật ảnh đại diện');
    }
  };

  // ===== COVER IMAGE PICKER =====
  const onPickCover = async () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Hủy', 'Chụp ảnh', 'Chọn từ thư viện'],
          cancelButtonIndex: 0,
        },
        async (buttonIndex) => {
          if (buttonIndex === 1) {
            await openCameraForCover();
          } else if (buttonIndex === 2) {
            await openGalleryForCover();
          }
        }
      );
    } else {
      Alert.alert(
        'Đổi ảnh bìa',
        'Bạn muốn lấy ảnh từ đâu?',
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Chụp ảnh', onPress: openCameraForCover },
          { text: 'Thư viện', onPress: openGalleryForCover },
        ]
      );
    }
  };

  const openCameraForCover = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Thông báo', 'Cần cấp quyền truy cập camera để chụp ảnh');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.7,
    });

    if (!result.canceled) {
      await updateCoverImage(result.assets[0]);
    }
  };

  const openGalleryForCover = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.7,
    });

    if (!result.canceled) {
      await updateCoverImage(result.assets[0]);
    }
  };

  const updateCoverImage = async (imageAsset) => {
    setUpdatingImage(true);
    try {
      // Upload ảnh vào postImages
      const uploadRes = await uploadFile('postImages', imageAsset.uri, true);
      if (!uploadRes.success) {
        Alert.alert('Lỗi', 'Không thể tải ảnh lên');
        setUpdatingImage(false);
        return;
      }

      const newCoverPath = uploadRes.data;

      // Cập nhật user
      const updateRes = await updateUser(user?.id, { coverImage: newCoverPath });
      if (!updateRes.success) {
        Alert.alert('Lỗi', 'Không thể cập nhật ảnh bìa');
        setUpdatingImage(false);
        return;
      }

      // Tạo post thông báo (không có body, trạng thái sẽ hiển thị dựa vào post_type)
      const postRes = await createOrUpdatePost({
        userId: user?.id,
        file: newCoverPath,
        post_type: 'cover_update'
      });

      // Cập nhật context với ảnh mới
      const updatedUser = { ...user, coverImage: newCoverPath };
      setUserData(updatedUser);

      // Thêm post mới vào đầu danh sách với đầy đủ thông tin user
      if (postRes.success && postRes.data) {
        const newPost = {
          ...postRes.data,
          user: updatedUser,
          postLikes: [],
          comments: []
        };
        setPosts(prev => [newPost, ...prev]);
      }

      setUpdatingImage(false);
      Alert.alert('Thành công', 'Đã cập nhật ảnh bìa!');
    } catch (error) {
      console.log('Error updating cover:', error);
      setUpdatingImage(false);
      Alert.alert('Lỗi', 'Đã xảy ra lỗi khi cập nhật ảnh bìa');
    }
  };

  const onLogout = async () => {
    setAuth(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert('Sign out', "Error signing out")
    }
  }

  // ===== REALTIME HANDLER =====
  const handlePostEvent = useCallback(async (payload) => {
    if (payload.eventType === "DELETE" && payload.old?.id) {
      // Xóa post khỏi danh sách
      setPosts((prevPosts) => {
        const newPosts = prevPosts.filter((post) => post.id !== payload.old.id);
        return newPosts;
      });
      return;
    }

    if (payload.eventType === "UPDATE" && payload?.new?.id) {
      // Cập nhật post trong danh sách
      setPosts((prevPosts) =>
        prevPosts.map((p) => (p.id === payload.new.id ? { ...p, ...payload.new } : p))
      );
      return;
    }

    // INSERT: Xử lý post mới (từ newPost hoặc update avatar/cover)
    if (payload.eventType === "INSERT" && payload?.new?.id) {
      const newPost = { ...payload.new };
      
      // Fetch user data
      const { data: userData } = await supabase
        .from("users")
        .select("id, name, image")
        .eq("id", newPost.userId)
        .single();
      
      newPost.user = userData || {};
      newPost.postLikes = [];
      newPost.comments = [{ count: 0 }];

      // Load sharedPost nếu có
      if (newPost.sharedPostId) {
        const { data: sharedPostData } = await supabase
          .from("posts")
          .select(`*, user: users(id,name,image)`)
          .eq("id", newPost.sharedPostId)
          .single();
        if (sharedPostData) newPost.sharedPost = sharedPostData;
      }

      console.log("[Profile] Adding new post:", newPost.id);
      setPosts(prevPosts => {
        const exists = prevPosts.some(p => p.id === newPost.id);
        if (exists) return prevPosts;
        return [newPost, ...prevPosts];
      });
    }
  }, []);

  // Setup realtime channel cho posts của user
  useEffect(() => {
    if (!user?.id) return;

    setupChannel({
      name: `profile_posts_${user.id}`,
      table: "posts",
      filter: `userId=eq.${user.id}`,
      event: "*",
      onChange: handlePostEvent,
      onUpdate: handlePostEvent,
      onDelete: handlePostEvent,
    });

    return () => {
      cleanupChannel(`profile_posts_${user.id}`);
    };
  }, [user?.id, handlePostEvent, setupChannel, cleanupChannel]);

  useEffect(() => {
    if (!hasInitiallyLoaded.current && user?.id) {
      getPosts();
      hasInitiallyLoaded.current = true;
    }
  }, [user?.id]);

  // Xử lý khi có posts bị xóa từ PostDetails (thông qua PostsContext)
  useEffect(() => {
    if (deletedPostIds && deletedPostIds.size > 0) {
      console.log("[Profile] Removing deleted posts:", [...deletedPostIds]);
      setPosts((prevPosts) => 
        prevPosts.filter((post) => !deletedPostIds.has(post.id))
      );
      // Clear các deletedPostIds đã xử lý
      deletedPostIds.forEach(id => clearDeletedPostId(id));
    }
  }, [deletedPostIds, clearDeletedPostId]);

  // Sync lại posts khi quay lại profile
  useFocusEffect(
    useCallback(() => {
      if (hasInitiallyLoaded.current && user?.id) {
        // Kiểm tra và xóa các posts đã bị xóa
        if (deletedPostIds && deletedPostIds.size > 0) {
          console.log("[Profile] Focus: Removing deleted posts:", [...deletedPostIds]);
          setPosts((prevPosts) => 
            prevPosts.filter((post) => !deletedPostIds.has(post.id))
          );
          deletedPostIds.forEach(id => clearDeletedPostId(id));
        }
      }
    }, [user?.id, deletedPostIds, clearDeletedPostId])
  );

  const getPosts = async () => {
    if (!hasMore || !user?.id) return null;
    limit = limit + 10;

    let res = await fetchPost(limit, user.id, false, user.id);
    if (res.success) {
      if (posts.length === res.data.length) {
        setHasMore(false);
      }
      setPosts(res.data);
    }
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

    let originalPosts = null;
    let liked = false;

    setPosts((prevPosts) => {
      originalPosts = [...prevPosts];
      
      const currentPost = prevPosts.find(p => p.id === postId || p.sharedPost?.id === postId);
      if (currentPost) {
        if (currentPost.id === postId) {
          liked = currentPost.postLikes?.some(like => like.userId === user.id) || false;
        } else if (currentPost.sharedPost?.id === postId) {
          liked = currentPost.sharedPost.postLikes?.some(like => like.userId === user.id) || false;
        }
      }

      const updatedPosts = prevPosts.map((post) => {
        if (post.id === postId) {
          const newPostLikes = liked
            ? post.postLikes.filter(like => like.userId !== user.id)
            : [...(post.postLikes || []), { userId: user.id, postId: post.id }];
          
          return { ...post, postLikes: newPostLikes };
        }
        
        if (post.sharedPost && post.sharedPost.id === postId) {
          const newPostLikes = liked
            ? post.sharedPost.postLikes.filter(like => like.userId !== user.id)
            : [...(post.sharedPost.postLikes || []), { userId: user.id, postId: postId }];
          return { ...post, sharedPost: { ...post.sharedPost, postLikes: newPostLikes } };
        }
        
        return post;
      });
      return updatedPosts;
    });

    let res;
    if (liked) {
      res = await removePostLike(postId, user.id);
    } else {
      res = await createPostLike({ postId: postId, userId: user.id });
    }

    if (!res.success) {
      if (originalPosts) {
        setPosts(originalPosts);
      }
      Alert.alert('Like', res.msg || 'Something went wrong');
    }
  }, [user, setPosts]);

  // Extract photos from posts
  const photos = useMemo(() => {
    const photoList = [];
    posts.forEach(post => {
      if (post.file && typeof post.file === 'string') {
        if (post.file.includes('postImages')) {
          photoList.push({ uri: getSupabaseFileUrl(post.file)?.uri, postId: post.id });
        }
      } else if (post.file && Array.isArray(post.file)) {
        post.file.forEach(f => {
          if (f.includes('postImages')) {
            photoList.push({ uri: getSupabaseFileUrl(f)?.uri, postId: post.id });
          }
        });
      }
    });
    return photoList;
  }, [posts]);

  // Extract videos from posts
  const videos = useMemo(() => {
    const videoList = [];
    posts.forEach(post => {
      if (post.file && typeof post.file === 'string') {
        if (post.file.includes('postVideos')) {
          videoList.push({ uri: getSupabaseFileUrl(post.file)?.uri, postId: post.id });
        }
      } else if (post.file && Array.isArray(post.file)) {
        post.file.forEach(f => {
          if (f.includes('postVideos')) {
            videoList.push({ uri: getSupabaseFileUrl(f)?.uri, postId: post.id });
          }
        });
      }
    });
    return videoList;
  }, [posts]);

  // Render media grid for photos/videos tabs
  const renderMediaGrid = () => {
    const data = activeTab === 'photos' ? photos : videos;
    
    if (data.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Icon name={activeTab === 'photos' ? 'image' : 'video'} size={50} color={theme.colors.textLight} />
          <Text style={styles.emptyText}>
            {activeTab === 'photos' ? 'Chưa có ảnh nào' : 'Chưa có video nào'}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.mediaGrid}>
        {data.map((item, index) => (
          activeTab === 'photos' ? (
            <TouchableOpacity
              key={index}
              style={styles.mediaItem}
              onPress={() => router.push({ pathname: '/postDetails', params: { postId: item.postId } })}
              activeOpacity={0.8}
            >
              <Image
                source={{ uri: item.uri }}
                style={styles.mediaImage}
                contentFit="cover"
              />
            </TouchableOpacity>
          ) : (
            <VideoThumbnail
              key={index}
              uri={item.uri}
              onPress={() => router.push({ pathname: '/postDetails', params: { postId: item.postId } })}
            />
          )
        ))}
      </View>
    );
  };

  const insets = useSafeAreaInsets();

  if (!user?.id) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={styles.center}>
          <Loading />
        </View>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" translucent backgroundColor="transparent" />
      {activeTab === 'posts' ? (
        <FlatList
          ref={scrollRef}
          data={posts}
          ListHeaderComponent={
            <ProfileHeader 
              user={user} 
              router={router} 
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              topInset={insets.top}
              onPickAvatar={onPickAvatar}
              onPickCover={onPickCover}
              updatingImage={updatingImage}
              openImageViewer={openImageViewer}
            />
          }
          extraData={refreshKey}
          refreshing={refreshing}
          onRefresh={refreshPosts}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listStyle}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <View style={styles.postWrapper}>
              <PostCard
                key={item.id}
                item={item}
                currentUser={user}
                router={router}
                onLikeProp={() => handleLike(item.id)}
                currentScreen="profile"
                screenUserId={user?.id}
                scrollToTopRef={scrollRef}
              />
            </View>
          )}
          onEndReached={getPosts}
          onEndReachedThreshold={0}
          ListFooterComponent={
            hasMore ? (
              <View style={{ marginVertical: posts.length === 0 ? 100 : 30 }}>
                <Loading />
              </View>
            ) : (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noPosts}>Không còn bài viết nào</Text>
              </View>
            )
          }
        />
      ) : (
        <FlatList
          data={[]}
          ListHeaderComponent={
            <>
              <ProfileHeader
                user={user}
                router={router}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                topInset={insets.top}
                onPickAvatar={onPickAvatar}
                onPickCover={onPickCover}
                updatingImage={updatingImage}
                openImageViewer={openImageViewer}
              />
              {renderMediaGrid()}
            </>
          }
          refreshing={refreshing}
          onRefresh={refreshPosts}
          showsVerticalScrollIndicator={false}
          renderItem={null}
        />
      )}

      {/* Image Viewer */}
      <ImageViewer visible={imageViewerVisible} imageUri={viewingImage} onClose={closeImageViewer} />
    </View>
  )
}

const ProfileHeader = ({ user, router, activeTab, setActiveTab, topInset, onPickAvatar, onPickCover, updatingImage, openImageViewer }) => {
  const coverImageSource = user?.coverImage 
    ? getSupabaseFileUrl(user.coverImage)
    : null;
  const avatarImageSource = user?.image 
    ? getSupabaseFileUrl(user.image)
    : null;

  return (
    <View style={styles.headerContainer}>
      {/* Loading Overlay */}
      {updatingImage && (
        <View style={styles.loadingOverlay}>
          <Loading />
          <Text style={styles.loadingText}>Đang cập nhật...</Text>
        </View>
      )}

      {/* Cover Image */}
      <Pressable style={styles.coverContainer} onPress={() => coverImageSource && openImageViewer(coverImageSource)}>
        {coverImageSource ? (
          <Image 
            source={coverImageSource} 
            style={styles.coverImage} 
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={styles.coverPlaceholder} />
        )}
        
        {/* Back Button */}
        <TouchableOpacity 
          style={[styles.backButton, { top: topInset + hp(1) }]} 
          onPress={() => router.back()}
        >
          <Icon name="arrowLeft" size={24} color="white" strokeWidth={2} />
        </TouchableOpacity>

      </Pressable>

      {/* Avatar */}
      <View style={styles.avatarWrapper}>
        <Pressable style={styles.avatarContainer} onPress={() => avatarImageSource && openImageViewer(avatarImageSource)}>
          <Avatar
            uri={user?.image}
            size={hp(12)}
            rounded={theme.radius.xxl * 1.8}
          />
          <Pressable style={styles.editAvatarIcon} onPress={onPickAvatar}>
            <Icon name="camera" size={16} strokeWidth={2.5} color={theme.colors.textDark} />
          </Pressable>
        </Pressable>

        {/* Right side: Edit Cover + Friends */}
        <View style={styles.rightSection}>
          {/* Edit Cover Button */}
          <TouchableOpacity 
            style={styles.editCoverButton}
            onPress={onPickCover}
          >
            <Icon name="camera" size={16} color={theme.colors.textDark} strokeWidth={2} />
            <Text style={styles.editCoverText}>Sửa ảnh bìa</Text>
          </TouchableOpacity>

          {/* Friends Count */}
          <TouchableOpacity 
            style={styles.friendsBox}
            onPress={() => router.push('/friendsList')}
          >
            <Text style={styles.friendsCount}>{user?.friendCount || 0}</Text>
            <Text style={styles.friendsLabel}>Bạn bè</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* User Info */}
      <View style={styles.userInfo}>
        <Text style={styles.userName}>{user?.name}</Text>
        <Text style={styles.userEmail}>{user?.email}</Text>
      </View>

      {/* Edit Profile Button */}
      <TouchableOpacity 
        style={styles.editProfileButton}
        onPress={() => router.push('editProfile')}
      >
        <Icon name="edit" size={18} color={theme.colors.text} strokeWidth={2} />
        <Text style={styles.editProfileText}>Chỉnh sửa hồ sơ</Text>
      </TouchableOpacity>

      {/* Bio Section */}
      {user?.bio && (
        <View style={styles.bioSection}>
          <Text style={styles.bioTitle}>Giới thiệu</Text>
          <Text style={styles.bioText}>{user.bio}</Text>
        </View>
      )}

      {/* Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'posts' && styles.tabActive]}
          onPress={() => setActiveTab('posts')}
        >
          <Text style={[styles.tabText, activeTab === 'posts' && styles.tabTextActive]}>
            Bài viết
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'photos' && styles.tabActive]}
          onPress={() => setActiveTab('photos')}
        >
          <Text style={[styles.tabText, activeTab === 'photos' && styles.tabTextActive]}>
            Ảnh
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'videos' && styles.tabActive]}
          onPress={() => setActiveTab('videos')}
        >
          <Text style={[styles.tabText, activeTab === 'videos' && styles.tabTextActive]}>
            Video
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default Profile

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listStyle: {
    paddingBottom: 30,
  },
  postWrapper: {
    paddingHorizontal: wp(4),
    marginTop: hp(1),
  },
  noPosts: {
    fontSize: hp(2),
    textAlign: 'center',
    color: theme.colors.textLight,
  },

  // Loading Overlay
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  loadingText: {
    marginTop: hp(1),
    fontSize: hp(1.8),
    color: theme.colors.text,
    fontWeight: theme.fonts.medium,
  },

  // Header Styles
  headerContainer: {
    backgroundColor: 'white',
    position: 'relative',
  },
  coverContainer: {
    height: hp(25),
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#BDBDBD',
  },
  backButton: {
    position: 'absolute',
    left: wp(4),
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rightSection: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: hp(0.8),
    marginBottom: hp(1),
  },
  editCoverButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'white',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray,
  },
  editCoverText: {
    fontSize: hp(1.3),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },

  // Avatar Section
  avatarWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    marginTop: -hp(6),
  },
  // avatarContainer: {
  //   position: 'relative',
  //   borderWidth: 1,
  //   borderColor: 'white',
  //   borderRadius: theme.radius.xxl * 1.8,
  // },
  editAvatarIcon: {
    position: 'absolute',
    bottom: 0,
    right: -5,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 5,
  },
  friendsBox: {
    alignItems: 'center',
    backgroundColor: 'white',
    paddingHorizontal: wp(5),
    paddingVertical: hp(1),
    borderRadius: theme.radius.lg,
    marginBottom: hp(1),
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  friendsCount: {
    fontSize: hp(2.5),
    fontWeight: theme.fonts.bold,
    color: theme.colors.primary,
  },
  friendsLabel: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
  },

  // User Info
  userInfo: {
    paddingHorizontal: wp(4),
    marginTop: hp(1.5),
  },
  userName: {
    fontSize: hp(2.8),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  userEmail: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    marginTop: 2,
  },

  // Edit Profile Button
  editProfileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: wp(4),
    marginTop: hp(2),
    paddingVertical: hp(1.2),
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
  },
  editProfileText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
  },

  // Bio Section
  bioSection: {
    marginHorizontal: wp(4),
    marginTop: hp(2),
    padding: wp(4),
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
  },
  bioTitle: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginBottom: hp(0.5),
  },
  bioText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    lineHeight: hp(2.2),
  },

  // Tabs
  tabsContainer: {
    flexDirection: 'row',
    marginTop: hp(2),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  tab: {
    flex: 1,
    paddingVertical: hp(1.5),
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: theme.colors.primary,
  },
  tabText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textLight,
  },
  tabTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.fonts.semibold,
  },

  // Media Grid
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  mediaItem: {
    width: MEDIA_ITEM_SIZE,
    height: MEDIA_ITEM_SIZE,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  playIconContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  emptyContainer: {
    paddingVertical: hp(10),
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
  },
});