import { Image } from 'expo-image'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Dimensions, FlatList, Modal, Pressable, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Icon from '../../assets/icons'
import Avatar from '../../components/Avatar'
import Button from '../../components/Button'
import ImageViewer from '../../components/ImageViewer'
import Loading from '../../components/Loading'
import PostCard from '../../components/PostCard'
import ReportModal from '../../components/ReportModal'
import { theme } from '../../constants/theme'
import { useAuth } from '../../contexts/AuthContext'
import { useRealtime } from '../../contexts/RealtimeContext'
import { hp, wp } from '../../helpers/common'
import { getOrCreateConversation } from '../../services/chatService'
import {
    acceptFriendRequest,
    cancelFriendRequest,
    checkFriendshipStatus,
    getMutualFriendsCount,
    rejectFriendRequest,
    sendFriendRequest,
    unfriend,
} from '../../services/friendService'
import { getSupabaseFileUrl } from '../../services/imageService'
import { fetchPost } from '../../services/postService'
import { USER_REPORT_REASONS, createUserReport } from '../../services/reportService'
import { getUserData } from '../../services/userService'

const { width: screenWidth } = Dimensions.get('window')
const MEDIA_ITEM_SIZE = (screenWidth - 4) / 3

let limit = 0

const UserProfile = () => {
  const { userId } = useLocalSearchParams()
  const { user: currentUser } = useAuth()
  const { setupChannel, cleanupChannel } = useRealtime()
  const router = useRouter()
  const insets = useSafeAreaInsets()

  const [user, setUser] = useState(null)
  const [posts, setPosts] = useState([])
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState('posts')

  const [friendshipStatus, setFriendshipStatus] = useState(null)
  const [friendshipId, setFriendshipId] = useState(null)
  const [isRequester, setIsRequester] = useState(false)
  const [mutualFriendsCount, setMutualFriendsCount] = useState(0)
  const [actionLoading, setActionLoading] = useState(false)

  const scrollRef = useRef(null)

  // Actions menu & Report modal
  const [showActionsMenu, setShowActionsMenu] = useState(false)
  const [reportModalVisible, setReportModalVisible] = useState(false)
  const [selectedReportReason, setSelectedReportReason] = useState(USER_REPORT_REASONS[0]?.key || 'spam')
  const [customReportReason, setCustomReportReason] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [reportError, setReportError] = useState('')

  // Image viewer state
  const [imageViewerVisible, setImageViewerVisible] = useState(false)
  const [viewingImage, setViewingImage] = useState(null)

  // ===== DATA FETCHING =====
  const fetchUserData = useCallback(async () => {
    if (!userId) return
    const res = await getUserData(userId)
    if (res.success) {
      setUser(res.data)
    } else {
      Alert.alert('Lỗi', res.msg || 'Không thể tải thông tin user')
    }
  }, [userId])

  const getUserPosts = useCallback(async () => {
    if (!hasMore || !userId) return
    limit = limit + 10
    let res = await fetchPost(limit, userId, false, currentUser?.id)
    if (res.success) {
      if (posts.length === res.data.length) {
        setHasMore(false)
      }
      setPosts(res.data)
    }
  }, [hasMore, posts.length, userId, currentUser?.id])

  const fetchFriendshipStatus = useCallback(async () => {
    if (!userId || !currentUser?.id) return
    const res = await checkFriendshipStatus(currentUser.id, userId)
    if (res.success) {
      setFriendshipStatus(res.data.status)
      setFriendshipId(res.data.friendshipId)
      setIsRequester(res.data.isRequester)
    }
  }, [currentUser?.id, userId])

  const fetchMutualFriends = useCallback(async () => {
    if (!userId || !currentUser?.id) return
    const res = await getMutualFriendsCount(currentUser.id, userId)
    if (res.success) {
      setMutualFriendsCount(res.data.count)
    }
  }, [currentUser?.id, userId])

  // Initial load - Reset everything when userId changes
  useEffect(() => {
    const loadData = async () => {
      // CRITICAL: Reset posts và limit khi chuyển user
      setPosts([])
      limit = 0
      setHasMore(true)
      setLoading(true)
      
      await Promise.all([
        fetchUserData(),
        getUserPosts(),
        fetchFriendshipStatus(),
        fetchMutualFriends(),
      ])
      setLoading(false)
    }
    loadData()
  }, [userId])

  // ===== REALTIME =====
  const handlePostEvent = useCallback((payload) => {
    console.log('[UserProfile] Realtime event:', payload.eventType, payload.new?.id || payload.old?.id)

    // Validate event belongs to current viewing user
    const eventUserId = payload.new?.userId || payload.old?.userId
    if (eventUserId && eventUserId !== userId) {
      console.log('[UserProfile] Ignoring event from different user:', eventUserId, 'current:', userId)
      return
    }

    if (payload.eventType === 'DELETE' && payload.old?.id) {
      setPosts((prevPosts) => prevPosts.filter((post) => post.id !== payload.old.id))
      return
    }

    if (payload.eventType === 'UPDATE' && payload?.new?.id) {
      setPosts((prevPosts) =>
        prevPosts.map((p) => (p.id === payload.new.id ? { ...p, ...payload.new } : p))
      )
      return
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return

    setupChannel({
      name: `userprofile_posts_${userId}`,
      table: 'posts',
      filter: `userId=eq.${userId}`,
      event: '*',
      onChange: handlePostEvent,
      onUpdate: handlePostEvent,
      onDelete: handlePostEvent,
    })

    return () => {
      cleanupChannel(`userprofile_posts_${userId}`)
    }
  }, [userId, handlePostEvent, setupChannel, cleanupChannel])

  // Sync lại posts khi quay lại userProfile (sau khi xóa/edit post từ postDetails)
  useFocusEffect(
    useCallback(() => {
      if (userId && !loading) {
        const syncPosts = async () => {
          // Fix: Đúng thứ tự params: limit, userId (owner), friendsOnly, currentUserId
          const res = await fetchPost(limit || 10, userId, false, currentUser?.id)
          if (res.success) {
            setPosts(res.data)
          }
        }
        syncPosts()
      }
    }, [userId, currentUser?.id, loading])
  )

  // ===== REFRESH =====
  const refreshData = useCallback(async () => {
    setRefreshing(true)
    limit = 0
    setHasMore(true)
    await Promise.all([
      fetchUserData(),
      getUserPosts(),
      fetchFriendshipStatus(),
      fetchMutualFriends(),
    ])
    setRefreshing(false)
  }, [fetchUserData, getUserPosts, fetchFriendshipStatus, fetchMutualFriends])

  // ===== FRIEND ACTIONS =====
  const handleSendFriendRequest = async () => {
    if (!currentUser?.id || !userId) return
    setActionLoading(true)
    const res = await sendFriendRequest(currentUser.id, userId)
    if (res.success) {
      Alert.alert('Thành công', res.msg)
      await fetchFriendshipStatus()
    } else {
      Alert.alert('Lỗi', res.msg)
    }
    setActionLoading(false)
  }

  const handleCancelRequest = async () => {
    if (!friendshipId || !currentUser?.id) return
    setActionLoading(true)
    const res = await cancelFriendRequest(friendshipId, currentUser.id)
    if (res.success) {
      Alert.alert('Đã hủy', res.msg)
      await fetchFriendshipStatus()
    } else {
      Alert.alert('Lỗi', res.msg)
    }
    setActionLoading(false)
  }

  const handleAcceptRequest = async () => {
    if (!friendshipId || !currentUser?.id) return
    setActionLoading(true)
    const res = await acceptFriendRequest(friendshipId, currentUser.id)
    if (res.success) {
      Alert.alert('Thành công', res.msg)
      await fetchFriendshipStatus()
      await fetchUserData()
    } else {
      Alert.alert('Lỗi', res.msg)
    }
    setActionLoading(false)
  }

  const handleRejectRequest = async () => {
    if (!friendshipId || !currentUser?.id) return
    setActionLoading(true)
    const res = await rejectFriendRequest(friendshipId, currentUser.id)
    if (res.success) {
      setFriendshipStatus(null)
      setFriendshipId(null)
      setIsRequester(false)
    } else {
      Alert.alert('Lỗi', res.msg)
    }
    setActionLoading(false)
  }

  const handleUnfriend = async () => {
    if (!currentUser?.id || !userId) return
    Alert.alert(
      'Xác nhận',
      `Bạn có chắc muốn hủy kết bạn với ${user?.name}?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Hủy kết bạn',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(true)
            const res = await unfriend(currentUser.id, userId)
            if (res.success) {
              Alert.alert('Đã hủy kết bạn', res.msg)
              await fetchFriendshipStatus()
              await fetchUserData()
            } else {
              Alert.alert('Lỗi', res.msg)
            }
            setActionLoading(false)
          },
        },
      ]
    )
  }

  // ===== MESSAGE =====
  const handleMessage = async () => {
    if (!currentUser?.id || !user?.id) return

    if (friendshipStatus !== 'accepted') {
      Alert.alert(
        'Không thể nhắn tin',
        'Bạn cần kết bạn trước khi có thể nhắn tin.',
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Thêm bạn bè',
            onPress: () => {
              if (!friendshipStatus || friendshipStatus === 'rejected') {
                handleSendFriendRequest()
              }
            },
          },
        ]
      )
      return
    }

    setActionLoading(true)
    const res = await getOrCreateConversation(currentUser.id, user.id)
    setActionLoading(false)

    if (res.success) {
      router.push({
        pathname: '/chatDetail',
        params: {
          conversationId: res.data.id,
          otherUserId: user.id,
          otherUserName: user.name,
          otherUserImage: user.image,
        },
      })
    } else {
      Alert.alert('Lỗi', res.msg || 'Không thể tạo cuộc trò chuyện')
    }
  }

  // ===== ACTIONS MENU =====
  const handleOpenActionsMenu = () => setShowActionsMenu(true)
  const closeActionsMenu = () => setShowActionsMenu(false)

  const handleUnfriendFromMenu = () => {
    closeActionsMenu()
    setTimeout(() => handleUnfriend(), 150)
  }

  // ===== REPORT =====
  const resetReportForm = () => {
    setSelectedReportReason(USER_REPORT_REASONS[0]?.key || 'spam')
    setCustomReportReason('')
    setReportError('')
  }

  const openReportModal = () => {
    resetReportForm()
    setReportModalVisible(true)
  }

  const handleReportUserPress = () => {
    closeActionsMenu()
    setTimeout(() => openReportModal(), 150)
  }

  const closeReportModal = () => {
    setReportModalVisible(false)
    resetReportForm()
  }

  const handleSelectReportReason = (reasonKey) => {
    setSelectedReportReason(reasonKey)
    if (reportError) setReportError('')
  }

  const handleChangeCustomReason = (text) => {
    setCustomReportReason(text)
    if (reportError) setReportError('')
  }

  const handleSubmitReport = async () => {
    if (!currentUser?.id) {
      Alert.alert('Lỗi', 'Bạn cần đăng nhập để báo cáo người dùng.')
      return
    }
    if (!userId) {
      Alert.alert('Lỗi', 'Không xác định được người dùng cần báo cáo.')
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
      reportedUserId: userId,
      reason: selectedReportReason,
      description: selectedReportReason === 'other' ? customReportReason.trim() : null,
      metadata: {
        targetUserName: user?.name,
        targetUserEmail: user?.email,
        targetUserBio: user?.bio,
      },
    })
    setReportSubmitting(false)

    if (res.success) {
      Alert.alert('Đã gửi báo cáo', 'Cảm ơn bạn đã phản hồi.')
      closeReportModal()
    } else {
      setReportError(res.msg || 'Không thể gửi báo cáo, vui lòng thử lại.')
    }
  }

  // ===== IMAGE VIEWER =====
  const openImageViewer = (imageUri) => {
    setViewingImage(imageUri)
    setImageViewerVisible(true)
  }

  const closeImageViewer = () => {
    setImageViewerVisible(false)
    setViewingImage(null)
  }

  // ===== MEDIA GRID =====
  const photos = useMemo(() => {
    const photoList = []
    posts.forEach((post) => {
      if (post.file && typeof post.file === 'string') {
        if (post.file.includes('postImages')) {
          photoList.push({ uri: getSupabaseFileUrl(post.file)?.uri, postId: post.id })
        }
      } else if (post.file && Array.isArray(post.file)) {
        post.file.forEach((f) => {
          if (f.includes('postImages')) {
            photoList.push({ uri: getSupabaseFileUrl(f)?.uri, postId: post.id })
          }
        })
      }
    })
    return photoList
  }, [posts])

  const videos = useMemo(() => {
    const videoList = []
    posts.forEach((post) => {
      if (post.file && typeof post.file === 'string') {
        if (post.file.includes('postVideos')) {
          videoList.push({ uri: getSupabaseFileUrl(post.file)?.uri, postId: post.id })
        }
      } else if (post.file && Array.isArray(post.file)) {
        post.file.forEach((f) => {
          if (f.includes('postVideos')) {
            videoList.push({ uri: getSupabaseFileUrl(f)?.uri, postId: post.id })
          }
        })
      }
    })
    return videoList
  }, [posts])

  const renderMediaGrid = () => {
    const data = activeTab === 'photos' ? photos : videos

    if (data.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Icon name={activeTab === 'photos' ? 'image' : 'video'} size={50} color={theme.colors.textLight} />
          <Text style={styles.emptyText}>
            {activeTab === 'photos' ? 'Chưa có ảnh nào' : 'Chưa có video nào'}
          </Text>
        </View>
      )
    }

    return (
      <View style={styles.mediaGrid}>
        {data.map((item, index) => (
          <TouchableOpacity
            key={index}
            style={styles.mediaItem}
            onPress={() => router.push({ pathname: '/postDetails', params: { postId: item.postId } })}
            activeOpacity={0.8}
          >
            <Image source={{ uri: item.uri }} style={styles.mediaImage} contentFit="cover" />
            {activeTab === 'videos' && (
              <View style={styles.playIconContainer}>
                <Icon name="play" size={30} color="white" />
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>
    )
  }

  // ===== RENDER FRIEND BUTTON =====
  const renderFriendButton = () => {
    if (actionLoading) {
      return (
        <View style={styles.friendActionsRow}>
          <Button title="" loading={true} buttonStyle={[styles.actionButton, { flex: 1 }]} />
          <Button
            title="Nhắn tin"
            onPress={handleMessage}
            buttonStyle={[styles.actionButton, styles.messageButton]}
            textStyle={[styles.actionButtonText, styles.messageButtonText]}
            disabled={true}
          />
        </View>
      )
    }

    // Người lạ
    if (!friendshipStatus || friendshipStatus === 'rejected') {
      return (
        <View style={styles.friendActionsRow}>
          <Button
            title="Thêm bạn bè"
            onPress={handleSendFriendRequest}
            buttonStyle={[styles.actionButton, { flex: 1 }]}
            textStyle={styles.actionButtonText}
          />
          <Button
            title="Nhắn tin"
            onPress={handleMessage}
            buttonStyle={[styles.actionButton, styles.messageButton]}
            textStyle={[styles.actionButtonText, styles.messageButtonText]}
          />
          <TouchableOpacity style={styles.moreButton} onPress={handleOpenActionsMenu}>
            <Icon name="threeDotsHorizontal" size={hp(2.5)} strokeWidth={3} color={theme.colors.text} />
          </TouchableOpacity>
        </View>
      )
    }

    // Đã là bạn
    if (friendshipStatus === 'accepted') {
      return (
        <View style={styles.friendActionsRow}>
          <Button
            title="Bạn bè ✓"
            onPress={() => {}}
            buttonStyle={[styles.actionButton, styles.friendsButton]}
            textStyle={styles.actionButtonText}
          />
          <Button
            title="Nhắn tin"
            onPress={handleMessage}
            buttonStyle={[styles.actionButton, styles.messageButton]}
            textStyle={[styles.actionButtonText, styles.messageButtonText]}
          />
          <TouchableOpacity style={styles.moreButton} onPress={handleOpenActionsMenu}>
            <Icon name="threeDotsHorizontal" size={hp(2.5)} strokeWidth={3} color={theme.colors.text} />
          </TouchableOpacity>
        </View>
      )
    }

    // Pending
    if (friendshipStatus === 'pending') {
      if (isRequester) {
        // Mình gửi request
        return (
          <View style={styles.friendActionsRow}>
            <Button
              title="Hủy lời mời"
              onPress={handleCancelRequest}
              buttonStyle={[styles.actionButton, styles.cancelButton, { flex: 1 }]}
              textStyle={[styles.actionButtonText, styles.cancelButtonText]}
            />
            <Button
              title="Nhắn tin"
              onPress={handleMessage}
              buttonStyle={[styles.actionButton, styles.messageButton]}
              textStyle={[styles.actionButtonText, styles.messageButtonText]}
            />
          </View>
        )
      } else {
        // Mình nhận request
        return (
          <View style={styles.friendActionsRow}>
            <Button
              title="Chấp nhận"
              onPress={handleAcceptRequest}
              buttonStyle={[styles.actionButton, { flex: 1 }]}
              textStyle={styles.actionButtonText}
            />
            <Button
              title="Từ chối"
              onPress={handleRejectRequest}
              buttonStyle={[styles.actionButton, styles.rejectButton, { flex: 1 }]}
              textStyle={[styles.actionButtonText, styles.rejectButtonText]}
            />
          </View>
        )
      }
    }

    return null
  }

  // ===== LOADING STATE =====
  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
        <View style={styles.center}>
          <Loading />
        </View>
      </View>
    )
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
        <View style={[styles.center, { paddingTop: insets.top }]}>
          <TouchableOpacity style={styles.backButtonAlt} onPress={() => router.back()}>
            <Icon name="arrowLeft" size={24} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={styles.errorText}>Không tìm thấy người dùng</Text>
        </View>
      </View>
    )
  }

  // ===== HEADER COMPONENT =====
  const UserProfileHeader = () => {
    const coverImageSource = user?.coverImage ? getSupabaseFileUrl(user.coverImage) : null
    const avatarImageSource = user?.image ? getSupabaseFileUrl(user.image) : null

    return (
      <View style={styles.headerContainer}>
        {/* Cover Image */}
        <Pressable style={styles.coverContainer} onPress={() => coverImageSource && openImageViewer(coverImageSource)}>
          {coverImageSource ? (
            <Image source={coverImageSource} style={styles.coverImage} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <View style={styles.coverPlaceholder} />
          )}

          {/* Back Button */}
          <TouchableOpacity style={[styles.backButton, { top: insets.top + hp(1) }]} onPress={() => router.back()}>
            <Icon name="arrowLeft" size={24} color="white" strokeWidth={2} />
          </TouchableOpacity>
        </Pressable>

        {/* Avatar + Stats */}
        <View style={styles.avatarWrapper}>
          <Pressable style={styles.avatarContainer} onPress={() => avatarImageSource && openImageViewer(avatarImageSource)}>
            <Avatar uri={user?.image} size={hp(12)} rounded={theme.radius.xxl * 1.8} />
          </Pressable>

          {/* Right side: Stats */}
          <View style={styles.rightSection}>
            <TouchableOpacity 
              style={styles.statsBox}
              onPress={() => router.push({ pathname: '/userFriendsList', params: { userId: user.id, activeTab: 'all' } })}
            >
              <Text style={styles.statsCount}>{user?.friendCount || 0}</Text>
              <Text style={styles.statsLabel}>Bạn bè</Text>
            </TouchableOpacity>
            {mutualFriendsCount > 0 && (
              <TouchableOpacity 
                style={styles.statsBox}
                onPress={() => router.push({ pathname: '/userFriendsList', params: { userId: user.id, activeTab: 'mutual' } })}
              >
                <Text style={styles.statsCount}>{mutualFriendsCount}</Text>
                <Text style={styles.statsLabel}>Bạn chung</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* User Info */}
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
        </View>

        {/* Friend Actions */}
        <View style={styles.actionsContainer}>{renderFriendButton()}</View>

        {/* Bio Section */}
        {user?.bio && (
          <View style={styles.bioSection}>
            <Text style={styles.bioTitle}>Giới thiệu</Text>
            <Text style={styles.bioText}>{user.bio}</Text>
          </View>
        )}

        {/* Tabs */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'posts' && styles.tabActive]}
            onPress={() => setActiveTab('posts')}
          >
            <Text style={[styles.tabText, activeTab === 'posts' && styles.tabTextActive]}>Bài viết</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'photos' && styles.tabActive]}
            onPress={() => setActiveTab('photos')}
          >
            <Text style={[styles.tabText, activeTab === 'photos' && styles.tabTextActive]}>Ảnh</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'videos' && styles.tabActive]}
            onPress={() => setActiveTab('videos')}
          >
            <Text style={[styles.tabText, activeTab === 'videos' && styles.tabTextActive]}>Video</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  // ===== MAIN RENDER =====
  return (
    <View style={styles.container}>
      <StatusBar style="light" translucent backgroundColor="transparent" />

      {activeTab === 'posts' ? (
        <FlatList
          ref={scrollRef}
          data={posts}
          ListHeaderComponent={<UserProfileHeader />}
          refreshing={refreshing}
          onRefresh={refreshData}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listStyle}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <View style={styles.postWrapper}>
              <PostCard
                item={item}
                currentUser={currentUser}
                router={router}
                currentScreen="userProfile"
                screenUserId={user?.id}
                scrollToTopRef={scrollRef}
              />
            </View>
          )}
          onEndReached={getUserPosts}
          onEndReachedThreshold={0}
          ListFooterComponent={
            hasMore ? (
              <View style={{ marginVertical: posts.length === 0 ? 100 : 30 }}>
                <Loading />
              </View>
            ) : (
              <View style={{ marginVertical: 30 }}>
                <Text style={styles.noPosts}>{posts.length === 0 ? 'Chưa có bài viết nào' : 'Không còn bài viết'}</Text>
              </View>
            )
          }
        />
      ) : (
        <FlatList
          data={[]}
          ListHeaderComponent={
            <>
              <UserProfileHeader />
              {renderMediaGrid()}
            </>
          }
          refreshing={refreshing}
          onRefresh={refreshData}
          showsVerticalScrollIndicator={false}
          renderItem={null}
        />
      )}

      {/* Actions Menu Modal */}
      <Modal visible={showActionsMenu} transparent animationType="fade" onRequestClose={closeActionsMenu}>
        <View style={styles.actionsOverlay}>
          <TouchableWithoutFeedback onPress={closeActionsMenu}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
          <View style={styles.actionsModal}>
            <Text style={styles.actionsTitle}>Tùy chọn với {user?.name || 'người dùng'}</Text>

            <TouchableOpacity style={[styles.actionsOption, styles.reportOption]} onPress={handleReportUserPress}>
              <Text style={[styles.actionsOptionText, styles.reportOptionText]}>Báo cáo người dùng</Text>
            </TouchableOpacity>

            {friendshipStatus === 'accepted' && (
              <TouchableOpacity style={[styles.actionsOption, styles.destructiveOption]} onPress={handleUnfriendFromMenu}>
                <Text style={[styles.actionsOptionText, styles.destructiveOptionText]}>Hủy kết bạn</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={[styles.actionsOption, styles.cancelOption]} onPress={closeActionsMenu}>
              <Text style={styles.actionsOptionText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Report Modal */}
      <ReportModal
        visible={reportModalVisible}
        targetLabel="người dùng"
        metadata={{
          subtitle: user?.name ? `User: ${user.name}` : undefined,
          preview: user?.bio || undefined,
        }}
        reasons={USER_REPORT_REASONS}
        selectedReason={selectedReportReason}
        onSelectReason={handleSelectReportReason}
        customReason={customReportReason}
        onChangeCustomReason={handleChangeCustomReason}
        onClose={closeReportModal}
        onSubmit={handleSubmitReport}
        submitting={reportSubmitting}
        error={reportError}
      />

      {/* Image Viewer */}
      <ImageViewer visible={imageViewerVisible} imageUri={viewingImage} onClose={closeImageViewer} />
    </View>
  )
}

export default UserProfile

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listStyle: {
    paddingBottom: 30,
  },
  postWrapper: {
    paddingHorizontal: wp(4),
  },
  noPosts: {
    fontSize: hp(2),
    textAlign: 'center',
    color: theme.colors.textLight,
  },
  errorText: {
    fontSize: hp(2),
    color: theme.colors.text,
  },
  backButtonAlt: {
    position: 'absolute',
    top: hp(6),
    left: wp(4),
  },

  // Header Styles
  headerContainer: {
    backgroundColor: 'white',
  },
  coverContainer: {
    height: hp(25),
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#BDBDBD',
  },
  backButton: {
    position: 'absolute',
    left: wp(4),
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Avatar Section
  avatarWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    marginTop: -hp(6),
  },
  avatarContainer: {
    borderWidth: 1,
    borderColor: 'white',
    borderRadius: theme.radius.xxl * 1.8,
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(3),
    marginBottom: hp(1),
  },
  statsBox: {
    alignItems: 'center',
    backgroundColor: 'white',
    paddingHorizontal: wp(4),
    paddingVertical: hp(0.8),
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.gray,
  },
  statsCount: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  statsLabel: {
    fontSize: hp(1.3),
    color: theme.colors.textLight,
  },

  // User Info
  userInfo: {
    paddingHorizontal: wp(4),
    marginTop: hp(1.5),
  },
  userName: {
    fontSize: hp(2.8),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
  },
  userEmail: {
    fontSize: hp(1.6),
    color: theme.colors.textLight,
    marginTop: 2,
  },

  // Actions Container
  actionsContainer: {
    paddingHorizontal: wp(4),
    marginTop: hp(2),
  },
  friendActionsRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  actionButton: {
    backgroundColor: theme.colors.primary,
    height: hp(5),
    borderRadius: theme.radius.md,
  },
  actionButtonText: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: 'white',
  },
  friendsButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
  },
  messageButton: {
    backgroundColor: '#E4E6EB',
    minWidth: hp(12),
  },
  messageButtonText: {
    color: theme.colors.textDark,
  },
  cancelButton: {
    backgroundColor: theme.colors.gray,
  },
  cancelButtonText: {
    color: theme.colors.textDark,
  },
  rejectButton: {
    backgroundColor: theme.colors.gray,
  },
  rejectButtonText: {
    color: theme.colors.textDark,
  },
  moreButton: {
    width: hp(5),
    height: hp(5),
    borderRadius: theme.radius.md,
    backgroundColor: '#E4E6EB',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Bio Section
  bioSection: {
    marginHorizontal: wp(4),
    marginTop: hp(2),
    padding: wp(4),
    backgroundColor: theme.colors.gray,
    borderRadius: theme.radius.lg,
  },
  bioTitle: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.bold,
    color: theme.colors.textDark,
    marginBottom: hp(0.5),
  },
  bioText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    lineHeight: hp(2.2),
  },

  // Tabs
  tabsContainer: {
    flexDirection: 'row',
    marginTop: hp(2),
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

  // Media Grid
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  mediaItem: {
    width: MEDIA_ITEM_SIZE,
    height: MEDIA_ITEM_SIZE,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  playIconContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  emptyContainer: {
    paddingVertical: hp(10),
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: hp(1.8),
    color: theme.colors.textLight,
  },

  // Actions Menu Modal
  actionsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(6),
  },
  actionsModal: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    paddingVertical: hp(2.5),
    paddingHorizontal: wp(6),
    gap: hp(1.2),
  },
  actionsTitle: {
    fontSize: hp(2.2),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    textAlign: 'center',
    marginBottom: hp(0.5),
  },
  actionsOption: {
    borderRadius: theme.radius.lg,
    paddingVertical: hp(1.5),
    alignItems: 'center',
    borderWidth: 1,
  },
  actionsOptionText: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  reportOption: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  reportOptionText: {
    color: '#92400E',
  },
  destructiveOption: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  destructiveOptionText: {
    color: '#991B1B',
  },
  cancelOption: {
    backgroundColor: '#E5E7EB',
    borderColor: '#D1D5DB',
  },
})
