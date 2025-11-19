import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import Avatar from './Avatar';

const TypingIndicator = ({ userName, userImage, showAvatar = true }) => {
  // Animation values for 3 dots
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Animated sequence for bouncing dots
    const animateDot = (dotValue, delay) => {
      return Animated.sequence([
        Animated.delay(delay),
        Animated.timing(dotValue, {
          toValue: -8,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(dotValue, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]);
    };

    // Loop animation
    const animation = Animated.loop(
      Animated.parallel([
        animateDot(dot1, 0),
        animateDot(dot2, 150),
        animateDot(dot3, 300),
      ])
    );

    animation.start();

    return () => animation.stop();
  }, []);
  
  return (
    <View style={styles.container}>
      {/* Avatar */}
      {showAvatar && (
        <View style={styles.avatarWrapper}>
          <Avatar uri={userImage} size={hp(3.5)} style={styles.avatar} />
        </View>
      )}

      {/* Typing bubble */}
      <View style={styles.bubble}>
        {/* User name (optional) */}
        {userName && (
          <Text style={styles.userName} numberOfLines={1}>
            {userName}
          </Text>
        )}

        {/* Animated dots */}
        <View style={styles.dotsContainer}>
          <Animated.View
            style={[styles.dot, { transform: [{ translateY: dot1 }] }]}
          />
          <Animated.View
            style={[styles.dot, { transform: [{ translateY: dot2 }] }]}
          />
          <Animated.View
            style={[styles.dot, { transform: [{ translateY: dot3 }] }]}
          />
        </View>
      </View>
    </View>
  )
}

export default TypingIndicator

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
    paddingHorizontal: wp(4),
  },
  avatarWrapper: {
    marginRight: wp(2),
    marginBottom: 4,
  },
  avatar: {
    opacity: 0.8,
  },
  bubble: {
    backgroundColor: theme.colors.gray + '60',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    minWidth: 60,
  },
  userName: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginBottom: 2,
    fontWeight: theme.fonts.medium,
  },
  dotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 20,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.textLight,
  },
})