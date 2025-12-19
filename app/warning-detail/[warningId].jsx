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
import { supabase } from '../../lib/supabase'

const CONTENT_TYPE_LABELS = {
  post: 'Bài viết',
  comment: 'Bình luận',
  question: 'Câu hỏi',
  answer: 'Câu trả lời',
  answer_comment: 'Bình luận câu trả lời',
}

const REASON_LABELS = {
  spam: 'Spam / Quảng cáo',
  toxic: 'Ngôn từ độc hại / xúc phạm',
  'off-topic': 'Không liên quan chủ đề',
  inappropriate: 'Nội dung không phù hợp',
  plagiarism: 'Sao chép nội dung',
  misinformation: 'Thông tin sai lệch',
  other: 'Lý do khác',
}

const MAX_WARNINGS_PER_CYCLE = 5

const STATUS_CONFIG = {
  warning_issued: {
    icon: 'flag',
    color: theme.colors.primary,
    title: 'Bạn vừa nhận một cảnh báo',
    subtitle: 'Vui lòng xem lại nội dung vi phạm bên dưới.',
  },
  warning_auto_ban: {
    icon: 'lock',
    color: theme.colors.rose,
    title: 'Tài khoản đã bị khóa tạm thời',
    subtitle: 'Bạn đã đạt giới hạn cảnh báo và bị khóa 7 ngày.',
  },
}

const decodeNotificationPayload = (param) => {
  if (!param) return null
  try {
    return JSON.parse(decodeURIComponent(param))
  } catch (_error) {
    console.log('decodeNotificationPayload error:', _error)
    return null
  }
}

const parseParam = (value) => {
  if (!value) return undefined
  if (Array.isArray(value)) return value[0]
  return value
}

const normalizeWarningCount = (value) => {
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return value
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

const calculateWarningCycleProgress = (count) => {
  if (typeof count !== 'number' || Number.isNaN(count)) {
    return null
  }

  const normalized = Math.max(0, count)

  if (normalized === 0) {
    return {
      lifetime: 0,
      cyclePosition: 0,
      remaining: MAX_WARNINGS_PER_CYCLE,
    }
  }

  const remainder = normalized % MAX_WARNINGS_PER_CYCLE
  const cyclePosition = remainder === 0 ? MAX_WARNINGS_PER_CYCLE : remainder

  return {
    lifetime: normalized,
    cyclePosition,
    remaining: MAX_WARNINGS_PER_CYCLE - cyclePosition,
  }
}

const formatDate = (value) => {
  if (!value) return null
  try {
    return new Date(value).toLocaleString('vi-VN')
  } catch (_error) {
    return null
  }
}

export default function WarningDetailScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const insets = useSafeAreaInsets()
  const [warningRecord, setWarningRecord] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const warningIdParam = parseParam(params.warningId)
  const notificationDataParam = parseParam(params.notificationData)
  const parsedPayload = useMemo(
    () => decodeNotificationPayload(notificationDataParam),
    [notificationDataParam],
  )

  const payloadWarning = useMemo(() => {
    if (!parsedPayload) return null
    return {
      id: parsedPayload.warningId,
      reason: parsedPayload.reason,
      description: parsedPayload.description,
      content_type: parsedPayload.contentType,
      content_id: parsedPayload.contentId,
      created_at: parsedPayload.issuedAt,
      warningCount: parsedPayload.warningCount,
      autoBanned: parsedPayload.autoBanned,
      type: parsedPayload.type,
      moderatorName: parsedPayload.moderatorName,
    }
  }, [parsedPayload])

  useEffect(() => {
    let isMounted = true

    const loadWarning = async () => {
      if (!warningIdParam) {
        setError('Không tìm thấy mã cảnh báo')
        setLoading(false)
        return
      }

      try {
        const { data, error: fetchError } = await supabase
          .from('warnings')
          .select(`
            *,
            moderator:users!warnings_moderator_id_fkey(id, name, image, role)
          `)
          .eq('id', warningIdParam)
          .single()

        if (fetchError) throw fetchError
        if (isMounted) {
          setWarningRecord(data)
        }
      } catch (fetchErr) {
        console.log('loadWarning error:', fetchErr)
        if (!payloadWarning) {
          setError('Không thể tải chi tiết cảnh báo')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadWarning()

    return () => {
      isMounted = false
    }
  }, [warningIdParam, payloadWarning])

  const detail = useMemo(() => {
    if (warningRecord && payloadWarning) {
      return {
        ...payloadWarning,
        ...warningRecord,
      }
    }
    return warningRecord || payloadWarning
  }, [warningRecord, payloadWarning])

  const statusKey = detail?.autoBanned || detail?.type === 'warning_auto_ban'
    ? 'warning_auto_ban'
    : 'warning_issued'
  const statusConfig = STATUS_CONFIG[statusKey]

  const reasonKey = detail?.reason
  const reason = reasonKey ? REASON_LABELS[reasonKey] || reasonKey : 'Không rõ lý do'
  const description = detail?.description || 'Không có mô tả chi tiết'
  const issuedAt = detail?.created_at
  const warningCount = normalizeWarningCount(
    detail?.warningCount ?? detail?.warning_count ?? payloadWarning?.warningCount ?? payloadWarning?.warning_count,
  )
  const actualWarningCount = typeof warningCount === 'number' ? warningCount : 0

  const warningCycleProgress = useMemo(
    () => calculateWarningCycleProgress(warningCount),
    [warningCount],
  )
  const moderatorName = detail?.moderator?.name || detail?.moderatorName
  const contentType = detail?.content_type
  const contentId = detail?.content_id

  const contentLabel = contentType ? CONTENT_TYPE_LABELS[contentType] || contentType : null
  const formattedWarningCount = typeof actualWarningCount === 'number'
    ? `${actualWarningCount} / ${MAX_WARNINGS_PER_CYCLE} · Còn ${remainingWarnings} lần`
    : null
  const warningProgressText = typeof actualWarningCount === 'number'
    ? `Cảnh báo ${actualWarningCount}/${MAX_WARNINGS_PER_CYCLE}`
    : null

  const remainingWarnings = typeof actualWarningCount === 'number'
  ? Math.max(0, MAX_WARNINGS_PER_CYCLE - actualWarningCount)
  : null

  const handleBack = () => router.back()
  const handleGoHome = () => router.replace('/home')

  if (loading && !detail) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    )
  }

  if (!detail) {
    return (
      <View style={styles.errorContainer}>
        <Icon name="flag" size={hp(8)} color={theme.colors.rose} />
        <Text style={styles.errorText}>{error || 'Không tìm thấy thông tin cảnh báo'}</Text>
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
        <Text style={styles.topBarTitle}>Chi tiết cảnh báo</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerCard}>
          <View style={[styles.statusIcon, { backgroundColor: statusConfig.color + '15' }]}>
            <Icon name={statusConfig.icon} size={hp(4)} color={statusConfig.color} />
          </View>
          <Text style={styles.headerTitle}>{statusConfig.title}</Text>
          <Text style={styles.headerSubtitle}>{statusConfig.subtitle}</Text>
          {/* {warningProgressText && (
            <View style={styles.warningBadge}>
              <Text style={styles.warningBadgeText}>{warningProgressText}</Text>
            </View>
          )} */}
          {actualWarningCount != null && (
              <InfoRow label="Tổng số lần cảnh báo" value={`${actualWarningCount} lần`} />
            )}
        </View>

        <View className="" style={styles.section}>
          <Text style={styles.sectionTitle}>Thông tin cảnh báo</Text>
          <InfoRow label="Lý do" value={reason} />
          <InfoRow label="Thời gian" value={formatDate(issuedAt)} />
          <InfoRow label="Số cảnh báo" value={formattedWarningCount} />
          {warningCycleProgress?.lifetime != null && (
            <InfoRow label="Tổng tích lũy" value={`${warningCycleProgress.lifetime} lần`} />
          )}
          <InfoRow label="Nội dung vi phạm" value={contentLabel && contentId ? `${contentLabel} #${contentId}` : contentLabel} />
          <InfoRow label="Người xử lý" value={moderatorName} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Chi tiết</Text>
          <View style={styles.reasonBox}>
            <Text style={styles.reasonText}>{description}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lưu ý quan trọng</Text>
          <Text style={styles.hintText}>
            Tài khoản sẽ bị khóa tạm thời 7 ngày khi tích lũy đủ 5 cảnh báo. Hãy điều chỉnh hành vi và tuân thủ quy tắc cộng đồng để tránh các hình phạt nghiêm khắc hơn.
          </Text>
        </View>

        {statusKey === 'warning_auto_ban' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Khóa tạm thời</Text>
            <Text style={styles.hintText}>
              Tài khoản của bạn đã bị khóa 7 ngày do đạt giới hạn cảnh báo. Hãy tuân thủ quy tắc cộng đồng để tránh các biện pháp nghiêm khắc hơn.
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + hp(2) }]}>
        <Button title="Về trang chủ" onPress={handleGoHome} buttonStyle={styles.primaryButton} />
        <Button
          title="Đóng"
          onPress={handleBack}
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
  warningBadge: {
    marginTop: hp(1.2),
    paddingHorizontal: wp(4),
    paddingVertical: hp(0.6),
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary + '20',
  },
  warningBadgeText: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.primary,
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
    fontSize: hp(2.4),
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
    backgroundColor: '#FEF3C7',
    borderRadius: theme.radius.lg,
    padding: wp(3),
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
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
