import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { theme } from "../constants/theme";

const MentionText = ({ text, style, mentionedUsers = [] }) => {
  const router = useRouter();

  if (!text) return null;

  const mentionRegex = /@(\w+)/g;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = mentionRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({
        type: "text",
        content: text.substring(lastIndex, match.index),
      });
    }

    //Add mention
    const username = match[1];
    const user = mentionedUsers.find((u) => u.name === username);

    parts.push({
      type: "mention",
      content: `@${username}`,
      userId: user?.id,
    });

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({
      type: "text",
      content: text.substring(lastIndex),
    });
  }

  const handleMentionPress = (userId) => {
    if (!userId) return;

    router.push(`/userProfile?userId=${userId}`);
  };

  return (
    <Text style={[styles.text, style]}>
      {parts.map((part, index) => {
        if (part.type === "mention") {
          return (
            <Text
              key={index}
              style={styles.mention}
              onPress={() => handleMentionPress(part.userId)}
            >
              {part.content}
            </Text>
          );
        }
        return <Text key={index}>{part.content}</Text>;
      })}
    </Text>
  );
};

export default MentionText;

const styles = StyleSheet.create({
  text: {
    color: "#222",
    fontSize: 14,
    lineHeight: 20,
  },
  mention: {
    color: theme.colors.primary,
    fontWeight: "600",
  },
});
