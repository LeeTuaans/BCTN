import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import QuestionCard from '../../components/QuestionCard';
import ScreenWrapper from '../../components/ScreenWrapper';
import { theme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { hp, wp } from '../../helpers/common';
import { getUserSavedQuestions } from '../../services/forumService';

const SavedQuestions = () => {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [savedQuestions, setSavedQuestions] = useState([]);

  const loadSavedQuestions = useCallback(async () => {
    setLoading(true);
    const res = await getUserSavedQuestions(user.id);
    if (res.success) {
      setSavedQuestions(res.data);
    } else {
      Alert.alert('Lỗi', res.msg);
    }
    setLoading(false);
  }, [user?.id]);

  // Reload when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      if (user?.id) {
        loadSavedQuestions();
      }
    }, [user?.id, loadSavedQuestions])
  );

  const handleQuestionPress = (question) => {
    router.push({
      pathname: '/questionDetail',
      params: { questionId: question.id }
    });
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>Chưa có câu hỏi đã lưu</Text>
      <Text style={styles.emptySubtext}>
        Nhấn vào biểu tượng trái tim ở câu hỏi để lưu lại
      </Text>
    </View>
  );

  if (loading) {
    return (
      <ScreenWrapper bg="white">
        <View style={styles.container}>
          <Header title="Câu hỏi đã lưu" />
          <Loading />
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper bg="white">
      <View style={styles.container}>
        <Header title="Câu hỏi đã lưu" />
        
        <FlatList
          data={savedQuestions}
          renderItem={({ item }) => (
            <QuestionCard 
              item={item} 
              onPress={() => handleQuestionPress(item)}
            />
          )}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={renderEmptyState}
        />
      </View>
    </ScreenWrapper>
  );
};

export default SavedQuestions;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: wp(4),
  },
  listContent: {
    paddingVertical: hp(2),
    gap: hp(2),
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: hp(10),
    paddingHorizontal: wp(8),
  },
  emptyText: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    textAlign: 'center',
    marginBottom: hp(1),
  },
  emptySubtext: {
    fontSize: hp(1.7),
    color: theme.colors.textLight,
    textAlign: 'center',
  },
});
