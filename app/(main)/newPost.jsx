import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Icon from "../../assets/icons";
import Avatar from "../../components/Avatar";
import Button from "../../components/Button";
import Header from "../../components/Header";
import ScreenWrapper from "../../components/ScreenWrapper";
import SimpleTextEditor from "../../components/SimpleTextEditor";
import { theme } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { usePosts } from "../../contexts/PostsContext";
import { hp, wp } from "../../helpers/common";
import { supabase } from "../../lib/supabase";
import { getSupabaseFileUrl } from "../../services/imageService";
import { createOrUpdatePost } from "../../services/postService";

const NewPost = () => {
  const post = useLocalSearchParams();
  // console.log("post: ", post);
  const { setPosts } = usePosts();

  const { user } = useAuth();
  const bodyRef = useRef("");
   const editorRef = useRef(null);
   const initDoneRef = useRef(false);
  const router = useRouter();
  const params = useLocalSearchParams();
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState(null);
  const [sharedPost, setSharedPost] = useState(null);
  const [body, setBody] = useState("");
  // const isPostDisabled = !body.trim() && !file;
  const [hasContent, setHasContent] = useState(false);
  const isPostDisabled = !hasContent && !file;

  useEffect(() => {
    if (post && post.id && !initDoneRef.current) {
      console.log("📝 Loading post for edit:", {
        id: post.id,
        hasSharedPostId: !!post.sharedPostId,
        sharedPostType: typeof post.sharedPost,
        sharedPostPreview: post.sharedPost ? String(post.sharedPost).substring(0, 50) : 'none'
      });
      
      const html = post.body || "";
      bodyRef.current = html;
      setBody(stripHtml(html)); // nếu dùng SimpleTextEditor controlled, pass plain text
      
      // Load sharedPost data if this post is a shared post
      if (post.sharedPostId && post.sharedPost) {
        try {
          const sharedPostData = typeof post.sharedPost === 'string' 
            ? JSON.parse(post.sharedPost) 
            : post.sharedPost;
          console.log("✅ Loaded sharedPost:", sharedPostData?.id, sharedPostData?.user?.name);
          setSharedPost(sharedPostData);
          // Shared posts don't have their own file, only the caption
          setFile(null);
        } catch (error) {
          console.log("❌ Error loading shared post:", error);
        }
      } else {
        // Only load file if it's not a shared post
        setFile(post.file || null);
      }
      
      initDoneRef.current = true;
    }
  }, [post]);

  useEffect(() => {
    if (params?.sharedPost && !sharedPost) {
      // lấy param sharedPost từ router và check !sharedPost để tránh parse lại
      try {
        const post = JSON.parse(params.sharedPost); // converts json string về object

        // nếu bài post đc share là bài gốc, lấy bài gốc
        if (post?.sharedPost?.sharedPost) {
          post = post.sharedPost.sharedPost;
        } else if (post?.sharedPost) {
          post = post.sharedPost;
        }

        setSharedPost(post);
      } catch (error) {
        console.log("Error parsing shared post:", error);
      }
    }
  }, [params?.sharedPost]);

  const onPick = async (isImage) => {
    let mediaConfig = {
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    };
    if (!isImage) {
      mediaConfig = {
        mediaTypes: ["videos"],
        allowsEditing: true,
      };
    }
    let result = await ImagePicker.launchImageLibraryAsync(mediaConfig);

    // console.log('file: ', result.assets[0]);
    if (!result.canceled) {
      setFile(result.assets[0]);
    }
  };

  const isLocalFile = (file) => {
    if (!file) return null;
    if (typeof file == "object") return true;

    return false;
  };

  const getFileType = (file) => {
    if (!file) return null;
    if (isLocalFile(file)) {
      return file.type;
    }

    //check image or video for remote file
    if (file.includes("postImage")) {
      return "image";
    }
    return "video";
  };

  const getFileUri = (file) => {
    if (!file) return null;
    if (isLocalFile(file)) {
      return file.uri;
    }
    return getSupabaseFileUrl(file)?.uri;
  };

  // video
  const uri = file ? getFileUri(file) : null;
  const player = useVideoPlayer(uri, (player) => {
    if (player) {
      player.loop = true;
      // player.play();
    }
  });
  // video shared
  const sharedPostVideoPlayer = useVideoPlayer(
    sharedPost?.file ? getSupabaseFileUrl(sharedPost?.file) : null,
    (player) => {
      if (player) {
        player.loop = true;
      }
    }
  );

  const onSubmit = async () => {
    // console.log('body: ', bodyRef.current);
    // console.log('file: ', file);

    let data = {
      file,
      body: bodyRef.current || "<div></div>",
      userId: user?.id,
    };

    if(post && post.id) data.id = post.id;

    // Nếu đang share post
    if (sharedPost) {
      data.sharedPostId = sharedPost.id;
      data.isSharedPost = true;
      console.log("Sharing post with ID:", sharedPost.id);
    }


    // ✅ 1. OPTIMISTIC UPDATE - Update UI ngay lập tức (chỉ khi edit)
    if (post && post.id) {
      console.log("🚀 Optimistic update for post:", post.id);
      setPosts((prevPosts) => {
        return prevPosts.map((p) =>
          p.id === post.id
            ? {
                ...p,
                body: bodyRef.current,
                file: file ? (isLocalFile(file) ? file.uri : file) : p.file,
              }
            : p
        );
      });
    }

    // ✅ 2. GỬI REQUEST LÊN SERVER
    setLoading(true);
    let res = await createOrUpdatePost(data);
    setLoading(false);

    console.log("Create/Update post response:", res);

    if (res.success) {
      // ✅ 3. FETCH LẠI CHỈ POST ĐÓ để có data chính xác (chỉ khi edit)
      if (post && post.id) {
        console.log("📥 Fetching updated post from server:", post.id);
        
        const { data: updatedPost, error } = await supabase
          .from("posts")
          .select(
            `
            *,
            user: users(id,name,image),
            postLikes(*),
            comments (count)
          `
          )
          .eq("id", post.id)
          .single();

        if (updatedPost && !error) {
          // Load sharedPost nếu có
          if (updatedPost.sharedPostId) {
            const { data: sharedPostData } = await supabase
              .from("posts")
              .select(`*, user: users(id,name,image)`)
              .eq("id", updatedPost.sharedPostId)
              .single();

            if (sharedPostData?.sharedPostId) {
              const { data: originalPostData } = await supabase
                .from("posts")
                .select(`*, user: users(id,name,image)`)
                .eq("id", sharedPostData.sharedPostId)
                .single();
              updatedPost.sharedPost = originalPostData || sharedPostData;
            } else {
              updatedPost.sharedPost = sharedPostData || null;
            }
          }

          // ✅ 4. UPDATE STATE với data chính xác từ server
          console.log("✅ Updating with server data");
          setPosts((prevPosts) => {
            return prevPosts.map((p) =>
              p.id === updatedPost.id ? updatedPost : p
            );
          });
        } else {
          console.error("❌ Error fetching updated post:", error);
        }
      }

      // Clear form
      setFile(null);
      bodyRef.current = "";
      setBody("");
      setHasContent(false);

      console.log("✅ Post submitted successfully");
      router.back();
    } else {
      // ❌ ROLLBACK optimistic update nếu lỗi
      console.error("❌ Failed to submit post, need rollback");
      Alert.alert("Post", res.msg);
      
      // Fetch lại post để revert về state cũ
      if (post && post.id) {
        const { data: originalPost } = await supabase
          .from("posts")
          .select(
            `
            *,
            user: users(id,name,image),
            postLikes(*),
            comments (count)
          `
          )
          .eq("id", post.id)
          .single();

        if (originalPost) {
          setPosts((prevPosts) => {
            return prevPosts.map((p) =>
              p.id === originalPost.id ? originalPost : p
            );
          });
        }
      }
    }
  };

  // console.log('file url: ', getFileUri(file));
  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header title={sharedPost ? "Share Post" : "Create Post"} />
        <ScrollView contentContainerStyle={{ gap: 20 }}>
          {/* avatar */}
          <View style={styles.header}>
            <Avatar
              uri={user?.image}
              size={hp(6.5)}
              rounded={theme.radius.xl}
            />
            <View style={{ gap: 2 }}>
              <Text style={styles.username}>
                {
                  user && user.name // viết user && user.name để tránh lỗi khi user là null
                }
              </Text>
              <Text style={styles.publicText}>Pulbic</Text>
            </View>
          </View>

          <View style={styles.textEditor}>
            <SimpleTextEditor
              ref={editorRef}
              // value={body} 
              initialContent={body}
              onChange={(text) => {
                bodyRef.current = text;
                // setBody(stripHtml(text));
                const plain = String(text).replace(/<\/?[^>]+(>|$)/g, '').trim();
                setHasContent(plain.length > 0);
              }}
            />
          </View>

          {
            // {} dùng để nhúng js vào trong giao diện. Nếu "file" có giá trị sẽ reder <View></View> ra
            file && (
              <View style={styles.file}>
                {getFileType(file) == "video" ? (
                  <VideoView
                    style={{ flex: 1 }}
                    player={player}
                    useNativeControls
                    resizeMode="cover"
                  />
                ) : (
                  <Image
                    source={{ uri: getFileUri(file) }}
                    resizeMode="cover"
                    style={{ flex: 1 }}
                  />
                )}
                <Pressable
                  style={styles.closeIcon}
                  onPress={() => setFile(null)}
                >
                  <Icon name="delete" size={20} color="white" />
                </Pressable>
              </View>
            )
          }

          {/* Shared Post Preview */}
          {sharedPost && (
            <View style={styles.sharedPostContainer}>
              <View style={styles.sharedPostHeader}>
                <Avatar
                  uri={sharedPost.user?.image}
                  size={hp(4)}
                  rounded={theme.radius.sm}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.sharedUsername}>
                    {sharedPost.user?.name}
                  </Text>
                </View>
                {/* Only allow removing shared post when creating new, not when editing */}
                {!post?.id && (
                  <Pressable
                    style={styles.closeIcon}
                    onPress={() => setSharedPost(null)}
                  >
                    <Icon name="delete" size={20} color="white" />
                  </Pressable>
                )}
              </View>
              <Text style={styles.sharedBody} numberOfLines={3}>
                {sharedPost.body?.replace(/<[^>]*>/g, "")}
              </Text>
              {sharedPost.file && (
                <>
                  {sharedPost?.file?.includes("postImages") && (
                    <Image
                      source={getSupabaseFileUrl(sharedPost?.file)}
                      transition={100}
                      style={styles.sharedMedia}
                      contentFit="cover"
                    />
                  )}
                  {sharedPost?.file?.includes("postVideos") && (
                    <VideoView
                      style={[styles.sharedMedia, { height: hp(40) }]}
                      player={sharedPostVideoPlayer}
                      useNativeControls
                      resizeMode="cover"
                    />
                  )}
                </>
              )}
            </View>
          )}

          <View style={styles.media}>
            <Text style={styles.addImageText}>Add to your post</Text>
            <View style={styles.mediaIcons}>
              <TouchableOpacity
                onPress={() => !sharedPost && onPick(true)}
                disabled={!!sharedPost}
              >
                <Icon
                  name="image"
                  size={30}
                  color={sharedPost ? theme.colors.gray : theme.colors.dark}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => !sharedPost && onPick(false)}
                disabled={!!sharedPost}
              >
                <Icon
                  name="video"
                  size={33}
                  color={sharedPost ? theme.colors.gray : theme.colors.dark}
                />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
        <Button
          buttonStyle={{ height: hp(6.2) }}
          title={post && post.id? "Update": "Post"}
          loading={loading}
          hasShadow={false}
          onPress={onSubmit}
          disabled={isPostDisabled}
        />
      </View>
    </ScreenWrapper>
  );
};
function stripHtml(html) {
  if (!html) return '';
  return String(html).replace(/<\/?[^>]+(>|$)/g, '');
}
export default NewPost;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // backgroundColor: 'red',
    marginBottom: 30,
    paddingHorizontal: wp(4),
    gap: 15,
  },
  title: {
    // marginBottom: 10,
    fontSize: hp(2.5),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
    textAlign: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  username: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
  },
  avatar: {
    height: hp(6.5),
    width: hp(6.5),
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
  },
  publicText: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textLight,
  },
  textEditor: {
    //marginTop: 10,
  },
  media: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1.5,
    padding: 12,
    paddingHorizontal: 18,
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
    borderColor: theme.colors.gray,
  },
  mediaIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  addImageText: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
  },
  imageIcon: {
    // backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.md,
    // padding: 6
  },
  file: {
    height: hp(30),
    width: "100%",
    borderRadius: theme.radius.xl,
    overflow: "hidden",
    borderCurve: "continuous",
  },
  closeIcon: {
    position: "absolute",
    top: 10,
    right: 10,
    padding: 7,
    borderRadius: 50,
    backgroundColor: "rgba(255,0,0,0.6)",
  },
  sharedPostContainer: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
    padding: 12,
    backgroundColor: "#f8f9fa",
  },
  sharedPostHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  sharedUsername: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  sharedBody: {
    fontSize: hp(1.7),
    color: theme.colors.text,
    marginBottom: 8,
  },
  sharedMedia: {
    height: hp(40),
    width: "100%",
    borderRadius: theme.radius.xl,
    borderCurve: "continuous",
  },
});
