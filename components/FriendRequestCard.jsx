import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { Avatar } from './Avatar';
import { Button } from './Button';



import { acceptFriendRequest, rejectFriendRequest } from '../services/friendService';


const FriendRequestCard = ({
  request,
  onPress = () => {},
  onAccept = () => {},
  onReject = () => {},
  currentUserId,
}) => {
  const [loading, setLoading] = useState(false);
  const [actionDone, setActionDone] = useState(false); // đã xử lý request
  if(!request || actionDone){
    return null;
  }

  /**
   * Xử lý chấp nhận lời mời kết bạn
   */
  const handleAccept = async ()=> {
    if(!request.friendshipId || !currentUserId){
      Alert.alert('Lỗi', 'Thiếu thông tin');
      return;
    }

    setLoading(true);

    try {
      const res = await acceptFriendRequest(request.friendshipId, currentUserId);
  
      if(res.success){
        setActionDone(true); // Ẩn card
        Alert.alert('Thành công', res.msg || 'Đã chấp nhận lời mời kết bạn');
        onAccept(request);
      } else{
        Alert.alert('Lỗi', res.msg || 'Không thể chấp nhận lời mời kết bạn');
      }
    } catch (error) {
      console.log('handleAccept error', error);
      Alert.alert('Lỗi', 'Đã có lỗi xảy ra');
    } finally{
      setLoading(false);
    }
  };

  /**
   * Xử lý từ chối lời mời kết bạn
   */
  const handleReject = async () => {
    if(!request.friendshipId || !currentUserId){
      Alert.alert('Lỗi', 'Thiếu thông tin');
      return;
    }

    setLoading(true);
    try {
      const res = await rejectFriendRequest(request.friendshipId, currentUserId);
      
      if(res.success){
        setActionDone(true); // Ẩn card ngay lập tức
        onReject(request);
      } else{
        Alert.alert('Lỗi', res.msg || 'Không thể từ chối lời mời');
      }
    } catch (error) {
      console.log('handleReject error:', error);
      Alert.alert('Lỗi', 'Đã có lỗi xảy ra');
    } finally{
      setLoading(false);
    }
  };

 /**
   * Format thời gian
   */  
  const getTimeAgo = () => {
    if(!request.requestedAt) return '';
    const now = new Date();
    const requestTime = new Date(request.requestedAt);
    const diffMs = now - requestTime;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    if (diffDays === 1) return 'Hôm qua';
    if (diffDays < 7) return `${diffDays} ngày trước`;
    return `${Math.floor(diffDays / 7)} tuần trước`;
  };

  return (
    <View style={styles.container}>
     {/* Top section: Avatar + Info + Time */}
     <TouchableOpacity
      style={styles.topSection}
      onPress={onPress}
      activeOpacity={0.7}
     >
      {/* Avatar */}
      <Avatar
        uri={request.image}
        size={hp(6.5)}
        rounded={theme.radius.md}
      />
      {/* User info */}
      <View style={styles.userInfo}>
        <Text style={styles.userName} numberOfLines={1}>
          {request.name}
        </Text>

        {/* Số lượng bạn bè chung (Mutual friends count)*/}
        { request.mutualFriendsCount > 0 && (
          <Text style={styles.mutualFriends}>
            {request.mutualFriendsCount} bạn chung
          </Text>
        )}

        {/* Time ago */}
        <Text style={styles.timeAgo}>{getTimeAgo()}</Text>
      </View>
     </TouchableOpacity>

     {/* Bottom section: Action buttons */}
     <View style={styles.actionButtons}>
      {/* Accept button */}
      <Button
        title = "Chấp nhận"
        onPress = {handleAccept}
        loading={loading}
        disabled={loading}
        buttonStyle={styles.acceptButton}
        textStyle={styles.acceptButtonText}
        hasShadow = {false}
      />
      {/* Reject button */}
      <Button
        title="Từ chối"
        onPress={handleReject}
        loading={false}
        disabled={loading}
        buttonStyle={styles.rejectButton}
        textStyle={styles.rejectButtonText}
        hasShadow={false}
      />
     </View>
    </View>
  );
};

export default FriendRequestCard

const styles = StyleSheet.create({
 container: {
    backgroundColor: 'white',
    marginBottom: 10,
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(4),
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    gap: 12,
  },
  topSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  userInfo: {
    flex: 1,
    gap: 3,
  },
  userName: {
    fontSize: hp(1.9),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  // department: {
  //   fontSize: hp(1.5),
  //   color: theme.colors.textLight,
  //   fontWeight: theme.fonts.medium,
  // },
  mutualFriends: {
    fontSize: hp(1.4),
    color: theme.colors.text,
    marginTop: 2,
  },
  timeAgo: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginTop: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  acceptButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    height: hp(4.5),
    borderRadius: theme.radius.md,
  },
  acceptButtonText: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: 'white',
  },
  rejectButton: {
    flex: 1,
    backgroundColor: theme.colors.gray,
    height: hp(4.5),
    borderRadius: theme.radius.md,
  },
  rejectButtonText: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
});