import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp } from '../helpers/common';

const VoteButtons = ({
  netScore = 0, 
  userVote = 0, // 0 = no vote, 1 = upvote, -1 = downvote
  onUpvote, 
  onDownvote,
  size = 'medium', // 'small', 'medium', 'large'
}) => {
  const isUpvoted = userVote === 1;
  const isDownvoted = userVote === -1;

  const sizeConfig = {
    small: {
      button: hp(3),
      icon: hp(1.6),
      score: hp(1.6),
    },
    medium: {
      button: hp(4),
      icon: hp(2),
      score: hp(2),
    },
    large: {
      button: hp(5),
      icon: hp(2.5),
      score: hp(2.5),
    },
  };

  const config = sizeConfig[size] || sizeConfig.medium;


  return (
    <View style={styles.container}>
      {/* Upvote */}
      <Pressable
        style={[
          styles.button,
          { width: config.button, height: config.button },
          isUpvoted && styles.buttonUpvoted,
        ]}
        onPress={onUpvote}
      >
        <Icon
          name="arrowUp" 
          size={config.icon} 
          color={isUpvoted ? theme.colors.primary : theme.colors.textLight}
          strokeWidth={2.5}
        />
      </Pressable>

      {/* Score */}
      <Text
        style={[
          styles.score,
          { fontSize: config.score },
          netScore > 0 && styles.scorePositive,
          netScore < 0 && styles.scoreNegative,
        ]}
      >
        {netScore}
      </Text>

      {/* Downvote */}
      <Pressable
        style={[
          styles.button,
          { width: config.button, height: config.button },
          isDownvoted && styles.buttonDownvoted,
        ]}
        onPress={onDownvote}
      >
        <Icon 
          name="arrowDown" 
          size={config.icon} 
          color={isDownvoted ? theme.colors.rose : theme.colors.textLight}
          strokeWidth={2.5}
        />
      </Pressable>
    </View>
  );
};

export default VoteButtons

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 4,
  },
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.gray,
  },
  buttonUpvoted: {
    backgroundColor: theme.colors.primary + '20',
  },
  buttonDownvoted: {
    backgroundColor: theme.colors.rose + '20',
  },
  score: {
    fontWeight: theme.fonts.bold,
    color: theme.colors.text,
  },
  scorePositive: {
    color: theme.colors.primary,
  },
  scoreNegative: {
    color: theme.colors.rose,
  },
})