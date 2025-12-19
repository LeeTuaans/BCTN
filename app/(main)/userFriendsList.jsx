import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native'
import Icon from '../../assets/icons'
import Avatar from '../../components/Avatar'
import BackButton from '../../components/BackButton'
import Button from '../../components/Button'
import Loading from '../../components/Loading'
import ScreenWrapper from '../../components/ScreenWrapper'
import { theme } from '../../constants/theme'
import { useAuth } from '../../contexts/AuthContext'
import { hp, wp } from '../../helpers/common'
import { getOrCreateConversation } from '../../services/chatService'
import {
  getFriendsListWithSearch,
  getMutualFriendsList,
  sendFriendRequest,
  unfriend
} from '../../services/friendService'
import { createUserReport, USER_REPORT_REASONS } from '../../services/reportService'

const UserFriendsList = () => {
  const { userId, activeTab: initialTab } = useLocalSearchParams()
  const { user: currentUser } = useAuth()
  const router = useRouter()

  const [activeTab, setActiveTab] = useState(initialTab || 'all') // 'all' | 'mutual'
  const [friends, setFriends] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  // Action menu state
  const [selectedFriend, setSelectedFriend] = useState(null)
  const [showActionsMenu, setShowActionsMenu] = useState(false)

  // Report modal state
  const [reportModalVisible, setReportModalVisible] = useState(false)
  const [selectedReportReason, setSelectedReportReason] = useState(USER_REPORT_REASONS[0]?.key || 'spam')
  const [customReportReason, setCustomReportReason] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [reportError, setReportError] = useState('')

  const limit = 20
  const [offset, setOffset] = useState(0)

  // ===== FETCH FRIENDS =====
  const fetchFriends = useCallback(
    async (isRefresh = false) => {
      if (!userId) return

      if (isRefresh) {
        setOffset(0)
        setHasMore(true)
      }

      const currentOffset = isRefresh ? 0 : offset

      let res
      if (activeTab === 'all') {
        res = await getFriendsListWithSearch(userId, searchQuery, limit, currentOffset)
      } else {
        if (!currentUser?.id) return
        res = await getMutualFriendsList(currentUser.id, userId, searchQuery, limit, currentOffset)
      }

      if (res.success) {
        if (isRefresh) {
          setFriends(res.data)
        } else {
          setFriends((prev) => [...prev, ...res.data])
        }

        if (res.data.length < limit) {
          setHasMore(false)
        }
      } else {
        Alert.alert('Lỗi', res.msg || 'Không thể tải danh sách bạn bè')
      }
    },
    [userId, currentUser?.id, activeTab, searchQuery, offset]
  )

  // Initial load
  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      await fetchFriends(true)
      setLoading(false)
    }
    loadData()
  }, [userId, activeTab])

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      if (userId) {
        setOffset(0)
        setHasMore(true)
        fetchFriends(true)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchQuery])

  // ===== REFRESH =====
  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await fetchFriends(true)
    setRefreshing(false)
  }, [fetchFriends])

  // ===== LOAD MORE =====
  const handleLoadMore = useCallback(() => {
    if (hasMore && !loading) {
      setOffset((prev) => prev + limit)
      fetchFriends(false)
    }
  }, [hasMore, loading, fetchFriends])

  // ===== ACTIONS MENU =====
  const openActionsMenu = (friend) => {
    setSelectedFriend(friend)
    setShowActionsMenu(true)
  }

  const closeActionsMenu = () => {
    setShowActionsMenu(false)
    setTimeout(() => setSelectedFriend(null), 300)
  }

  const handleMessage = async () => {
    closeActionsMenu()
    if (!currentUser?.id || !selectedFriend?.id) return

    const res = await getOrCreateConversation(currentUser.id, selectedFriend.id)
    if (res.success) {
      router.push({
        pathname: '/chatDetail',
        params: {
          conversationId: res.data.id,
          otherUserId: selectedFriend.id,
          otherUserName: selectedFriend.name,
          otherUserImage: selectedFriend.image,
        },
      })
    } else {
      Alert.alert('Lỗi', res.msg || 'Không thể tạo cuộc trò chuyện')
    }
  }

  const handleUnfriend = async () => {
    closeActionsMenu()
    if (!currentUser?.id || !selectedFriend?.id) return

    Alert.alert('Xác nhận', `Bạn có chắc muốn hủy kết bạn với ${selectedFriend.name}?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Hủy kết bạn',
        style: 'destructive',
        onPress: async () => {
          const res = await unfriend(currentUser.id, selectedFriend.id)
          if (res.success) {
            Alert.alert('Đã hủy kết bạn', res.msg)
            // Remove from list
            setFriends((prev) => prev.filter((f) => f.id !== selectedFriend.id))
          } else {
            Alert.alert('Lỗi', res.msg)
          }
        },
      },
    ])
  }

  const handleReportPress = () => {
    closeActionsMenu()
    setTimeout(() => {
      setReportModalVisible(true)
      setSelectedReportReason(USER_REPORT_REASONS[0]?.key || 'spam')
      setCustomReportReason('')
      setReportError('')
    }, 300)
  }

  // ===== REPORT =====
  const handleSubmitReport = async () => {
    if (!currentUser?.id || !selectedFriend?.id) {
      Alert.alert('Lỗi', 'Không xác định được người dùng.')
      return
    }
    if (!selectedReportReason) {
      setReportError('Vui lòng chọn lý do báo cáo.')
      return
    }
    if (selectedReportReason === 'other' && !customReportReason.trim()) {
      setReportError('Vui lòng mô tả chi tiết khi chọn lý do khác.')
      return
    }

    setReportSubmitting(true)
    const res = await createUserReport({
      reporterId: currentUser.id,
      reportedUserId: selectedFriend.id,
      reason: selectedReportReason,
      description: selectedReportReason === 'other' ? customReportReason.trim() : null,
      metadata: {
        targetUserName: selectedFriend.name,
      },
    })
    setReportSubmitting(false)

    if (res.success) {
      Alert.alert('Đã gửi báo cáo', 'Cảm ơn bạn đã phản hồi.')
      setReportModalVisible(false)
      setSelectedFriend(null)
    } else {
      setReportError(res.msg || 'Không thể gửi báo cáo, vui lòng thử lại.')
    }
  }

  // ===== ADD FRIEND =====
  const handleAddFriend = async (friendId) => {
    if (!currentUser?.id) return

    const res = await sendFriendRequest(currentUser.id, friendId)
    if (res.success) {
      Alert.alert('Thành công', res.msg)
      // Update friend item to show "Pending"
      setFriends((prev) =>
        prev.map((f) => (f.id === friendId ? { ...f, friendshipStatus: 'pending' } : f))
      )
    } else {
      Alert.alert('Lỗi', res.msg)
    }
  }

  // ===== RENDER FRIEND ITEM =====
  const renderFriendItem = ({ item }) => {
    // Check if this is current user's own friend list
    const isOwnFriendList = userId === currentUser?.id
    
    // Check if viewing someone else's friend list and this person is also our friend
    // - For "all" tab: check friendshipId or friendSince
    // - For "mutual" tab: by definition, they are ALL mutual friends (already our friends)
    const isFriendOfBoth = activeTab === 'mutual' || item.friendshipId || item.friendSince
    
    return (
      <Pressable
        style={styles.friendItem}
        onPress={() => router.push({ pathname: '/userProfile', params: { userId: item.id } })}
      >
        <Avatar uri={item.image} size={hp(6)} rounded={theme.radius.md} />

        <View style={styles.friendInfo}>
          <Text style={styles.friendName}>{item.name}</Text>
          {activeTab === 'mutual' && <Text style={styles.mutualText}>Bạn chung</Text>}
        </View>

        <View style={styles.friendActions}>
          {isOwnFriendList ? (
            // Viewing own friend list - show action menu
            <TouchableOpacity style={styles.menuButton} onPress={() => openActionsMenu(item)}>
              <Icon name="threeDotsHorizontal" size={hp(2.5)} strokeWidth={3} color={theme.colors.text} />
            </TouchableOpacity>
          ) : item.id !== currentUser?.id ? (
            // Viewing someone else's friend list
            isFriendOfBoth ? (
              // This person is also our friend - show menu
              <TouchableOpacity style={styles.menuButton} onPress={() => openActionsMenu(item)}>
                <Icon name="threeDotsHorizontal" size={hp(2.5)} strokeWidth={3} color={theme.colors.text} />
              </TouchableOpacity>
            ) : (
              // Not our friend - show add friend button  
              <Button
                title="Kết bạn"
                onPress={() => handleAddFriend(item.id)}
                buttonStyle={styles.addFriendButton}
                textStyle={styles.addFriendText}
              />
            )
          ) : null}
        </View>
      </Pressable>
    )
  }

  // ===== LOADING STATE =====
  if (loading) {
    return (
      <ScreenWrapper bg="white">
        <StatusBar style="dark" />
        <View style={styles.header}>
          <BackButton router={router} />
          <Text style={styles.headerTitle}>Bạn bè</Text>
        </View>
        <View style={styles.center}>
          <Loading />
        </View>
      </ScreenWrapper>
    )
  }

  return (
    <ScreenWrapper bg="white">
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <BackButton router={router} />
        <Text style={styles.headerTitle}>Bạn bè</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'all' && styles.tabActive]}
          onPress={() => {
            setActiveTab('all')
            setSearchQuery('')
            setOffset(0)
            setHasMore(true)
          }}
        >
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>Tất cả</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'mutual' && styles.tabActive]}
          onPress={() => {
            setActiveTab('mutual')
            setSearchQuery('')
            setOffset(0)
            setHasMore(true)
          }}
        >
          <Text style={[styles.tabText, activeTab === 'mutual' && styles.tabTextActive]}>Bạn chung</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={hp(2.5)} strokeWidth={2} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm kiếm bạn bè..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholderTextColor={theme.colors.textLight}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close" size={hp(2.5)} strokeWidth={2} color={theme.colors.textLight} />
          </TouchableOpacity>
        )}
      </View>

      {/* Friends List */}
      <FlatList
        data={friends}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        renderItem={renderFriendItem}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="heart" size={hp(6)} color={theme.colors.textLight} />
            <Text style={styles.emptyText}>
              {searchQuery
                ? 'Không tìm thấy bạn bè nào'
                : activeTab === 'all'
                  ? 'Chưa có bạn bè nào'
                  : 'Không có bạn chung'}
            </Text>
          </View>
        }
        ListFooterComponent={
          hasMore && friends.length > 0 ? (
            <View style={styles.footerLoading}>
              <Loading />
            </View>
          ) : null
        }
      />

      {/* Actions Menu Modal */}
      <Modal visible={showActionsMenu} transparent animationType="fade" onRequestClose={closeActionsMenu}>
        <View style={styles.actionsOverlay}>
          <TouchableWithoutFeedback onPress={closeActionsMenu}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.actionsModal}>
            <Text style={styles.actionsTitle}>{selectedFriend?.name || 'Tùy chọn'}</Text>

            <TouchableOpacity style={styles.actionsOption} onPress={handleMessage}>
              <Icon name="message" size={hp(2.5)} strokeWidth={2} color={theme.colors.text} />
              <Text style={styles.actionsOptionText}>Nhắn tin</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionsOption, styles.reportOption]} onPress={handleReportPress}>
              <Icon name="alert" size={hp(2.5)} strokeWidth={2} color="#92400E" />
              <Text style={[styles.actionsOptionText, styles.reportOptionText]}>Báo cáo người dùng</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionsOption, styles.destructiveOption]} onPress={handleUnfriend}>
              <Icon name="delete" size={hp(2.5)} strokeWidth={2} color="#991B1B" />
              <Text style={[styles.actionsOptionText, styles.destructiveOptionText]}>Hủy kết bạn</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionsOption, styles.cancelOption]} onPress={closeActionsMenu}>
              <Text style={styles.actionsOptionText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Report Modal */}
      <Modal visible={reportModalVisible} transparent animationType="fade" onRequestClose={() => setReportModalVisible(false)}>
        <View style={styles.actionsOverlay}>
          <TouchableWithoutFeedback onPress={() => setReportModalVisible(false)}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.reportModal}>
            <Text style={styles.reportTitle}>Báo cáo {selectedFriend?.name}</Text>

            {USER_REPORT_REASONS.map((reason) => (
              <TouchableOpacity
                key={reason.key}
                style={[styles.reportReasonOption, selectedReportReason === reason.key && styles.reportReasonOptionSelected]}
                onPress={() => setSelectedReportReason(reason.key)}
              >
                <View
                  style={[styles.radio, selectedReportReason === reason.key && styles.radioSelected]}
                />
                <Text style={styles.reportOptionText}>{reason.label}</Text>
              </TouchableOpacity>
            ))}

            {selectedReportReason === 'other' && (
              <TextInput
                style={styles.customReasonInput}
                placeholder="Mô tả chi tiết..."
                value={customReportReason}
                onChangeText={setCustomReportReason}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            )}

            {reportError ? <Text style={styles.errorText}>{reportError}</Text> : null}

            <View style={styles.reportActions}>
              <Button
                title="Hủy"
                onPress={() => setReportModalVisible(false)}
                buttonStyle={styles.cancelButton}
                textStyle={styles.cancelButtonText}
              />
              <Button
                title="Gửi"
                onPress={handleSubmitReport}
                loading={reportSubmitting}
                buttonStyle={styles.submitButton}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScreenWrapper>
  )
}

export default UserFriendsList

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  headerTitle: {
    fontSize: hp(2.5),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginLeft: wp(4),
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Tabs
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  tab: {
    flex: 1,
    paddingVertical: hp(1.5),
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: theme.colors.primary,
  },
  tabText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textLight,
  },
  tabTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.fonts.semibold,
  },

  // Search
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: wp(4),
    marginVertical: hp(1.5),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1),
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
    gap: wp(2),
  },
  searchInput: {
    flex: 1,
    fontSize: hp(1.8),
    color: theme.colors.text,
  },

  // List
  listContainer: {
    paddingHorizontal: wp(4),
    paddingBottom: hp(2),
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(1.5),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  friendInfo: {
    flex: 1,
    marginLeft: wp(3),
  },
  friendName: {
    fontSize: hp(2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  mutualText: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    marginTop: 2,
  },
  friendActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuButton: {
    padding: wp(2),
  },
  addFriendButton: {
    paddingHorizontal: wp(4),
    paddingVertical: hp(0.8),
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
  },
  addFriendText: {
    fontSize: hp(1.6),
    color: 'white',
    fontWeight: theme.fonts.semibold,
  },
  emptyContainer: {
    paddingVertical: hp(15),
    alignItems: 'center',
    gap: hp(2),
  },
  emptyText: {
    fontSize: hp(2),
    color: theme.colors.textLight,
  },
  footerLoading: {
    paddingVertical: hp(2),
  },

  // Actions Menu Modal
  actionsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(6),
  },
  actionsModal: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    paddingVertical: hp(2),
    paddingHorizontal: wp(4),
  },
  actionsTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    textAlign: 'center',
    marginBottom: hp(2),
  },
  actionsOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(3),
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(4),
    borderRadius: theme.radius.md,
    marginBottom: hp(1),
  },
  actionsOptionText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.medium,
    color: theme.colors.text,
  },
  reportOption: {
    backgroundColor: '#FEF3C7',
  },
  reportOptionText: {
    color: '#92400E',
  },
  destructiveOption: {
    backgroundColor: '#FEE2E2',
  },
  destructiveOptionText: {
    color: '#991B1B',
  },
  cancelOption: {
    backgroundColor: theme.colors.gray,
    justifyContent: 'center',
  },

  // Report Modal
  reportModal: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    paddingVertical: hp(3),
    paddingHorizontal: wp(6),
    maxHeight: '80%',
  },
  reportTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginBottom: hp(2),
  },
  reportReasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(3),
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(3),
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    marginBottom: hp(1),
  },
  reportReasonOptionSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: `${theme.colors.primary}10`,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: theme.colors.gray,
  },
  radioSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary,
  },
  customReasonInput: {
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.md,
    padding: wp(3),
    marginTop: hp(1),
    fontSize: hp(1.8),
    color: theme.colors.text,
  },
  errorText: {
    color: 'red',
    fontSize: hp(1.6),
    marginTop: hp(1),
  },
  reportActions: {
    flexDirection: 'row',
    gap: wp(3),
    marginTop: hp(2),
  },
  cancelButton: {
    flex: 1,
    backgroundColor: theme.colors.gray,
  },
  cancelButtonText: {
    color: theme.colors.text,
  },
  submitButton: {
    flex: 1,
  },
});
