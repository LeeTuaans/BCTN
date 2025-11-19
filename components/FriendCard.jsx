import React, { useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "../assets/icons";
import { theme } from "../constants/theme";
import { hp, wp } from "../helpers/common";
import { unfriend } from "../services/friendService";
import Avatar from "./Avatar";

const FriendCard = ({
  friend,
  currentUserId,
  onPress = () => {},
  onUnfriend = () => {},
  showMenu = true,
  showUnfriendButton = true,
}) => {
  const [showOptions, setShowOptions] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!friend) return null;

  /**
   * Xử lý unfriend
   */
  const handleUnfriend = async () => {
    if (!friend.id || !currentUserId) {
      Alert.alert("Lỗi", "Thiếu thông tin");
      return;
    }

    Alert.alert(
      "Xác nhận",
      `Bạn có chắc chắn muốn hủy kết bạn với ${friend.name} ?`,
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: "Hủy kết bạn",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            setShowOptions(false);

            try {
              const res = await unfriend(currentUserId, friend.id);

              if (res.success) {
                Alert.alert("Thành công", res.msg || "Đã hủy kết bạn");
                onUnfriend(friend); // Callback để parent refresh data
              } else {
                Alert.alert("Lỗi", res.msg || "Không thể hủy kết bạn");
              }
            } catch (error) {
              console.log("handleUnfriend error:", error);
              Alert.alert("Lỗi", "Đã có lỗi xảy ra");
            } finally{
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  /**
   * Toggle menu options
   */
  const toggleOptions = () => {
    setShowOptions(!showOptions);
  };

  /**
   * Format thời gian "Bạn bè từ X"
   */
  const getFriendSinceText = () => {
    if(!friend.friendSince) return '';

    const friendDate = new Date(friend.friendSince);
    const now = new Date();
    const diffMs = now - friendDate;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffMonths = Math.floor(diffDays / 30);
    const diffYears = Math.floor(diffDays / 365);

    if (diffDays < 7) return 'Mới kết bạn';
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} tuần`;
    if (diffMonths < 12) return `${diffMonths} tháng`;
    return `${diffYears} năm`;
  }

  return (
    <View style={styles.container}>
      {/* Main card content - Click anywhere to go to profile */}
      <TouchableOpacity
        style={styles.content}
        onPress={onPress}
        activeOpacity={0.7}
        disabled={loading}
      >
        {/* Avatar */}
        <Avatar
          uri={friend.image}
          size={hp(6)}
          rounded={theme.radius.md}
        />
        {/* User info */}
        <View style={styles.userInfo}>
          <Text style={styles.userName} numberOfLines={1}>
            {friend.name}
          </Text>

          {/* friend since */}
          { friend.friendSince && (
            <Text style={styles.friendSince} numberOfLines={1} >
              Bạn bè • {getFriendSinceText()}
            </Text>
          )}

          {/*  Mutual friends count (nếu có)  */}
          { friend.mutualFriendsCount > 0 && (
            <Text style={styles.mutualFriends}>
              {friend.mutualFriendsCount} bạn chung
            </Text>
          )}
        </View>
        
        {/* Menu button - Stop propagation to prevent triggering card onPress */}
        { showMenu && (
          <TouchableOpacity
            style={styles.menuButton}
            onPress={(e) => {
              e?.stopPropagation?.();
              toggleOptions();
            }}
            disabled={loading}
          >
            <Icon
              name="threeDotsHorizontal"
              size={hp(2.5)} 
              strokeWidth={3}
              color={theme.colors.text} 
            />
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      {/* Options menu */}
      { showOptions && (
        <View style={styles.optionsMenu}>
          <TouchableOpacity
            style={styles.optionItem}
            onPress={handleUnfriend}
            disabled={loading}
          >
            <Icon
              name='delete'
              size={hp(2)}
              color={theme.colors.rose}
            />
            <Text style={[styles.optionText, styles.unfriendText]}>
              Hủy kết bạn
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

export default FriendCard;

const styles = StyleSheet.create({
  container: {
      backgroundColor: 'white',
      marginBottom: 1,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.gray,
    },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(1.2),
    paddingHorizontal: wp(4),
    gap: 12,
  },
  userInfo: {
    flex: 1,
    gap: 3,
  },
  userName: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
  },
  friendSince: {
    fontSize: hp(1.5),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.medium,
  },
  mutualFriends: {
    fontSize: hp(1.4),
    color: theme.colors.text,
  },
  menuButton: {
    padding: hp(0.5),
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionsMenu: {
    backgroundColor: '#f8f9fa',
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray,
    paddingVertical: hp(0.5),
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(1.2),
    paddingHorizontal: wp(4),
    gap: 10,
  },
  optionText: {
    fontSize: hp(1.6),
    color: theme.colors.textDark,
    fontWeight: theme.fonts.medium,
  },
  unfriendText: {
    color: theme.colors.rose,
  },
});
