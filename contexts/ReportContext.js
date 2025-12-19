import { createContext, useContext, useState } from 'react'
import { Alert } from 'react-native'
import ReportModal from '../components/ReportModal'
import { CONTENT_REPORT_REASONS, createReport } from '../services/reportService'
import { useAuth } from './AuthContext'

const ReportContext = createContext(null)

const initialModalState = {
  visible: false,
  contentType: null,
  contentId: null,
  targetLabel: 'nội dung này',
  metadata: {},
}

export const ReportProvider = ({ children }) => {
  const { user } = useAuth()
  const [modalState, setModalState] = useState(initialModalState)
  const [selectedReason, setSelectedReason] = useState(null)
  const [customReason, setCustomReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const closeModal = () => {
    setModalState(initialModalState)
    setSelectedReason(null)
    setCustomReason('')
    setSubmitting(false)
    setError('')
  }

  const openReport = ({
    contentType,
    contentId,
    targetLabel = 'nội dung này',
    metadata = {},
  }) => {
    if (!user?.id) {
      Alert.alert('Yêu cầu đăng nhập', 'Vui lòng đăng nhập để báo cáo nội dung.')
      return
    }

    if (!contentType || !contentId) {
      Alert.alert('Thiếu dữ liệu', 'Không thể báo cáo nội dung này. Vui lòng thử lại sau.')
      return
    }

    setModalState({
      visible: true,
      contentType,
      contentId,
      targetLabel,
      metadata,
    })
    setSelectedReason(null)
    setCustomReason('')
    setError('')
  }

  const handleSubmit = async () => {
    if (!selectedReason) {
      setError('Vui lòng chọn lý do báo cáo.')
      return
    }

    if (selectedReason === 'other' && !customReason.trim()) {
      setError('Vui lòng nhập mô tả cho lý do khác.')
      return
    }

    setSubmitting(true)
    setError('')

    const response = await createReport({
      reporterId: user?.id,
      contentType: modalState.contentType,
      contentId: modalState.contentId,
      reason: selectedReason,
      description: selectedReason === 'other' ? customReason : null,
      metadata: modalState.metadata,
    })

    setSubmitting(false)

    if (response.success) {
      Alert.alert('Đã gửi báo cáo', 'Cảm ơn bạn đã giúp chúng tôi giữ cộng đồng an toàn hơn.')
      closeModal()
    } else {
      Alert.alert('Không thể gửi báo cáo', response.msg || 'Vui lòng thử lại sau.')
    }
  }

  return (
    <ReportContext.Provider value={{
      openReport,
      closeReportModal: closeModal,
    }}>
      {children}
      <ReportModal
        visible={modalState.visible}
        targetLabel={modalState.targetLabel}
        metadata={modalState.metadata}
        reasons={CONTENT_REPORT_REASONS}
        selectedReason={selectedReason}
        onSelectReason={(key) => {
          setSelectedReason(key)
          setError('')
        }}
        customReason={customReason}
        onChangeCustomReason={setCustomReason}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitting={submitting}
        error={error}
      />
    </ReportContext.Provider>
  )
}

export const useReport = () => {
  const context = useContext(ReportContext)
  if (!context) {
    throw new Error('useReport must be used within ReportProvider')
  }
  return context
}
