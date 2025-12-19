import { Image } from "expo-image";
import moment from "moment";
import "moment/locale/vi";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { RenderHTML } from "react-native-render-html";
import Icon from "../assets/icons";
import { theme } from "../constants/theme";
import { useReport } from "../contexts/ReportContext";
import { hp, wp } from "../helpers/common";
import { extractPlainText } from "../helpers/text";
import { getSupabaseFileUrl } from "../services/imageService";
import { createPostLike, removePostLike } from "../services/postService";
import Avatar from "./Avatar";
import ImageViewer from "./ImageViewer";

moment.locale("vi");
export const frommatTime = (date) => {
  const createdAt = moment(date);
  const now = moment();
  const diffMinutes = now.diff(createdAt, "minutes");
  const diffHours = now.diff(createdAt, "hours");
  const diffDays = now.diff(createdAt, "days");
  

  if (diffMinutes < 1) {
    return "Vừa xong";
  } else if (diffMinutes < 60) {
    return `${diffMinutes} phút trước`;
  } else if (diffHours < 24) {
    return `${diffHours} giờ trước`;
  } else if (diffDays === 1) {
    return `Hôm qua lúc ${createdAt.format("HH:mm")}`;
  } else if (diffDays < 7) {
    return `${createdAt.format("dddd")} lúc ${createdAt.format("HH:mm")}`;
  } else {
    return createdAt.format("DD/MM/YYYY HH:mm");
  }
};

const textStyle = {
  color: theme.colors.dark,
  fontSize: hp(1.75),
};

const tagsStyles = {
  div: textStyle,
  p: textStyle,
  ol: textStyle,
  h1: {
    color: theme.colors.dark,
  },
  h4: {
    color: theme.colors.dark,
  },
};

// Helper function to get visibility icon
const getVisibilityIcon = (visibility) => {
  switch(visibility) {
    case 'friends':
      return 'users';
    case 'private':
      return 'lock';
    case 'public':
    default:
      return 'globe';
  }
};

const PostCard = ({
  item,
  currentUser,
  router,
  hasShadow = true,
  showMoreIcon = true,
  showDelete = false,
  onDelete = () => {},
  onEdit = () => {},
  onLikeProp,
  currentScreen,     
  screenUserId,      
  scrollToTopRef,
  minimal = false,
  videoNode = null,
  sharedVideoNode = null,
}) => {
  // console.log('post item:', item);
  const shadowStyles = {
    shadowOffset: {
      with: 0,
      height: 2,
    },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 1,
  };

  
  const [likes, setLikes] = useState([]);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const { openReport } = useReport();
  const isOwnPost = currentUser?.id === item?.userId;
  
  // Use ref to always have latest onLikeProp
  const onLikePropRef = useRef(onLikeProp);
  useEffect(() => {
    onLikePropRef.current = onLikeProp;
  }, [onLikeProp]);
  
  useEffect(() => {
    // Always sync from props to ensure consistency
    //console.log(`PostCard ${item?.id}: Syncing likes from props, count=${item?.postLikes?.length || 0}`);
    setLikes(item?.postLikes || []);
  }, [item?.postLikes, item?.id]);

  const uri = getSupabaseFileUrl(item?.file);
  const isVideo = item?.file && item?.file.includes("postVideos");
  // Prefer showing lightweight preview instead of mounting video players in feed to avoid OOM
  const getVideoPoster = (post) => {
    if (!post) return null;
    const posterPath = post.thumbnail || post.videoThumbnail || post.previewImage;
    return posterPath ? getSupabaseFileUrl(posterPath) : null;
  };

  const sharedIsVideo = item?.sharedPost?.file && item?.sharedPost?.file.includes("postVideos");

  const renderVideoPreview = (posterUri, height, onPress) => (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={(e) => {
        e.stopPropagation();
        onPress?.();
      }}
    >
      <View style={[styles.videoPlaceholder, { height }]}>
        {posterUri ? (
          <Image
            source={posterUri}
            transition={100}
            style={styles.videoThumbnail}
            contentFit="cover"
          />
        ) : (
          <View style={[styles.videoThumbnail, styles.videoFallback]} />
        )}
        <View style={styles.videoOverlay} />
        <View style={styles.playControl}>
          <Icon name="play" size={28} color="white" />
          <Text style={styles.videoLabel}>Xem video</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  const onLike = async () => {
    const latestOnLikeProp = onLikePropRef.current;
    //console.log(` PostCard ${item?.id}: onLike called, onLikeProp=${!!latestOnLikeProp}, type=${typeof latestOnLikeProp}`);
    
    // Always check latest onLikeProp from ref
    if (typeof latestOnLikeProp === 'function') {
      //console.log(`Using parent handler for post ${item?.id}`);
      // Optimistic update local state first for instant UI
      const currentlyLiked = likes.find((like) => like.userId == currentUser?.id);
      
      let optimisticLikes;
      if (currentlyLiked) {
        optimisticLikes = likes.filter((like) => like.userId !== currentUser?.id);
      } else {
        optimisticLikes = [...likes, { userId: currentUser?.id, postId: item?.id }];
      }
      setLikes(optimisticLikes);
      
      // Call parent handler - it will update context and persist to DB
      await latestOnLikeProp();
      return;
    }
    
    console.log(` No parent handler, using local logic for post ${item?.id}`);
    if (liked) {
      // remove like
      let updateLikes = likes.filter((like) => like.userId !== currentUser?.id);
      setLikes([...updateLikes]);
      let res = await removePostLike(item?.id, currentUser?.id);
      console.log("remove like:", res);
      if (!res.success) {
        Alert.alert("Post", "Something went wrong");
      }
    } else {
      // create like
      let data = {
        userId: currentUser?.id,
        postId: item?.id,
      };
      setLikes([...likes, data]);
      let res = await createPostLike(data);
      console.log("added like:", res);
      if (!res.success) {
        Alert.alert("Post", "Something went wrong");
      }
    }
  };

  const onShare = async () => {
    let postToShare = item;
    // Nếu bài viết hiện tại là bài đăng lại của bài đăng lại, lấy bài viết gốc
    if (item?.sharedPost?.sharedPost) {
      postToShare = item.sharedPost.sharedPost;
    } else if (item?.sharedPost) {
      postToShare = item.sharedPost;
    }

    // Navigate to share screen với post data
    router.push({
      pathname: "newPost",
      params: {
        sharedPost: JSON.stringify(postToShare),
      },
    });
  };

  const createdAt = frommatTime(item?.created_at);
  const sharedPostCreatedAt = frommatTime(item?.sharedPost?.created_at);
 
  const liked =
    Array.isArray(likes) &&
    likes.filter((like) => like.userId == currentUser?.id)[0]
      ? true
      : false;

  // Debug shared post
  // if (item?.sharedPostId) {
  //   console.log('PostCard - Post has sharedPostId:', item.sharedPostId);
  //   console.log('PostCard - sharedPost data:', item.sharedPost);
  // }

  const handlePostDelete = () => {
    setShowActionMenu(false);
    Alert.alert("Confirm", "Are you sure you want to do this?", [
      {
        text: "Cancel",
        onPress: () => console.log("modal cancelled"),
        style: "cancel",
      },
      {
        text: "Delete",
        onPress: () => onDelete(item),
        style: "destructive",
      },
    ]);
  }

  const handleSharedPostClick = (sharedPost) => {
    if(!sharedPost?.id) return;

    console.log('opening shared post detail: ', sharedPost.id);
    router.push({
      pathname: 'postDetails',
      params: {postId: sharedPost.id}
    });
  };

  const handleAvatarClick = () => {
    const postAuthorId = item?.user?.id;

    if((currentScreen === 'profile' && postAuthorId === currentUser.id) || (currentScreen === 'userProfile' && postAuthorId === screenUserId)){
      if(scrollToTopRef?.current){
        scrollToTopRef.current.scrollToOffset({offset: 0, animated: true});
      }
      return;
    }

    if(postAuthorId === currentUser.id){
      router.push('/profile');
    } else{
      router.push(`/userProfile?userId=${postAuthorId}`);
    }
  };

  const handleSharedPostAuthorClick = () =>{
    const sharedAuthorId = item?.sharedPost?.user?.id;
    if(!sharedAuthorId) return;

    if(sharedAuthorId === currentUser.id){
      router.push('/profile');
    } else {
      router.push(`/userProfile?userId=${sharedAuthorId}`);
    }
  };

  const openPostDetails = () => {
    if (showActionMenu) {
      setShowActionMenu(false);
      return;
    }
    if (!showMoreIcon) return;
    router.push({ pathname: "postDetails", params: { postId: item?.id } });
  };

  const handleToggleMenu = (e) => {
    e.stopPropagation();
    setShowActionMenu((prev) => !prev);
  };

  const handleReportPost = () => {
    if (!item?.id) return;
    const preview = extractPlainText(item?.body || "");
    openReport({
      contentType: "post",
      contentId: item.id,
      targetLabel: "bài viết",
      metadata: {
        subtitle: item?.user?.name ? `Đăng bởi ${item.user.name}` : undefined,
        preview: preview?.slice(0, 160),
      },
    });
    setShowActionMenu(false);
  };

  // Handle image press to open viewer
  const handleImagePress = (imageUri) => {
    setSelectedImage(imageUri);
    setImageViewerVisible(true);
  };

  const handleCloseImageViewer = () => {
    setImageViewerVisible(false);
    setSelectedImage(null);
  };


  return (
    <Pressable 
      style={[styles.container, hasShadow && shadowStyles]}
      onPress={openPostDetails}
    >
      {!minimal && (
      <View style={styles.header}>
        {/* user info and post time */}
        <Pressable 
          style={styles.userInfo}
          onPress={(e) => {
            e.stopPropagation();
            handleAvatarClick();
          }}
        > 
          <Avatar
            size={hp(4.5)}
            uri={item?.user?.image}
            rounded={theme.radius.md}
          />
          <View style={{ gap: 2 }}>
            <View style={styles.usernameRow}>
              <Text style={styles.username}>{item?.user?.name}</Text>
              {item?.post_type === 'avatar_update' && (
                <Text style={styles.postTypeText}> da cap nhat anh dai dien.</Text>
              )}
              {item?.post_type === 'cover_update' && (
                <Text style={styles.postTypeText}> da cap nhat anh bia.</Text>
              )}
            </View>
            <View style={styles.postMetaRow}>
              <Text style={styles.postTime}>{createdAt}</Text>
              <Icon 
                name={getVisibilityIcon(item?.visibility)} 
                size={12} 
                color={theme.colors.textLight}
                strokeWidth={2}
              />
            </View>
          </View>
        </Pressable>
      </View>
      )}

      {/* post body and media */}
      <View style={styles.content}>
        <View style={styles.postBody}>
          {item?.body && (
            <RenderHTML
              contentWidth={wp(100)}
              source={{ html: item?.body }}
              tagsStyles={tagsStyles}
            />
          )}
        </View>

        {/* post image */}
        {item?.file && item?.file?.includes("postImages") && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={(e) => {
              e.stopPropagation();
              handleImagePress(getSupabaseFileUrl(item?.file));
            }}
          >
            <Image
              source={getSupabaseFileUrl(item?.file)}
              transition={100}
              style={styles.postMedia}
              contentFit="cover"
            />
          </TouchableOpacity>
        )}

        {/* post video */}
        {item?.file && item?.file?.includes("postVideos") && (
          videoNode || renderVideoPreview(getVideoPoster(item), hp(30), openPostDetails)
        )}

        {/* Shared Post */}
        {item?.isSharedPost && (
         (item?.sharedPost && item?.sharedPost?.id) ? (
          <TouchableOpacity 
            onPress={(e) => {
              e.stopPropagation();
              handleSharedPostClick(item.sharedPost);
            }}
          >
          <View style={styles.sharedPostCard}>
            <Pressable
             style={styles.sharedPostHeader}
             onPress={(e) => {
              e.stopPropagation();
              handleSharedPostAuthorClick();
             }}
            > 
              <Avatar
                uri={item?.sharedPost?.user?.image}
                size={hp(3.5)}
                rounded={theme.radius.sm}
              />
              <View style={{ gap: 2 }}>
                <Text style={styles.sharedUsername}>
                  {item?.sharedPost?.user?.name}
                </Text>
                <Text style={styles.postTime}>
                  {sharedPostCreatedAt}
                </Text>
              </View>
            </Pressable>

            <View style={styles.sharedPostBody}>
              {item?.sharedPost?.body && (
                <RenderHTML
                  contentWidth={wp(85)}
                  source={{ html: item?.sharedPost?.body }}
                  tagsStyles={tagsStyles}
                />
              )}
            </View>

            {item?.sharedPost?.file && (
              <>
                {item?.sharedPost?.file?.includes("postImages") && (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleImagePress(getSupabaseFileUrl(item?.sharedPost?.file));
                    }}
                  >
                    <Image
                      source={getSupabaseFileUrl(item?.sharedPost?.file)}
                      transition={100}
                      style={styles.sharedPostMedia}
                      contentFit="cover"
                    />
                  </TouchableOpacity>
                )}
                {item?.sharedPost?.file?.includes("postVideos") && (
                  sharedVideoNode ||
                  renderVideoPreview(
                    getVideoPoster(item?.sharedPost),
                    hp(40),
                    () => handleSharedPostClick(item.sharedPost)
                  )
                )}
              </>
            )}
          </View>
          </TouchableOpacity>
          ) : (
             // Shared post đã bị xóa - hiển thị thông báo
              <View style={[styles.sharedPostCard, styles.deletedPostCard]}>
              <Icon 
                name="delete" 
                size={hp(5)} 
                color={theme.colors.textLight} 
              />
              <Text style={styles.deletedPostText}>
                Bài viết gốc đã bị xóa
              </Text>
            </View>
          )
        )}
      </View>

      {/* like, cmt, share */}
      <View style={styles.footer}>
        <TouchableOpacity
         style={styles.footerButton}
         onPress={(e) => {
          e.stopPropagation();
          onLike();
         }}
        >
            <Icon
              name="heart"
              size={24}
              fill={liked ? theme.colors.rose : "transparent"}
              color={liked ? theme.colors.rose : theme.colors.textLight}
            />
          <Text style={styles.count}>{likes?.length}</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.footerButton}
          onPress={(e) => {
            e.stopPropagation();  // ✅ Prevent parent click
            openPostDetails();
          }}
        >
          <Icon name="comment" size={24} color={theme.colors.textLight} />
          <Text style={styles.count}>{item?.comments[0]?.count}</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.footerButton}
          onPress={(e) => {
            e.stopPropagation();  // ✅ Prevent parent click
            onShare();
          }}
        >
          <Icon name="share" size={24} color={theme.colors.textLight} />
        </TouchableOpacity>
      </View>

      {/* Image Viewer Modal */}
      <ImageViewer
        visible={imageViewerVisible}
        imageUri={selectedImage}
        onClose={handleCloseImageViewer}
      />
    </Pressable>
  );
};

// Optimize rendering with React.memo and custom comparison
const arePropsEqual = (prevProps, nextProps) => {
  // Re-render only if these props change
  return (
    prevProps.item?.id === nextProps.item?.id &&
    (prevProps.item?.postLikes?.length || 0) ===
      (nextProps.item?.postLikes?.length || 0) &&
    (prevProps.item?.comments?.[0]?.count || 0) ===
      (nextProps.item?.comments?.[0]?.count || 0) &&
    prevProps.item?.body === nextProps.item?.body &&
    prevProps.item?.file === nextProps.item?.file &&
    prevProps.currentUser?.id === nextProps.currentUser?.id &&
    prevProps.showDelete === nextProps.showDelete &&
    prevProps.minimal === nextProps.minimal
  );
};

export default React.memo(PostCard, arePropsEqual);

const styles = StyleSheet.create({
  container: {
    gap: 10,
    marginBottom: 15,
    borderRadius: theme.radius.xxl * 1.1,
    borderCurve: "continuous",
    padding: 10,
    paddingVertical: 12,
    backgroundColor: "white",
    borderWidth: 0.5,
    borderColor: theme.colors.gray,
    shadowColor: "#000",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  username: {
    fontSize: hp(1.7),
    color: theme.colors.textDark,
    fontWeight: theme.fonts.medium,
    marginRight: hp(1),
  },
  usernameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  postTypeText: {
    fontSize: hp(1.7),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.regular,
  },
  postTime: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.medium,
  },
  postMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  content: {
    gap: 10,
    // marginBottom: 10,
  },
  postMedia: {
    height: hp(40),
    width: "100%",
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
  },
  videoPlaceholder: {
    width: "100%",
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "#0f172a",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  videoThumbnail: {
    width: "100%",
    height: "100%",
  },
  videoFallback: {
    backgroundColor: "#0f172a",
  },
  videoOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  playControl: {
    position: "absolute",
    top: "50%",
    left: "50%",
    transform: [{ translateX: -24 }, { translateY: -24 }],
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  videoLabel: {
    color: "white",
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
  },
  postBody: {
    marginLeft: 5,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  footerButton: {
    marginLeft: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  menuWrapper: {
    position: "relative",
    alignItems: "flex-end",
  },
  menuDropdown: {
    position: "absolute",
    top: hp(3),
    right: 0,
    backgroundColor: "white",
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    paddingVertical: 4,
    minWidth: wp(40),
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
    zIndex: 20,
  },
  menuItem: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  menuText: {
    fontSize: hp(1.7),
    color: theme.colors.textDark,
  },
  menuDanger: {
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  menuDangerText: {
    color: theme.colors.rose,
    fontWeight: theme.fonts.semibold,
  },
  count: {
    color: theme.colors.text,
    fontSize: hp(1.8),
  },
  sharedPostCard: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
    padding: 10,
    backgroundColor: "#f8f9fa",
    marginTop: 10,
  },
  sharedPostHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  sharedUsername: {
    fontSize: hp(1.5),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  sharedPostBody: {
    marginBottom: 8,
  },
  sharedPostMedia: {
    height: hp(40),
    width: "100%",
    borderRadius: theme.radius.md,
    borderCurve: "continuous",
    marginTop: 8,
  },
  deletedPostCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp(3),
    backgroundColor: '#f0f0f0',
  },
  deletedPostText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    marginTop: hp(1),
    fontStyle: 'italic',
  },
});