import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Icon from '../../assets/icons'
import Button from '../../components/Button'
import { theme } from '../../constants/theme'
import { hp, wp } from '../../helpers/common'
import { getQuestionById } from '../../services/forumService'

const decodeNotificationPayload = (param) => {
  if (!param) return null
  try {
    const decoded = decodeURIComponent(param)
    return JSON.parse(decoded)
  } catch (error) {
    console.log('decodeNotificationPayload error:', error)
    return null
  }
}

const parseParam = (value) => {
  if (!value) return undefined
  if (Array.isArray(value)) return value[0]
  return value
}

const formatDate = (value) => {
  if (!value) return null
  try {
    return new Date(value).toLocaleString('vi-VN')
  } catch (error) {
    return null
  }
}

export default function QuestionRejectionScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const insets = useSafeAreaInsets()
  const [question, setQuestion] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const questionIdParam = parseParam(params.questionId)
  const notificationDataParam = parseParam(params.notificationData)
  const parsedPayload = useMemo(
    () => decodeNotificationPayload(notificationDataParam),
    [notificationDataParam],
  )

  useEffect(() => {
    let isMounted = true

    const loadQuestion = async () => {
      if (!questionIdParam) {
        setError('Không tìm thấy mã câu hỏi')
        setLoading(false)
        return
      }

      try {
        const res = await getQuestionById(questionIdParam)
        if (!isMounted) return

        if (res.success) {
          setQuestion(res.data)
        } else {
          setError(res.msg || 'Không thể tải câu hỏi')
        }
      } catch (fetchError) {
        console.log('loadRejectedQuestion error:', fetchError)
        if (isMounted) {
          setError('Không thể tải câu hỏi')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadQuestion()

    return () => {
      isMounted = false
    }
  }, [questionIdParam])

  const rejectionReason = parsedPayload?.rejectionReason || question?.rejection_reason || 'Không có lý do cụ thể.'
  const questionTitle = parsedPayload?.questionTitle || question?.title || 'Câu hỏi của bạn đã bị từ chối'
  const moderatedAt = parsedPayload?.moderatedAt || question?.moderated_at
  const moderatorName = parsedPayload?.moderatorName || question?.moderator?.name
  const categoryName = question?.category?.name || parsedPayload?.categoryName
  const facultyName = question?.category?.faculty?.name || parsedPayload?.facultyName
  const statusLabel = question?.status || parsedPayload?.status || 'rejected'

  const handleBack = () => router.back()
  const handleGoForum = () => router.replace('/forumHome')
  const handleCreateQuestion = () => router.push('/createQuestion')

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    )
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Icon name="flag" size={hp(8)} color={theme.colors.rose} />
        <Text style={styles.errorText}>{error}</Text>
        <Button title="Quay lại" onPress={handleBack} buttonStyle={styles.errorButton} />
      </View>
    )
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Icon name="arrowLeft" size={hp(3)} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Lý do từ chối</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerCard}>
          <View style={[styles.statusIcon, { backgroundColor: theme.colors.rose + '15' }]}>
            <Icon name="flag" size={hp(4)} color={theme.colors.rose} />
          </View>
          <Text style={styles.headerTitle}>Câu hỏi của bạn đã bị từ chối</Text>
          <Text style={styles.headerSubtitle}>{questionTitle}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Thông tin câu hỏi</Text>
          <InfoRow label="Trạng thái" value={statusLabel === 'rejected' ? 'Đã bị từ chối' : statusLabel} />
          <InfoRow label="Chủ đề" value={categoryName} />
          <InfoRow label="Lĩnh vực" value={facultyName} />
          <InfoRow label="Người duyệt" value={moderatorName} />
          <InfoRow label="Thời gian" value={formatDate(moderatedAt)} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lý do từ chối</Text>
          <View style={styles.reasonBox}>
            <Text style={styles.reasonText}>{rejectionReason}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bạn cần làm gì tiếp theo?</Text>
          <Text style={styles.hintText}>
            Hãy xem lại nội dung câu hỏi, cập nhật thông tin cho phù hợp với quy định cộng đồng và gửi lại để được phê duyệt.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + hp(2) }]}>
        <Button title="Về trang diễn đàn" onPress={handleGoForum} buttonStyle={styles.primaryButton} />
        <Button
          title="Tạo câu hỏi mới"
          onPress={handleCreateQuestion}
          buttonStyle={[styles.secondaryButton, { marginTop: hp(1.5) }]}
          textStyle={styles.secondaryButtonText}
          hasShadow={false}
        />
      </View>
    </View>
  )
}

const InfoRow = ({ label, value }) => {
  if (!value) return null
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(10),
    backgroundColor: '#F3F4F6',
  },
  errorText: {
    fontSize: hp(2.2),
    color: theme.colors.text,
    textAlign: 'center',
    marginVertical: hp(2),
  },
  errorButton: {
    width: '60%',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(5),
    paddingBottom: hp(1.5),
    backgroundColor: '#F3F4F6',
  },
  backButton: {
    width: hp(4),
    height: hp(4),
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: hp(2.4),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
  },
  scrollContent: {
    paddingHorizontal: wp(5),
    paddingBottom: hp(4),
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: theme.radius.xl,
    paddingVertical: hp(3),
    paddingHorizontal: wp(4),
    alignItems: 'center',
    marginBottom: hp(2),
  },
  statusIcon: {
    width: hp(7),
    height: hp(7),
    borderRadius: hp(3.5),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp(1.5),
  },
  headerTitle: {
    fontSize: hp(2.3),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: hp(1.9),
    color: theme.colors.textLight,
    textAlign: 'center',
    marginTop: hp(0.5),
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: theme.radius.xl,
    padding: wp(4),
    marginBottom: hp(1.8),
  },
  sectionTitle: {
    fontSize: hp(2.1),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.text,
    marginBottom: hp(1.5),
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp(1),
  },
  infoLabel: {
    fontSize: hp(1.9),
    color: theme.colors.textLight,
  },
  infoValue: {
    fontSize: hp(1.9),
    color: theme.colors.text,
    fontWeight: theme.fonts.semibold,
    textAlign: 'right',
    flexShrink: 1,
    marginLeft: wp(4),
  },
  reasonBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: theme.radius.lg,
    padding: wp(3),
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.rose,
  },
  reasonText: {
    fontSize: hp(1.9),
    color: theme.colors.text,
    lineHeight: hp(2.8),
  },
  hintText: {
    fontSize: hp(1.9),
    color: theme.colors.text,
    lineHeight: hp(2.6),
  },
  footer: {
    paddingHorizontal: wp(5),
    backgroundColor: '#FFFFFF',
  },
  primaryButton: {
    width: '100%',
  },
  secondaryButton: {
    width: '100%',
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  secondaryButtonText: {
    color: theme.colors.primary,
  },
})
