import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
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

// Visibility options
const VISIBILITY_OPTIONS = [
  { 
    key: 'public', 
    label: 'Công khai', 
    description: 'Bất kỳ ai cũng có thể xem',
    icon: 'globe' 
  },
  { 
    key: 'friends', 
    label: 'Bạn bè', 
    description: 'Chỉ bạn bè mới có thể xem',
    icon: 'users' 
  },
  { 
    key: 'private', 
    label: 'Chỉ mình tôi', 
    description: 'Chỉ bạn mới có thể xem',
    icon: 'lock' 
  },
];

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
  
  // Visibility state
  const [visibility, setVisibility] = useState('public');
  const [showVisibilityModal, setShowVisibilityModal] = useState(false);

  useEffect(() => {
    if (post && post.id && !initDoneRef.current) {
      const html = post.body || "";
      bodyRef.current = html;
      setBody(stripHtml(html)); // neu dung SimpleTextEditor controlled, pass plain text
      
      // Load visibility from post if editing
      if (post.visibility) {
        setVisibility(post.visibility);
      }
      
      // Load sharedPost data if this post is a shared post
      if (post.sharedPostId && post.sharedPost) {
        try {
          const sharedPostData = typeof post.sharedPost === 'string' 
            ? JSON.parse(post.sharedPost) 
            : post.sharedPost;
          setSharedPost(sharedPostData);
          // Shared posts don't have their own file, only the caption
          setFile(null);
        } catch (_error) {
          // Error loading shared post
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
      visibility: visibility, // Them visibility
    };

    if(post && post.id) data.id = post.id;

    // Nếu đang share post
    if (sharedPost) {
      data.sharedPostId = sharedPost.id;
      data.isSharedPost = true;
      console.log("Sharing post with ID:", sharedPost.id);
    }


    // OPTIMISTIC UPDATE - Update UI ngay lập tức (chỉ khi edit)
    if (post && post.id) {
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

    // GỬI REQUEST LÊN SERVER
    setLoading(true);
    let res = await createOrUpdatePost(data);
    setLoading(false);

    console.log("Create/Update post response:", res);

    if (res.success) {
      // CHI KHI EDIT: Fetch lại post để update context
      // Khi CREATE: Realtime sẽ tự động thêm post mới vào context (nhanh hơn)
      if (post && post.id) {
        const postId = post.id;
        const { data: fetchedPost, error } = await supabase
          .from("posts")
          .select(
            `
            *,
            user: users(id,name,image),
            postLikes(*),
            comments (count)
          `
          )
          .eq("id", postId)
          .single();

        if (fetchedPost && !error) {
          // Load sharedPost nếu có
          if (fetchedPost.sharedPostId) {
            const { data: sharedPostData } = await supabase
              .from("posts")
              .select(`*, user: users(id,name,image)`)
              .eq("id", fetchedPost.sharedPostId)
              .single();

            if (sharedPostData?.sharedPostId) {
              const { data: originalPostData } = await supabase
                .from("posts")
                .select(`*, user: users(id,name,image)`)
                .eq("id", sharedPostData.sharedPostId)
                .single();
              fetchedPost.sharedPost = originalPostData || sharedPostData;
            } else {
              fetchedPost.sharedPost = sharedPostData || null;
            }
          }

          // UPDATE existing post in context
          setPosts((prevPosts) => {
            return prevPosts.map((p) =>
              p.id === fetchedPost.id ? fetchedPost : p
            );
          });
        }
      }
      // Khi CREATE: Không cần fetch - realtime INSERT event sẽ tự động thêm post

      // Clear form
      setFile(null);
      bodyRef.current = "";
      setBody("");
      setHasContent(false);

      router.back();
    } else {
      // ROLLBACK optimistic update nếu lỗi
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

  // Get current visibility option
  const currentVisibility = VISIBILITY_OPTIONS.find(v => v.key === visibility) || VISIBILITY_OPTIONS[0];

  // console.log('file url: ', getFileUri(file));
  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header title={sharedPost ? "Chia sẻ bài viết" : "Tạo bài viết"} />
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
                  user && user.name // viet user && user.name de tranh loi khi user la null
                }
              </Text>
              {/* Visibility Selector */}
              <TouchableOpacity 
                style={styles.visibilitySelector}
                onPress={() => setShowVisibilityModal(true)}
              >
                <Icon 
                  name={currentVisibility.icon} 
                  size={14} 
                  color={theme.colors.textDark}
                  strokeWidth={2}
                />
                <Text style={styles.visibilityText}>{currentVisibility.label}</Text>
                <Icon 
                  name="arrowDown" 
                  size={14} 
                  color={theme.colors.textDark}
                  strokeWidth={2}
                />
              </TouchableOpacity>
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
                {getFileType(file) === "video" ? (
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
            <Text style={styles.addImageText}>Thêm ảnh/video</Text>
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
          title={post && post.id? "Cập nhật" : "Đăng"}
          loading={loading}
          hasShadow={false}
          onPress={onSubmit}
          disabled={isPostDisabled}
        />
      </View>

      {/* Visibility Modal */}
      <Modal
        visible={showVisibilityModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowVisibilityModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback onPress={() => setShowVisibilityModal(false)}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Ai có thể xem bài viết này?</Text>
            <Text style={styles.modalSubtitle}>
             Bài viết của bạn sẽ hiển thị với những người được chọn
            </Text>
            
            {VISIBILITY_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.visibilityOption,
                  visibility === option.key && styles.visibilityOptionActive
                ]}
                onPress={() => {
                  setVisibility(option.key);
                  setShowVisibilityModal(false);
                }}
              >
                <View style={[
                  styles.visibilityIconContainer,
                  visibility === option.key && styles.visibilityIconContainerActive
                ]}>
                  <Icon 
                    name={option.icon} 
                    size={24} 
                    color={visibility === option.key ? 'white' : theme.colors.textDark}
                    strokeWidth={2}
                  />
                </View>
                <View style={styles.visibilityOptionText}>
                  <Text style={[
                    styles.visibilityOptionLabel,
                    visibility === option.key && styles.visibilityOptionLabelActive
                  ]}>
                    {option.label}
                  </Text>
                  <Text style={styles.visibilityOptionDesc}>{option.description}</Text>
                </View>
                {visibility === option.key && (
                  <Icon 
                    name="checkSingle" 
                    size={24} 
                    color={theme.colors.primary}
                    strokeWidth={2.5}
                  />
                )}
              </TouchableOpacity>
            ))}
            
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowVisibilityModal(false)}
            >
              <Text style={styles.modalCloseText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  // Visibility Selector Styles
  visibilitySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.gray,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.md,
  },
  visibilityText: {
    fontSize: hp(1.5),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(5),
  },
  modalContent: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    padding: wp(5),
  },
  modalTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    textAlign: 'center',
    marginBottom: hp(0.5),
  },
  modalSubtitle: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    textAlign: 'center',
    marginBottom: hp(2),
  },
  visibilityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: hp(1.5),
    borderRadius: theme.radius.lg,
    marginBottom: hp(1),
    borderWidth: 1,
    borderColor: theme.colors.gray,
  },
  visibilityOptionActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primaryLight || '#E8F5E9',
  },
  visibilityIconContainer: {
    width: hp(5),
    height: hp(5),
    borderRadius: hp(2.5),
    backgroundColor: theme.colors.gray,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: hp(1.5),
  },
  visibilityIconContainerActive: {
    backgroundColor: theme.colors.primary,
  },
  visibilityOptionText: {
    flex: 1,
  },
  visibilityOptionLabel: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  visibilityOptionLabelActive: {
    color: theme.colors.primary,
  },
  visibilityOptionDesc: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginTop: 2,
  },
  modalCloseButton: {
    marginTop: hp(1),
    paddingVertical: hp(1.5),
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  // Original styles continue below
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
