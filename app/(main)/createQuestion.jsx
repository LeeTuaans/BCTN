import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import {
    Alert,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { actions, RichEditor, RichToolbar } from 'react-native-pell-rich-editor';
import Icon from '../../assets/icons';
import Button from '../../components/Button';
import Header from '../../components/Header';
import ImageViewer from '../../components/ImageViewer';
import ScreenWrapper from '../../components/ScreenWrapper';
import TagSelector from '../../components/TagSelector';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { hp, wp } from '../../helpers/common';
import {
    createQuestionWithTags,
    getCategories,
    getFaculties,
} from '../../services/forumService';
import { getSupabaseFileUrl } from '../../services/imageService';

const CreateQuestion = () => {
  const { user } = useAuth();
  const router = useRouter();
  const editorRef = useRef(null);
  const titleRef = useRef(null);

  // Form state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [selectedTags, setSelectedTags] = useState([]); 
  const [file, setFile] = useState(null); // Image or video file

  // Dropdowns
  const [faculties, setFaculties] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedFaculty, setSelectedFaculty] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [showFacultyDropdown, setShowFacultyDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  // Loading
  const [loading, setLoading] = useState(false);

  // Image Viewer
  const [imageViewerVisible, setImageViewerVisible] = useState(false);

  // ============================================================================
  // LOAD DATA
  // ============================================================================
  useEffect(() => {
    loadFaculties();
  }, []);

  const loadFaculties = async () => {
    const res = await getFaculties();
    if (res.success) {
      setFaculties(res.data);
    }
  };

  const loadCategories = async (facultyId) => {
    const res = await getCategories(facultyId);
    if (res.success) {
      setCategories(res.data);
      // Auto-select first category if available
      if (res.data.length > 0) {
        setSelectedCategory(res.data[0]);
      }
    }
  };

  // When faculty changes, reload categories
  useEffect(() => {
    if (selectedFaculty) {
      setSelectedCategory(null);
      loadCategories(selectedFaculty.id);
    } else {
      setCategories([]);
      setSelectedCategory(null);
    }
  }, [selectedFaculty]);

  // ============================================================================
  // HANDLERS
  // ============================================================================

  const handleFacultySelect = (faculty) => {
    setSelectedFaculty(faculty);
    setShowFacultyDropdown(false);
  };

  const handleCategorySelect = (category) => {
    setSelectedCategory(category);
    setShowCategoryDropdown(false);
  };

  // File picker (image or video)
  const onPickFile = async (isImage) => {
    let mediaConfig = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.7,
    };

    if (!isImage) {
      mediaConfig = {
        mediaTypes: ['videos'],
        allowsEditing: true,
      };
    }

    let result = await ImagePicker.launchImageLibraryAsync(mediaConfig);

    if (!result.canceled) {
      setFile(result.assets[0]);
    }
  };

  // Helper functions
  const isLocalFile = (file) => {
    if (!file) return false;
    return typeof file === 'object';
  };

  const getFileType = (file) => {
    if (!file) return null;
    if (isLocalFile(file)) {
      return file.type;
    }
    // Remote file from server
    if (file.includes('questionImages')) return 'image';
    return 'video';
  };

  const getFileUri = (file) => {
    if (!file) return null;
    if (isLocalFile(file)) {
      return file.uri;
    }
    return getSupabaseFileUrl(file)?.uri;
  };

  // Video player for preview
  const videoUri = file && getFileType(file) === 'video' ? getFileUri(file) : null;
  const videoPlayer = useVideoPlayer(videoUri, (player) => {
    if (player) {
      player.loop = true;
    }
  });

  const handleSubmit = async () => {
    // Dismiss keyboard
    Keyboard.dismiss();

    // Validation
    if (!selectedFaculty) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn lĩnh vực');
      return;
    }

    if (!selectedCategory) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn chủ đề');
      return;
    }

    if (!title.trim() || title.trim().length < 10) {
      Alert.alert('Tiêu đề quá ngắn', 'Tiêu đề phải có ít nhất 10 ký tự');
      titleRef.current?.focus();
      return;
    }

    if (!body.trim() || body.trim().length < 20) {
      Alert.alert('Nội dung quá ngắn', 'Nội dung phải có ít nhất 20 ký tự');
      editorRef.current?.focusContentEditor();
      return;
    }

    setLoading(true);

    try {
      //  Extract tag IDs from selected tags
      const tagIds = selectedTags.map(tag => tag.id);

      // Create question data
      const questionData = {
        user_id: user.id,
        category_id: selectedCategory.id,
        title: title.trim(),
        body: body.trim(),
        file, // Include file (will be uploaded in service)
      };

     
      const res = await createQuestionWithTags(questionData, tagIds);

      if (res && res.success) {
        // NOTE: Embedding sẽ được tạo khi admin approve câu hỏi
        // Không tạo embedding ở đây để tránh lãng phí nếu câu hỏi bị reject

        Alert.alert('Thành công', 'Câu hỏi sẽ được quản trị viên duyệt trước khi hiển thị công khai.', [
          {
            text: 'OK',
            onPress: () => {
              router.replace('/forumHome');
            },
          },
        ]);
      } else {
        Alert.alert('Lỗi', res.msg);
      }
    } catch (error) {
      console.log('Create question error:', error);
      Alert.alert('Lỗi', 'Không thể tạo câu hỏi');
    }

    setLoading(false);
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <ScreenWrapper bg="white">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={100}
      >
        <View style={styles.container}>
          <Header title="Tạo câu hỏi" showBackButton />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={styles.form}>
                {/* Faculty Dropdown */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>
                    Lĩnh vực <Text style={styles.required}>*</Text>
                  </Text>
                  <Pressable
                    style={styles.dropdown}
                    onPress={() => setShowFacultyDropdown(!showFacultyDropdown)}
                  >
                    <Text
                      style={[
                        styles.dropdownText,
                        !selectedFaculty && styles.placeholder,
                      ]}
                    >
                      {selectedFaculty ? selectedFaculty.name : 'Chọn lĩnh vực'}
                    </Text>
                    <Icon
                      name={showFacultyDropdown ? 'arrowUp' : 'arrowDown'}
                      size={hp(2)}
                      color={theme.colors.text}
                      strokeWidth={2.5}
                    />
                  </Pressable>

                  {showFacultyDropdown && (
                    <View style={styles.dropdownList}>
                      <ScrollView
                        style={styles.dropdownScroll}
                        showsVerticalScrollIndicator={false}
                        nestedScrollEnabled
                      >
                        {faculties.map((faculty) => (
                          <Pressable
                            key={faculty.id}
                            style={({ pressed }) => [
                              styles.dropdownItem,
                              pressed && styles.dropdownItemPressed,
                              selectedFaculty?.id === faculty.id && styles.dropdownItemSelected,
                            ]}
                            onPress={() => handleFacultySelect(faculty)}
                          >
                            <Text
                              style={[
                                styles.dropdownItemText,
                                selectedFaculty?.id === faculty.id &&
                                  styles.dropdownItemTextSelected,
                              ]}
                            >
                              {faculty.name}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                </View>

                {/* Category Dropdown */}
                {selectedFaculty && (
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>
                      Chủ đề <Text style={styles.required}>*</Text>
                    </Text>
                    <Pressable
                      style={styles.dropdown}
                      onPress={() => setShowCategoryDropdown(!showCategoryDropdown)}
                    >
                      <Text
                        style={[
                          styles.dropdownText,
                          !selectedCategory && styles.placeholder,
                        ]}
                      >
                        {selectedCategory ? selectedCategory.name : 'Chọn chủ đề'}
                      </Text>
                      <Icon
                        name={showCategoryDropdown ? 'arrowUp' : 'arrowDown'}
                        size={hp(2)}
                        color={theme.colors.text}
                        strokeWidth={2.5}
                      />
                    </Pressable>

                    {showCategoryDropdown && (
                      <View style={styles.dropdownList}>
                        <ScrollView
                          style={styles.dropdownScroll}
                          showsVerticalScrollIndicator={false}
                          nestedScrollEnabled
                        >
                          {categories.map((category) => (
                            <Pressable
                              key={category.id}
                              style={({ pressed }) => [
                                styles.dropdownItem,
                                pressed && styles.dropdownItemPressed,
                                selectedCategory?.id === category.id &&
                                  styles.dropdownItemSelected,
                              ]}
                              onPress={() => handleCategorySelect(category)}
                            >
                              <Text
                                style={[
                                  styles.dropdownItemText,
                                  selectedCategory?.id === category.id &&
                                    styles.dropdownItemTextSelected,
                                ]}
                              >
                                {category.name}
                              </Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>
                )}

                {/* Title Input */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>
                    Tiêu đề <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    ref={titleRef}
                    style={styles.input}
                    placeholder="Nhập tiêu đề câu hỏi (tối thiểu 10 ký tự)"
                    placeholderTextColor={theme.colors.textLight}
                    value={title}
                    onChangeText={setTitle}
                    multiline
                  />
                </View>

                {/* Body Editor */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>
                    Nội dung <Text style={styles.required}>*</Text>
                  </Text>
                  <View style={styles.editorContainer}>
                    <RichToolbar
                      editor={editorRef}
                      actions={[
                        actions.setBold,
                        actions.setItalic,
                        actions.insertBulletsList,
                        actions.insertOrderedList,
                        actions.setUnderline,
                        actions.heading1,
                        actions.heading2,
                        actions.code,
                      ]}
                      iconTint={theme.colors.text}
                      selectedIconTint={theme.colors.primary}
                      style={styles.richToolbar}
                    />
                    <RichEditor
                      ref={editorRef}
                      placeholder="Mô tả chi tiết câu hỏi của bạn (tối thiểu 20 ký tự)"
                      onChange={setBody}
                      style={styles.richEditor}
                      initialHeight={hp(25)}
                    />
                  </View>
                </View>

                {/* TAG SELECTOR - NEW */}
                {selectedFaculty && (
                  <TagSelector
                    selectedTags={selectedTags}
                    onTagsChange={setSelectedTags}
                    facultyId={selectedFaculty.id}
                    maxTags={5}
                  />
                )}

                {/* FILE UPLOAD (Image or Video) */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Ảnh hoặc Video (tùy chọn)</Text>
                  
                  {!file && (
                    <View style={styles.fileButtons}>
                      <Pressable
                        style={styles.fileButton}
                        onPress={() => onPickFile(true)}
                      >
                        <Icon name="image" size={hp(2.5)} color={theme.colors.primary} />
                        <Text style={styles.fileButtonText}>Chọn ảnh</Text>
                      </Pressable>

                      <Pressable
                        style={styles.fileButton}
                        onPress={() => onPickFile(false)}
                      >
                        <Icon name="video" size={hp(2.5)} color={theme.colors.primary} />
                        <Text style={styles.fileButtonText}>Chọn video</Text>
                      </Pressable>
                    </View>
                  )}

                  {/* File Preview */}
                  {file && (
                    <View style={styles.filePreview}>
                      {getFileType(file) === 'video' ? (
                        <VideoView
                          style={styles.videoPreview}
                          player={videoPlayer}
                          useNativeControls
                          resizeMode="cover"
                        />
                      ) : (
                        <Pressable onPress={() => setImageViewerVisible(true)}>
                          <Image
                            source={{ uri: getFileUri(file) }}
                            style={styles.imagePreview}
                            resizeMode="cover"
                          />
                        </Pressable>
                      )}
                      <Pressable
                        style={styles.removeFileButton}
                        onPress={() => setFile(null)}
                      >
                        <Icon name="delete" size={hp(2)} color="white" />
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Submit Button */}
                <Button
                  title="Đăng câu hỏi"
                  onPress={handleSubmit}
                  loading={loading}
                  buttonStyle={styles.submitButton}
                />
              </View>
            </TouchableWithoutFeedback>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* Image Viewer Modal */}
      <ImageViewer
        visible={imageViewerVisible}
        imageUri={file ? getFileUri(file) : null}
        onClose={() => setImageViewerVisible(false)}
      />
    </ScreenWrapper>
  );
};

export default CreateQuestion;

// Styles remain the same as original...
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: hp(5),
  },
  form: {
    paddingHorizontal: wp(4),
    gap: hp(2),
  },
  inputGroup: {
    gap: hp(0.8),
  },
  label: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  required: {
    color: theme.colors.rose,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    fontSize: hp(1.8),
    color: theme.colors.textDark,
    backgroundColor: 'white',
    minHeight: hp(6),
  },
  dropdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    backgroundColor: 'white',
  },
  dropdownText: {
    fontSize: hp(1.8),
    color: theme.colors.textDark,
  },
  placeholder: {
    color: theme.colors.textLight,
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    backgroundColor: 'white',
    marginTop: hp(0.5),
    maxHeight: hp(30),
    ...theme.shadows.md,
  },
  dropdownScroll: {
    maxHeight: hp(30),
  },
  dropdownItem: {
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  dropdownItemPressed: {
    backgroundColor: theme.colors.gray + '50',
  },
  dropdownItemSelected: {
    backgroundColor: theme.colors.primary + '10',
  },
  dropdownItemText: {
    fontSize: hp(1.7),
    color: theme.colors.textDark,
  },
  dropdownItemTextSelected: {
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
  },
  editorContainer: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    backgroundColor: 'white',
  },
  richToolbar: {
    backgroundColor: theme.colors.gray + '30',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  richEditor: {
    backgroundColor: 'white',
    minHeight: hp(25),
    padding: wp(2),
  },
  fileButtons: {
    flexDirection: 'row',
    gap: wp(2),
  },
  fileButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp(2),
    paddingVertical: hp(1.5),
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.xl,
    borderStyle: 'dashed',
    backgroundColor: theme.colors.primary + '10',
  },
  fileButtonText: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
  },
  filePreview: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  imagePreview: {
    width: '100%',
    height: hp(30),
    borderRadius: theme.radius.xl,
  },
  videoPreview: {
    width: '100%',
    height: hp(30),
    borderRadius: theme.radius.xl,
  },
  removeFileButton: {
    position: 'absolute',
    top: hp(1),
    right: hp(1),
    backgroundColor: theme.colors.rose,
    borderRadius: hp(3),
    width: hp(4),
    height: hp(4),
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.md,
  },
  submitButton: {
    marginTop: hp(2),
  },
});