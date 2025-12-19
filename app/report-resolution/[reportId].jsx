import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../assets/icons';
import Button from '../../components/Button';
import { theme } from '../../constants/theme';
import { hp, wp } from '../../helpers/common';
import { supabase } from '../../lib/supabase';

const CONTENT_TYPE_LABELS = {
  post: 'Bài viết',
  comment: 'Bình luận',
  question: 'Câu hỏi',
  answer: 'Câu trả lời',
  answer_comment: 'Bình luận câu trả lời',
  user: 'Người dùng',
};

const REASON_LABELS = {
  spam: 'Spam',
  toxic: 'Ngôn từ độc hại',
  'off-topic': 'Không liên quan',
  inappropriate: 'Không phù hợp',
  other: 'Khác',
};

const parseActionPayload = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch (error) {
    console.log('parseActionPayload error:', error);
    return null;
  }
};

const normalizeReportId = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const numeric = Number(value);
  return Number.isNaN(numeric) ? value : numeric;
};

const STATUS_CONFIG = {
  reporter: {
    resolved: {
      icon: 'check',
      color: theme.colors.primaryDark,
      title: 'Báo cáo đã được xử lý',
      subtitle: 'Cảm ơn bạn đã giúp cộng đồng an toàn hơn',
    },
    rejected: {
      icon: 'flag',
      color: theme.colors.textLight,
      title: 'Báo cáo đã được xem xét',
      subtitle: 'Chúng tôi chưa phát hiện vi phạm',
    },
    default: {
      icon: 'flag',
      color: theme.colors.textLight,
      title: 'Cập nhật báo cáo',
      subtitle: 'Xem chi tiết xử lý phía dưới',
    },
  },
  violator: {
    resolved: {
      icon: 'flag',
      color: theme.colors.rose,
      title: 'Nội dung của bạn vi phạm',
      subtitle: 'Chúng tôi đã gỡ nội dung và áp dụng biện pháp cần thiết',
    },
    default: {
      icon: 'flag',
      color: theme.colors.rose,
      title: 'Nội dung của bạn bị xử lý',
      subtitle: 'Vui lòng xem kỹ lý do và ghi chú bên dưới',
    },
  },
};

const normalizeNotificationData = (payload = {}, fallbackId) => {
  const status = payload.status || inferStatusFromType(payload.type);
  return {
    report: {
      id: payload.reportId ?? payload.report?.id ?? normalizeReportId(fallbackId),
      contentType: payload.contentType,
      reason: payload.reason,
      description: payload.description,
      status,
      resolutionNote: payload.resolutionNote ?? payload.note ?? '',
      createdAt: payload.createdAt ?? null,
      reviewedAt: payload.reviewedAt ?? null,
      actions: parseActionPayload(payload.actions) ?? null,
      type: payload.type,
      audience: payload.audience,
    },
    moderator: payload.moderatorName
      ? { name: payload.moderatorName, image: payload.moderatorImage }
      : null,
  };
};

const normalizeDbReport = (row) => ({
  id: row.id,
  contentType: row.content_type,
  reason: row.reason,
  description: row.description,
  status: row.status,
  resolutionNote: row.resolution_note,
  createdAt: row.created_at,
  reviewedAt: row.reviewed_at,
  actions: parseActionPayload(row.actions) ?? null,
  type: row.status === 'resolved' ? 'report_resolved' : row.status === 'rejected' ? 'report_rejected' : row.status,
  audience: null,
});

const inferStatusFromType = (type) => {
  if (type === 'report_rejected') return 'rejected';
  if (type === 'report_resolved' || type === 'content_removed') return 'resolved';
  return 'resolved';
};

const decodeNotificationPayload = (param) => {
  if (!param) return null;
  try {
    const decoded = decodeURIComponent(param);
    return JSON.parse(decoded);
  } catch (error) {
    console.log('decodeNotificationPayload error:', error);
    return null;
  }
};

const parseParam = (value) => {
  if (!value) return undefined;
  if (Array.isArray(value)) return value[0];
  return value;
};

export default function ReportResolutionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [report, setReport] = useState(null);
  const [moderator, setModerator] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reportIdParam = parseParam(params.reportId);
  const notificationDataParam = parseParam(params.notificationData);
  const parsedNotificationPayload = useMemo(
    () => decodeNotificationPayload(notificationDataParam),
    [notificationDataParam],
  );

  useEffect(() => {
    loadReportDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportIdParam, parsedNotificationPayload]);

  const loadReportDetails = async () => {
    setLoading(true);
    setError('');
    try {
      // Lấy reportId từ params hoặc notification payload
      const reportId = reportIdParam || parsedNotificationPayload?.reportId;
      
      if (!reportId) {
        throw new Error('Không tìm thấy mã báo cáo');
      }

      // Luôn fetch từ database để có đầy đủ thông tin (reason, description, etc.)
      const { data, error: fetchError } = await supabase
        .from('reports')
        .select(`
          *,
          moderator:users!reports_reviewed_by_fkey (id, name, image, role)
        `)
        .eq('id', reportId)
        .maybeSingle();

      if (fetchError) throw fetchError;

      // Kiểm tra nếu không tìm thấy báo cáo
      if (!data) {
        setError('Báo cáo không tồn tại hoặc đã bị xóa');
        setLoading(false);
        return;
      }

      // Merge notification data với database data (notification data có thể có audience)
      const dbReport = normalizeDbReport(data);
      if (parsedNotificationPayload?.audience) {
        dbReport.audience = parsedNotificationPayload.audience;
      }
      if (parsedNotificationPayload?.type) {
        dbReport.type = parsedNotificationPayload.type;
      }

      setReport(dbReport);
      setModerator(data.moderator || null);
    } catch (err) {
      console.error('loadReportDetails error:', err);
      
      // Xử lý lỗi cụ thể
      if (err.code === 'PGRST116') {
        setError('Báo cáo không tồn tại hoặc đã bị xóa');
      } else {
        setError(err.message || 'Không thể tải thông tin báo cáo');
      }
    } finally {
      setLoading(false);
    }
  };

  const actionItems = useMemo(() => {
    if (!report?.actions) return [];
    const items = [];
    if (report.actions.deleteContent) items.push('Nội dung đã bị xóa');
    if (report.actions.issueWarning) items.push('Người đăng đã nhận cảnh báo');
    if (report.actions.tempBan) items.push('Người đăng bị khóa tạm thời (7 ngày)');
    return items;
  }, [report]);

  const audience = report?.audience || 'reporter';
  const audienceConfigs = STATUS_CONFIG[audience] || STATUS_CONFIG.reporter;
  const statusConfig = audienceConfigs[report?.status] || audienceConfigs.default || STATUS_CONFIG.reporter.resolved;
  const isViolatorView = audience === 'violator';
  const createdAt = report?.createdAt || report?.created_at;
  const reviewedAt = report?.reviewedAt || report?.reviewed_at;
  const contentType = report?.contentType || report?.content_type;
  const reasonKey = report?.reason;
  const infoSectionTitle = isViolatorView ? 'Thông tin xử lý' : 'Thông tin báo cáo';
  const reasonLabel = isViolatorView ? 'Lý do vi phạm' : 'Lý do báo cáo';
  const showReporterNotes = !isViolatorView && !!report?.description;

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (error || !report) {
    return (
      <View style={styles.errorContainer}>
        <Icon name="flag" size={hp(8)} color={theme.colors.rose} />
        <Text style={styles.errorText}>{error || 'Không tìm thấy báo cáo'}</Text>
        <Button title="Quay lại" onPress={() => router.back()} buttonStyle={styles.errorButton} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Icon name="arrowLeft" size={hp(3)} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Chi tiết báo cáo</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerCard}>
          <View style={[styles.statusIcon, { backgroundColor: `${statusConfig.color}15` }]}>
            <Icon name={statusConfig.icon} size={hp(4)} color={statusConfig.color} />
          </View>
          <Text style={styles.headerTitle}>{statusConfig.title}</Text>
          <Text style={styles.headerSubtitle}>{statusConfig.subtitle}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{infoSectionTitle}</Text>
          <InfoRow
            label="Loại nội dung"
            value={CONTENT_TYPE_LABELS[contentType] || contentType || 'Không xác định'}
            badge
          />
          <InfoRow
            label={reasonLabel}
            value={REASON_LABELS[reasonKey] || reasonKey || 'Không rõ'}
            badge
            badgeTheme="warning"
          />
          {createdAt && (
            <InfoRow
              label="Thời gian báo cáo"
              value={new Date(createdAt).toLocaleString('vi-VN')}
            />
          )}
          {showReporterNotes ? (
            <View style={styles.descriptionBox}>
              <Text style={styles.descriptionLabel}>Mô tả từ người báo cáo:</Text>
              <Text style={styles.descriptionText}>{report?.description}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Xử lý bởi</Text>
          <View style={styles.moderatorRow}>
            {moderator?.image ? (
              <Image source={{ uri: moderator.image }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>
                  {(moderator?.name || 'QT').slice(0, 1).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.moderatorInfo}>
              <Text style={styles.moderatorName}>{moderator?.name || 'Quản trị viên'}</Text>
              <Text style={styles.moderatorRole}>{moderator?.role || 'Moderator'}</Text>
            </View>
          </View>
          {reviewedAt && (
            <InfoRow
              label="Thời gian xử lý"
              value={new Date(reviewedAt).toLocaleString('vi-VN')}
            />
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lý do từ quản trị viên</Text>
          <View style={styles.resolutionBox}>
            <Text style={styles.resolutionText}>
              {report.resolutionNote || 'Không có ghi chú'}
            </Text>
          </View>
        </View>

        {(report.type === 'content_removed' || actionItems.length > 0) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Hành động đã thực hiện</Text>
            <View style={styles.actionList}>
              {(actionItems.length ? actionItems : ['Nội dung đã bị xóa']).map((item) => (
                <Text key={item} style={styles.actionItem}>• {item}</Text>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + hp(2) }]}>
        <Button title="Đóng" onPress={() => router.back()} hasShadow={false} />
      </View>
    </View>
  );
}

const InfoRow = ({ label, value, badge, badgeTheme }) => {
  if (!value) return null;
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      {badge ? (
        <View style={[styles.badge, badgeTheme === 'warning' && styles.badgeWarning]}>
          <Text style={[styles.badgeText, badgeTheme === 'warning' && styles.badgeWarningText]}>{value}</Text>
        </View>
      ) : (
        <Text style={styles.infoValue}>{value}</Text>
      )}
    </View>
  );
};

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
    fontSize: hp(2.4),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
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
  },
  badge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.5),
    borderRadius: theme.radius.lg,
  },
  badgeWarning: {
    backgroundColor: '#FEF3C7',
  },
  badgeText: {
    fontSize: hp(1.6),
    color: '#1D4ED8',
    fontWeight: theme.fonts.semibold,
  },
  badgeWarningText: {
    color: '#B45309',
  },
  descriptionBox: {
    marginTop: hp(1),
    padding: wp(3),
    backgroundColor: '#F9FAFB',
    borderRadius: theme.radius.lg,
  },
  descriptionLabel: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    marginBottom: hp(0.5),
  },
  descriptionText: {
    fontSize: hp(1.9),
    color: theme.colors.text,
    lineHeight: hp(2.6),
  },
  moderatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp(1.5),
  },
  avatar: {
    width: hp(6),
    height: hp(6),
    borderRadius: hp(3),
  },
  avatarPlaceholder: {
    width: hp(6),
    height: hp(6),
    borderRadius: hp(3),
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: hp(2.4),
    color: '#FFFFFF',
    fontWeight: theme.fonts.bold,
  },
  moderatorInfo: {
    marginLeft: wp(3),
  },
  moderatorName: {
    fontSize: hp(2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
  },
  moderatorRole: {
    fontSize: hp(1.7),
    color: theme.colors.textLight,
    marginTop: hp(0.3),
  },
  resolutionBox: {
    backgroundColor: '#F9FAFB',
    padding: wp(3),
    borderRadius: theme.radius.lg,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
  },
  resolutionText: {
    fontSize: hp(1.9),
    color: theme.colors.text,
    lineHeight: hp(2.8),
  },
  actionList: {
    paddingLeft: wp(2),
  },
  actionItem: {
    fontSize: hp(1.9),
    color: theme.colors.text,
    marginBottom: hp(0.6),
  },
  footer: {
    paddingHorizontal: wp(5),
    backgroundColor: '#FFFFFF',
  },
});
