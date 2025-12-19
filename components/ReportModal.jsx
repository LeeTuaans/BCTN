import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { theme } from '../constants/theme'
import { hp, wp } from '../helpers/common'
import Loading from './Loading'

const ReportModal = ({
  visible,
  targetLabel,
  metadata = {},
  reasons = [],
  selectedReason,
  onSelectReason,
  customReason,
  onChangeCustomReason,
  onClose,
  onSubmit,
  submitting,
  error,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Text style={styles.title}>Báo cáo {targetLabel}</Text>
          {metadata?.subtitle && (
            <Text style={styles.subtitle}>{metadata.subtitle}</Text>
          )}
          {metadata?.preview && (
            <View style={styles.previewBox}>
              <Text style={styles.previewLabel}>Nội dung tóm tắt</Text>
              <Text style={styles.previewText} numberOfLines={3}>
                {metadata.preview}
              </Text>
            </View>
          )}

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {reasons.map((reason) => {
              const isActive = selectedReason === reason.key
              return (
                <TouchableOpacity
                  key={reason.key}
                  style={[styles.reasonItem, isActive && styles.reasonItemActive]}
                  onPress={() => onSelectReason(reason.key)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.radio, isActive && styles.radioActive]}>
                    {isActive && <View style={styles.radioInner} />}
                  </View>
                  <Text style={styles.reasonLabel}>{reason.label}</Text>
                </TouchableOpacity>
              )
            })}

            {selectedReason === 'other' && (
              <View style={styles.textareaWrapper}>
                <Text style={styles.textareaLabel}>Mô tả chi tiết</Text>
                <TextInput
                  style={styles.textarea}
                  multiline
                  placeholder="Hãy cho chúng tôi biết lý do cụ thể..."
                  placeholderTextColor={theme.colors.textLight}
                  value={customReason}
                  onChangeText={onChangeCustomReason}
                  maxLength={500}
                />
                <Text style={styles.helperText}>{customReason.length}/500</Text>
              </View>
            )}
          </ScrollView>

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.button, styles.cancelButton]}
              onPress={onClose}
              disabled={submitting}
            >
              <Text style={[styles.buttonText, styles.cancelText]}>Hủy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.submitButton]}
              onPress={onSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <Loading size="small" />
              ) : (
                <Text style={styles.buttonText}>Gửi báo cáo</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

export default ReportModal

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: wp(5),
  },
  container: {
    width: '100%',
    maxHeight: hp(80),
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    padding: wp(5),
    gap: hp(1.5),
  },
  title: {
    fontSize: hp(2.4),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  subtitle: {
    fontSize: hp(1.7),
    color: theme.colors.text,
    marginTop: -6,
  },
  previewBox: {
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
    padding: hp(1.5),
  },
  previewLabel: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginBottom: 4,
  },
  previewText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
  },
  list: {
    maxHeight: hp(35),
  },
  reasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  reasonItemActive: {
    backgroundColor: '#f8fbff',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: theme.colors.textLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: theme.colors.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.primary,
  },
  reasonLabel: {
    fontSize: hp(1.8),
    color: theme.colors.textDark,
    flex: 1,
  },
  textareaWrapper: {
    marginTop: hp(1.5),
    gap: 6,
  },
  textareaLabel: {
    fontSize: hp(1.6),
    color: theme.colors.text,
  },
  textarea: {
    minHeight: hp(12),
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
    padding: hp(1.4),
    textAlignVertical: 'top',
    fontSize: hp(1.8),
    color: theme.colors.text,
    backgroundColor: 'white',
  },
  helperText: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    textAlign: 'right',
  },
  errorText: {
    color: theme.colors.rose,
    fontSize: hp(1.6),
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: hp(1),
  },
  button: {
    flex: 1,
    height: hp(5.6),
    borderRadius: theme.radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
  },
  submitButton: {
    backgroundColor: theme.colors.primary,
  },
  buttonText: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold,
    color: 'white',
  },
  cancelText: {
    color: theme.colors.text,
  },
})
