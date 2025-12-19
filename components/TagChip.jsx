/**
 * TAG CHIP COMPONENT
 * 
 * Hiển thị tag có thể click để filter
 */

import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';

const TagChip = ({ 
  tag, 
  count = null,
  onPress = null,
  showHash = true,
  selected = false,
  size = 'medium' // 'small', 'medium', 'large'
}) => {
  const handlePress = () => {
    if (onPress) {
      onPress(tag);
    } else {
      // Default: Navigate to tag filter screen
      router.push(`/tagQuestions?tag=${encodeURIComponent(tag)}`);
    }
  };

  // Sizes
  const sizes = {
    small: {
      paddingHorizontal: wp(2),
      paddingVertical: hp(0.4),
      fontSize: hp(1.3),
    },
    medium: {
      paddingHorizontal: wp(2.5),
      paddingVertical: hp(0.6),
      fontSize: hp(1.5),
    },
    large: {
      paddingHorizontal: wp(3),
      paddingVertical: hp(0.8),
      fontSize: hp(1.7),
    },
  };

  const currentSize = sizes[size];

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected 
            ? theme.colors.primary
            : theme.colors.dark + '08',
          paddingHorizontal: currentSize.paddingHorizontal,
          paddingVertical: currentSize.paddingVertical,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          {
            color: selected ? 'white' : theme.colors.text,
            fontSize: currentSize.fontSize,
            fontWeight: selected ? theme.fonts.semibold : theme.fonts.medium,
          },
        ]}
        numberOfLines={1}
      >
        {showHash && '#'}{tag}
      </Text>
      
      {count !== null && (
        <Text
          style={[
            styles.countText,
            {
              color: selected ? 'white' : theme.colors.textLight,
              fontSize: currentSize.fontSize - 1,
            },
          ]}
        >
          {count}
        </Text>
      )}
    </Pressable>
  );
};

export default TagChip;

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: theme.radius.sm,
    alignSelf: 'flex-start',
  },
  chipText: {
    letterSpacing: 0.2,
  },
  countText: {
    fontWeight: theme.fonts.bold,
  },
});