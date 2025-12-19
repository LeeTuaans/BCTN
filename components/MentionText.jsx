import { useRouter } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { theme } from "../constants/theme";

const MentionText = ({ text, style, mentionedUsers = [] }) => {
  const router = useRouter();

  if (!text) return null;

  const mentionRegex =
  /@([^@\u200b]+)\u200b|@([\w\u00C0-\u024F\u1E00-\u1EFF]+)/g;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = mentionRegex.exec(text)) !== null) {
  if (match.index > lastIndex) {
    // Đoạn text thường, bỏ mọi ZWSP cho sạch
    const plainText = text
      .substring(lastIndex, match.index)
      .replace(/\u200b/g, "");
    if (plainText) {
      parts.push({
        type: "text",
        content: plainText,
      });
    }
  }

    // match[1] = style mới (tới ZWSP), match[2] = style cũ (1 từ)
  const username = (match[1] || match[2] || "").trim();
  const user = mentionedUsers.find((u) => u.name === username);

    parts.push({
      type: "mention",
      content: `@${username}`,
      userId: user?.id,
    });

    // lastIndex nhảy tới cuối match (bao gồm @Tên + ZWSP nếu có)
    lastIndex = mentionRegex.lastIndex;
  }

  if (lastIndex < text.length) {
  const plainText = text.substring(lastIndex).replace(/\u200b/g, "");
  if (plainText) {
    parts.push({
      type: "text",
      content: plainText,
    });
    }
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
    // textDecorationLine: "underline",
  },
});
