import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { RichEditor, RichToolbar, actions } from 'react-native-pell-rich-editor';
import Button from '../../components/Button';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { hp, wp } from '../../helpers/common';
import {
  createAnswer,
  getQuestionById,
} from '../../services/forumService';

const WriteAnswer = () => {
  const { questionId } = useLocalSearchParams();
  const { user } = useAuth();
  const router = useRouter();
  const editorRef = useRef(null);

  const [question, setQuestion] = useState(null);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingQuestion, setLoadingQuestion] = useState(true);

  // ============================================================================
  // LOAD QUESTION
  // ============================================================================
  useEffect(() => {
    if (questionId) {
      loadQuestion();
    }
  }, [questionId]);

  const loadQuestion = async () => {
    setLoadingQuestion(true);
    const res = await getQuestionById(questionId);
    if (res.success) {
      setQuestion(res.data);
    } else {
      Alert.alert('Lỗi', res.msg);
      router.back();
    }
    setLoadingQuestion(false);
  };

  // ============================================================================
  // SUBMIT ANSWER
  // ============================================================================
  const handleSubmit = async () => {
    Keyboard.dismiss();

    // Validation
    if (!body.trim() || body.trim().length < 20) {
      Alert.alert('Nội dung quá ngắn', 'Câu trả lời phải có ít nhất 20 ký tự');
      editorRef.current?.focusContentEditor();
      return;
    }

    setLoading(true);

    try {
      const answerData = {
        question_id: parseInt(questionId),
        user_id: user.id,
        body: body.trim(),
      };

      const res = await createAnswer(answerData);

      if (res.success) {
        Alert.alert('Thành công', 'Câu trả lời đã được đăng', [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]);
      } else {
        Alert.alert('Lỗi', res.msg);
      }
    } catch (error) {
      console.log('Create answer error:', error);
      Alert.alert('Lỗi', 'Không thể đăng câu trả lời');
    }

    setLoading(false);
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  if (loadingQuestion) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <Header title="Viết câu trả lời" mb={20} showBackButton />
          <Loading />
        </View>
      </ScreenWrapper>
    );
  }

  if (!question) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <Header title="Viết câu trả lời" mb={20} showBackButton />
          <Text style={styles.errorText}>Câu hỏi không tồn tại</Text>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper bg="white">
  <KeyboardAvoidingView
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    style={{ flex: 1 }}
    keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
  >
    <View style={styles.container}>
      <Header title="Viết câu trả lời" mb={20} showBackButton />
      
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: hp(30) }]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Question Preview */}
          <View style={styles.questionPreview}>
            <Text style={styles.previewLabel}>Câu hỏi:</Text>
            <Text style={styles.questionTitle} numberOfLines={3}>
              {question.title}
            </Text>
          </View>

          {/* Answer Editor */}
          <View style={styles.field}>
            <Text style={styles.label}>
              Câu trả lời của bạn <Text style={styles.required}>*</Text>
            </Text>
            <View style={styles.editorContainer}>
              <RichToolbar
                editor={editorRef}
                actions={[
                  actions.setBold,
                  actions.setItalic,
                  actions.insertBulletsList,
                  actions.insertOrderedList,
                  actions.insertLink,
                  actions.code,
                  actions.setStrikethrough,
                  actions.setUnderline,
                ]}
                iconMap={{
                  [actions.setBold]: () => <Text style={styles.toolbarIcon}>B</Text>,
                  [actions.setItalic]: () => <Text style={styles.toolbarIcon}>I</Text>,
                  [actions.code]: () => <Text style={styles.toolbarIcon}>{'<>'}</Text>,
                }}
                style={styles.toolbar}
              />
              <RichEditor
                ref={editorRef}
                style={styles.editor}
                placeholder="Viết câu trả lời chi tiết, hữu ích cho người hỏi..."
                onChange={setBody}
                initialHeight={300}
              />
            </View>
            <Text style={styles.hint}>
              Tối thiểu 20 ký tự. Hỗ trợ Markdown. Hãy viết câu trả lời chi tiết, dễ hiểu.
            </Text>
          </View>

          {/* Tips Box */}
          <View style={styles.tipsBox}>
            <Text style={styles.tipsTitle}>💡 Mẹo viết câu trả lời tốt:</Text>
            <Text style={styles.tipsText}>• Trả lời đúng trọng tâm câu hỏi</Text>
            <Text style={styles.tipsText}>• Giải thích rõ ràng, dễ hiểu</Text>
            <Text style={styles.tipsText}>• Đưa ví dụ cụ thể nếu có thể</Text>
            <Text style={styles.tipsText}>• Kiểm tra chính tả trước khi đăng</Text>
          </View>

          {/* Submit Button */}
          <Button
            title={loading ? 'Đang đăng...' : 'Đăng câu trả lời'}
            onPress={handleSubmit}
            loading={loading}
            buttonStyle={styles.submitButton}
          />

          {/* Bottom spacing */}
          <View style={{ height: hp(5) }} />
        </ScrollView>
      </TouchableWithoutFeedback>

      {loading && (
        <View style={styles.loadingOverlay}>
          <Loading />
        </View>
      )}
    </View>
  </KeyboardAvoidingView>
</ScreenWrapper>
  );
};

export default WriteAnswer;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  scrollContent: {
    paddingBottom: hp(2),
  },
  questionPreview: {
    backgroundColor: theme.colors.primary + '10',
    padding: wp(4),
    borderRadius: theme.radius.xl,
    marginBottom: hp(3),
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
  },
  previewLabel: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    marginBottom: hp(0.5),
  },
  questionTitle: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    lineHeight: hp(2.5),
  },
  field: {
    marginBottom: hp(2),
  },
  label: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginBottom: hp(1),
  },
  required: {
    color: theme.colors.rose,
  },
  editorContainer: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
  },
  toolbar: {
    backgroundColor: theme.colors.gray,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
  },
  toolbarIcon: {
    fontSize: hp(2),
    fontWeight: 'bold',
    color: theme.colors.text,
  },
  editor: {
    backgroundColor: 'white',
    minHeight: hp(30),
    padding: wp(3),
  },
  hint: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginTop: hp(0.5),
    marginLeft: wp(2),
  },
  tipsBox: {
    backgroundColor: theme.colors.gray,
    padding: wp(4),
    borderRadius: theme.radius.xl,
    marginBottom: hp(2),
  },
  tipsTitle: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginBottom: hp(1),
  },
  tipsText: {
    fontSize: hp(1.5),
    color: theme.colors.text,
    marginBottom: hp(0.5),
    lineHeight: hp(2),
  },
  submitButton: {
    marginTop: hp(1),
  },
  errorText: {
    fontSize: hp(2),
    color: theme.colors.rose,
    textAlign: 'center',
    marginTop: hp(10),
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});