import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "../../assets/icons";
import Avatar from "../../components/Avatar";
import CommentItem from "../../components/CommentItem";
import Loading from "../../components/Loading";
import MentionInput from "../../components/MentionInput";
import PostCard, { frommatTime } from "../../components/PostCard";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { usePosts } from "../../contexts/PostsContext";
import { useRealtime } from "../../contexts/RealtimeContext";
import { useReport } from "../../contexts/ReportContext";
import { hp, wp } from "../../helpers/common";
import { extractPlainText } from "../../helpers/text";
import { getSupabaseFileUrl } from "../../services/imageService";
import { extractMentionedUserIds } from "../../services/mentionService.js";
import { createMentionNotifications, createNotification } from "../../services/notificationService.js";
import {
  createComment,
  createCommentReply,
  createPostLike,
  fetchPosDetails,
  removeComment,
  removePost,
  removePostLike,
} from "../../services/postService";
import { getUserData } from "../../services/userService.js";

const ZWSP = "\u200b";

const PostDetails = () => {
  const { postId } = useLocalSearchParams();
  const { user } = useAuth();
  const { posts, setPosts, markPostAsDeleted } = usePosts();
  const { setupChannel, cleanupChannel } = useRealtime();
  const { openReport } = useReport();
  const router = useRouter();
  const [startLoading, setStartLoading] = useState(true);
  const [post, setPost] = useState(null);
  const inputRef = useRef(null);
  const scrollRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const insets = useSafeAreaInsets();
  
  // Comment/Reply states 
  const [commentText, setCommentText] = useState("");
  const [replyingTo, setReplyingTo] = useState(null); // {id, username, parentCommentId, isReply}

  // Video players for main and shared posts (only in detail to avoid OOM in feed)
  const mainVideoUri = post?.file && post?.file.includes("postVideos")
    ? getSupabaseFileUrl(post.file)
    : null;
  const sharedVideoUri = post?.sharedPost?.file && post?.sharedPost?.file.includes("postVideos")
    ? getSupabaseFileUrl(post.sharedPost.file)
    : null;

  const mainVideoPlayer = useVideoPlayer(mainVideoUri, (player) => {
    if (player) player.loop = true;
  });
  const sharedVideoPlayer = useVideoPlayer(sharedVideoUri, (player) => {
    if (player) player.loop = true;
  });
  
  const handleReportPost = () => {
    if (!post?.id) return;
    setShowMenu(false);
    const preview = extractPlainText(post?.body || "");
    openReport({
      contentType: "post",
      contentId: post.id,
      targetLabel: "bài viết",
      metadata: {
        subtitle: post?.user?.name ? `Đăng bởi ${post.user.name}` : undefined,
        preview: preview?.slice(0, 160),
      },
    });
  };

  // Sync post to context - stable function không cần useCallback
  const syncPostToContext = (updatedPost) => {
    setPosts((prevPosts) =>
      prevPosts.map((p) => {
        // If this is the post itself -> replace only relevant fields
        if (String(p.id) === String(updatedPost.id)) {
          return {
            ...p,
            body: updatedPost.body ?? p.body,
            file: updatedPost.file ?? p.file,
            postLikes: updatedPost.postLikes !== undefined ? updatedPost.postLikes : p.postLikes,
            comments: updatedPost.comments
              ? [{ count: updatedPost.comments.length }]
              : p.comments,
          };
        }

        // If this post contains the updated post as its sharedPost (match by id)
        if (
          p.sharedPost &&
          String(p.sharedPost.id) === String(updatedPost.id)
        ) {
          return {
            ...p,
            sharedPost: {
              ...p.sharedPost,
              body: updatedPost.body ?? p.sharedPost.body,
              file: updatedPost.file ?? p.sharedPost.file,
              postLikes: updatedPost.postLikes !== undefined ? updatedPost.postLikes : p.sharedPost.postLikes,
              comments: updatedPost.comments
                ? [{ count: updatedPost.comments.length }]
                : p.sharedPost.comments,
            },
          };
        }

        // If this post references updated post by sharedPostId
        if (
          p.sharedPostId &&
          String(p.sharedPostId) === String(updatedPost.id)
        ) {
          return {
            ...p,
            sharedPost: {
              ...(p.sharedPost || {}),
              body: updatedPost.body ?? p.sharedPost?.body,
              file: updatedPost.file ?? p.sharedPost?.file,
              postLikes: updatedPost.postLikes !== undefined
                ? updatedPost.postLikes
                : (p.sharedPost?.postLikes || []),
              comments: updatedPost.comments
                ? [{ count: updatedPost.comments.length }]
                : p.sharedPost?.comments || [],
            },
          };
        }

        // otherwise keep the same reference
        return p;
      })
    );
  };

  useEffect(() => {
  if (!post) return;
  syncPostToContext(post);
}, [post]);

  const loadPost = useCallback(async () => {
    const res = await fetchPosDetails(postId);
    if (res.success) {
      setPost(res.data);
      // Sync với context
      // syncPostToContext(res.data);
    }
  }, [postId]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  const handleNewComment = useCallback(async (payload) => {
    console.log("[PostDetail] Comment event:", payload.eventType, payload.new?.id);
    if (payload.new) {
      let newComment = { ...payload.new };
      let res = await getUserData(newComment.userId);
      newComment.user = res.success ? res.data : {};
      setPost((prevPost) => {
        if (!prevPost) return prevPost;

        const merged = [newComment, ...(prevPost.comments || [])];
        const uniqueComments = merged.filter(
          (c, idx, arr) => idx === arr.findIndex((x) => x.id === c.id)
        );

        const updatedPost = {
          ...prevPost,
          comments: uniqueComments,
        };

        // syncPostToContext(updatedPost);
        return updatedPost;
      });
    }
  }, []);

  const handleCommentReply = useCallback(async () => {
    console.log("[PostDetail] Reply added, refreshing post");
    await loadPost();
  }, [loadPost]);

  useEffect(() => {
    if (!postId) return;

    console.log("[PostDetail] Setting up realtime channels for post:", postId);

    // 1. Setup postLikes channel - Realtime likes
    const handlePostLike = async () => {
      console.log("[PostDetail] Like event, refreshing post");
      await loadPost();
    };

    setupChannel({
      name: `postLikes_${postId}`,
      table: "postLikes",
      event: "*",
      filter: `postId=eq.${postId}`,
      onChange: handlePostLike,
      onInsert: handlePostLike,
      onDelete: handlePostLike,
    });

    // 1.1 commentLikes - Realtime likes cho COMMENT
    const handleCommentLikeRealtime = async (payload) => {
      console.log(
        "[PostDetail] commentLikes event:",
        payload.eventType,
        payload.new?.id || payload.old?.id
      );
      //reload lại post
      await loadPost();
      };
      setupChannel({
      name: `commentLikes_${postId}`,
      table: "commentLikes",
      event: "*",
      
      onChange: handleCommentLikeRealtime,
      onInsert: handleCommentLikeRealtime,
      onDelete: handleCommentLikeRealtime,
    });

    // 1.2 commentReplyLikes - Realtime likes cho REPLY
    const handleCommentReplyLikeRealtime = async (payload) => {
      console.log(
        "[PostDetail] commentReplyLikes event:",
        payload.eventType,
        payload.new?.id || payload.old?.id
      );
      await loadPost();
    };

    setupChannel({
      name: `commentReplyLikes_${postId}`,
      table: "commentReplyLikes",
      event: "*",
      onChange: handleCommentReplyLikeRealtime,
      onInsert: handleCommentReplyLikeRealtime,
      onDelete: handleCommentReplyLikeRealtime,
    });

    //  2. Setup comments channel - Realtime comments
    setupChannel({
      name: `comments_${postId}`,
      table: "comments",
      event: "*",
      filter: `postId=eq.${postId}`,
      onChange: handleNewComment,
      onInsert: handleNewComment,
      onDelete: async () => {
        console.log("[PostDetail] Comment deleted, refreshing");
        await loadPost();
      },
    });

    // 3. Setup commentReplies channel - Realtime replies
    setupChannel({
      name: `commentReplies_${postId}`,
      table: "commentReplies",
      event: "*",
      onChange: handleCommentReply,
      onInsert: handleCommentReply,
      onDelete: async () => {
        console.log("[PostDetail] Reply deleted, refreshing");
        await loadPost();
      },
    });

    getPostDetails();

    return () => {
      console.log("[PostDetail] Cleaning up realtime channels");
      cleanupChannel(`postLikes_${postId}`);
      cleanupChannel(`comments_${postId}`);
      cleanupChannel(`commentReplies_${postId}`);
      cleanupChannel(`commentLikes_${postId}`);
      cleanupChannel(`commentReplyLikes_${postId}`);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, setupChannel, cleanupChannel]);

  const getPostDetails = async () => {
    // fech post details here
    let res = await fetchPosDetails(postId);
    // console.log('got post details: ', res);
    if (res.success) {
      setPost(res.data);
    }
    setStartLoading(false);
  };

  const onSubmitComment = async () => {
    if (!commentText.trim()) return;

    const mentionsRes = await extractMentionedUserIds(commentText);
    const mentionedUserIds = mentionsRes.success ? mentionsRes.data : [];
    
    setLoading(true);

    // Check if replying or commenting
    if (replyingTo) {
      // REPLY MODE
      const res = await createCommentReply(
        replyingTo.parentCommentId,
        commentText,
        user.id,
        replyingTo.isReply ? replyingTo.id : null, // parentReplyId
        mentionedUserIds.length > 0 ? mentionedUserIds : null
      );

      if (res.success) {
        // Send mention notifications
        if (mentionedUserIds.length > 0) {
          await createMentionNotifications(
            user.id,
            mentionedUserIds,
            res.data.id,
            post.id
          );
        }

        //Reload post to get updated replies
        await loadPost();

        // clear input and reset mode
        setCommentText("");
        setReplyingTo(null);
      } else {
        Alert.alert("Lỗi", res.msg || "Không thể tạo reply");
      }  
    } else {
      // COMMENT MODE
      let data = {
        userId: user?.id,
        postId: post?.id,
        text: commentText,
        mentionedUserIds: mentionedUserIds.length > 0 ? mentionedUserIds : null,
      };

      const res = await createComment(data);

      if (res.success) {
        // Send mention notifications
        if (mentionedUserIds.length > 0) {
          await createMentionNotifications(
            user.id,
            mentionedUserIds,
            res.data.id,
            post.id
          );
        }
        
        // Send comment notification to post owner (if not self)
        if (user.id != post.userId) {
          let notify = {
            senderId: user.id,
            receiverId: post.userId,
            title: "commented on your post",
            data: JSON.stringify({ postId: post.id, commentId: res?.data?.id }),
          };
          createNotification(notify);
        }

        setCommentText("");

        // Update LOCAL state
        const newComment = {
          ...res.data,
          user: user,
          likes: [],
          replies: [],
        };

        setPost((prevPost) => ({
          ...prevPost,
          comments: [newComment, ...(prevPost.comments || [])],
        }));

        // Update context to sync with Home
        setPosts((prevPosts) => {
          return prevPosts.map((p) => {
            if (p.id === post.id) {
              const currentCount = p.comments?.[0]?.count || 0;
              return {
                ...p,
                comments: [{ count: currentCount + 1 }],
              };
            }
            if (p.sharedPostId === post.id && p.sharedPost) {
              const currentCount = p.sharedPost.comments?.[0]?.count || 0;
              return {
                ...p,
                sharedPost: {
                  ...p.sharedPost,
                  comments: [{ count: currentCount + 1 }],
                },
              };
            }
            return p;
          });
        });
      } else {
        Alert.alert("Comment", res.msg);
      }
    }
    setLoading(false);
  };

   // Handle reply button press from CommentItem
   const handleReplyPress = (comment, isReply = false) => {
    setReplyingTo({
      id: comment.id,
      username: comment.user.name,
      parentCommentId: isReply ? comment.parentCommentId : comment.id,
      isReply: isReply,
    });
    
    // Auto-tag username
    setCommentText(`@${comment.user.name}${ZWSP} `);
    
    // Focus input (optional, keyboard will show)
    // inputRef.current?.focus();
  };

  // Cancel reply mode
  const handleCancelReply = () => {
    setReplyingTo(null);
    setCommentText("");
  };

  const onDeleteComment = async (comment) => {
    console.log("deleting comment: ", comment);
    let res = await removeComment(comment?.id);
    if (res.success) {
      setPost((prevPost) => {
        let updatePost = { ...prevPost };
        updatePost.comments = updatePost.comments.filter(
          (c) => c.id != comment.id
        );
        // syncPostToContext(updatePost);
        return updatePost;
      });
    } else {
      Alert.alert("Comment: ", res.msg);
    }
  };

  const onDeletePost = async () => {
    // close menu first
    setShowMenu(false);

    Alert.alert("Xác nhận", "Bạn có chắc muốn xóa bài viết này?", [
      { text: "Hủy", style: "cancel" },
      {
        text: "Xóa",
        style: "destructive",
        onPress: async () => {
          const postIdToDelete = post.id;
          
          // Mark as deleted in context (for cross-screen sync)
          if (markPostAsDeleted) {
            markPostAsDeleted(postIdToDelete);
          } else {
            // Fallback: just update local posts array
            setPosts((prevPosts) => prevPosts.filter((p) => p.id !== postIdToDelete));
          }
          
          // Navigate back
          router.back();

          // Delete from server
          let res = await removePost(postIdToDelete);
          if (!res.success) {
            Alert.alert("Post", res.msg);
          }
        },
      },
    ]);
  };

  const onEditPost = async () => {
    // close menu first
    setShowMenu(false);

    router.back();
    const params = { ...post };
    // Stringify sharedPost if it exists so it can be passed through router params
    if (params.sharedPost) {
      params.sharedPost = JSON.stringify(params.sharedPost);
    }
    router.push({ pathname: "newPost", params });
  };

  const onLike = async () => {
    if (!post || !user) return;

    const liked = post.postLikes?.some((like) => like.userId === user.id);

    console.log(`[PostDetail] onLike called for post ${post.id}, currently liked: ${liked}`);

    // Save original state for rollback
    const originalPost = { ...post, postLikes: [...(post.postLikes || [])] };

    // Calculate new postLikes
    let newPostLikes;
    if (liked) {
      newPostLikes = post.postLikes.filter((like) => like.userId !== user.id);
    } else {
      newPostLikes = [
        ...(post.postLikes || []),
        { userId: user.id, postId: post.id },
      ];
    }

    console.log(`[PostDetail] Optimistic update: ${post.postLikes?.length || 0} -> ${newPostLikes.length}`);

    // Optimistic update - update local state
    const optimisticPost = {
      ...post,
      postLikes: newPostLikes,
    };
    setPost(optimisticPost);

    // Sync với context SAU KHI update local state
    // syncPostToContext(optimisticPost);

    // API call
    let res;
    if (liked) {
      res = await removePostLike(post.id, user.id);
    } else {
      res = await createPostLike({ postId: post.id, userId: user.id });
    }

    if (!res.success) {
      // Rollback nếu lỗi - restore original state
      console.log(`[PostDetail] Like failed, rolling back`);
      setPost(originalPost);
      // syncPostToContext(originalPost);
      Alert.alert("Like", res.msg);
    } else {
      console.log(`[PostDetail] Like successful`);
    }
  };

  const renderHeader = () => {
    if (!post) return null;

    const createdAt = frommatTime(post?.created_at);

    const isMyPost = post.userId === user?.id;

    return (
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Icon
              name="arrowLeft"
              size={hp(4)}
              strokeWidth={2.5}
              color={theme.colors.textDark}
            />
          </TouchableOpacity>

          {/* Avatar */}
          <TouchableOpacity
            onPress={() => {
              if (post.userId === user?.id) {
                router.push("/profile");
              } else {
                router.push(`/userProfile?userId=${post.userId}`);
              }
            }}
          >
            <Avatar
              uri={post?.user?.image}
              size={hp(4.2)}
              rounded={theme.radius.sm}
            />
          </TouchableOpacity>

          {/* Name + time */}
          <View style={styles.headerInfo}>
            <TouchableOpacity
              onPress={() => {
                if (post.userId === post?.id) {
                  router.push("/profile");
                } else {
                  router.push(`/userProfile?userId=${post.userId}`);
                }
              }}
            >
              <Text style={styles.headerName}>{post?.user?.name}</Text>
            </TouchableOpacity>
            <View style={styles.headerMetaRow}>
              <Text style={styles.headerTime}>{createdAt}</Text>
              <Icon 
                name={post?.visibility === 'friends' ? 'users' : post?.visibility === 'private' ? 'lock' : 'globe'} 
                size={12} 
                color={theme.colors.textLight}
                strokeWidth={2}
              />
            </View>
          </View>
        </View>

        <View>
          <TouchableOpacity
            onPress={() => setShowMenu(!showMenu)}
            style={styles.menuButton}
          >
            <Icon
              name="threeDotsHorizontal"
              size={hp(2.5)}
              strokeWidth={3}
              color={theme.colors.text}
            />
          </TouchableOpacity>

          {showMenu && (
            <View style={styles.menuDropdown}>
              {isMyPost ? (
                <>
                  <TouchableOpacity style={styles.menuItem} onPress={onEditPost}>
                    <Icon name="edit" size={hp(2.2)} color={theme.colors.text} />
                    <Text style={styles.menuText}>Chỉnh sửa</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.menuItem, styles.menuItemDelete]}
                    onPress={onDeletePost}
                  >
                    <Icon
                      name="delete"
                      size={hp(2.2)}
                      color={theme.colors.rose}
                    />
                    <Text style={[styles.menuText, styles.menuTextDelete]}>
                      Xóa
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleReportPost}
                >
                  <Icon name="flag" size={hp(2.2)} color={theme.colors.text} />
                  <Text style={styles.menuText}>Báo cáo bài viết</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </View>
    );
  };

  if (startLoading) {
    return (
      <View style={styles.center}>
        <Loading />
      </View>
    );
  }

  if (!post) {
    return (
      <View
        style={[
          styles.center,
          { justifyContent: "flex-start", marginTop: 100 },
        ]}
      >
        <Text style={styles.notFound}>No post found</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Custom Header */}
      {renderHeader()}

      {/* KeyboardAvoidingView wrapper */}
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
        >
      {/* Close menu when tap outside */}
      <Pressable
        style={styles.content}
        onPress={() => showMenu && setShowMenu(false)}
      >
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        >
          <PostCard
            item={{ ...post, comments: [{ count: post?.comments?.length }] }}
            currentUser={user}
            router={router}
            hasShadow={false}
            showMoreIcon={false}
            showDelete={false}
            onLikeProp={onLike}
            currentScreen="postDetails"
            minimal={true}
            videoNode={mainVideoUri ? (
              <View style={styles.videoWrapper}>
                <VideoView
                  style={styles.videoPlayer}
                  player={mainVideoPlayer}
                  useNativeControls
                  resizeMode="contain"
                />
              </View>
            ) : null}
            sharedVideoNode={sharedVideoUri ? (
              <View style={styles.videoWrapper}>
                <VideoView
                  style={styles.videoPlayer}
                  player={sharedVideoPlayer}
                  useNativeControls
                  resizeMode="contain"
                />
              </View>
            ) : null}
          />

          {/* comments list */}
          <View style={{ marginVertical: 15, gap: 17 }}>
            {post?.comments?.map((comment) => (
              <CommentItem
                key={comment?.id?.toString()}
                item={comment}
                currentUser={user}
                router={router}
                onDelete={onDeleteComment}
                onReplyPress={handleReplyPress}
                canDelete={user.id == comment.userId || user.id == post.userId}
              />
            ))}

            {post?.comments?.length === 0 && (
              <Text style={{ color: theme.colors.text, marginLeft: 5 }}>
                Be first to comment
              </Text>
            )}
          </View>
        </ScrollView>
      </Pressable>

      {/* Reply Banner - Show when replying */}
      {replyingTo && (
          <View style={styles.replyBanner}>
            <Text style={styles.replyBannerText}>
              Đang trả lời <Text style={styles.replyUsername}>@{replyingTo.username}</Text>
            </Text>
            <TouchableOpacity onPress={handleCancelReply} style={styles.cancelButton}>
              <Icon name="close" size={20} color={theme.colors.textLight} />
            </TouchableOpacity>
          </View>
        )}

        {/* Fixed Input at Bottom */}
        <View style={styles.inputContainer}>
          <MentionInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder={replyingTo ? "Viết phản hồi..." : "Viết bình luận..."}
            userId={user?.id}
            style={{
              flex: 1,
            }}
            inputStyle={{
              height: hp(6.2),
              borderRadius: theme.radius.xl,
            }}
            initialMention={replyingTo ? `@${replyingTo.username}${ZWSP} ` : ""}
          />
          {loading ? (
            <View style={styles.loadingComment}>
              <Loading size="small" />
            </View>
          ) : (
            <TouchableOpacity style={styles.sendIcon} onPress={onSubmitComment}>
              <Icon name="send" color={theme.colors.primaryDark} />
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

export default PostDetails;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "white",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderBottomWidth: 0.5,
    borderBottomColor: theme.colors.gray,
    backgroundColor: "white",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  backButton: {
    padding: 3,
  },
  headerInfo: {
    gap: 2,
  },
  headerName: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  headerTime: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },
  headerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  menuButton: {
    padding: 5,
  },
  videoWrapper: {
    marginTop: 12,
    borderRadius: theme.radius.xl,
    overflow: "hidden",
    backgroundColor: "#0f172a",
  },
  videoPlayer: {
    width: "100%",
    height: hp(32),
  },
  menuDropdown: {
    position: "absolute",
    top: hp(4),
    right: 0,
    backgroundColor: "white",
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    minWidth: wp(35),
    zIndex: 1000,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
  },
  menuItemDelete: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
  },
  menuText: {
    fontSize: hp(1.7),
    color: theme.colors.textDark,
    fontWeight: theme.fonts.medium,
  },
  menuTextDelete: {
    color: theme.colors.rose,
  },
  content: {
    flex: 1,
  },
  list: {
    paddingHorizontal: wp(4),
    paddingTop: hp(2),
    paddingBottom: hp(2),
  },
  replyBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1),
    backgroundColor: theme.colors.gray + "40",
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
  },
  replyBannerText: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
  },
  replyUsername: {
    fontWeight: "600",
    color: theme.colors.primary,
  },
  cancelButton: {
    padding: 4,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: wp(4),
    paddingVertical: hp(3.5),
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
  },
  sendIcon: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 0.8,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    borderCurve: "continuous",
    height: hp(5.8),
    width: hp(5.8),
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  notFound: {
    fontSize: hp(2.5),
    color: theme.colors.text,
    fontWeight: theme.fonts.medium,
  },
  loadingComment: {
    height: hp(5.8),
    width: hp(5.8),
    justifyContent: "center",
    alignItems: "center",
    transform: [{ scale: 1.3 }],
  },
});