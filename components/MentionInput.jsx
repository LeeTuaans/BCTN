import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { theme } from "../constants/theme";
import { hp } from "../helpers/common";
import { searchFriendsForMention } from "../services/mentionService";
import Avatar from "./Avatar";

const ZWSP = "\u200b";
const MentionInput = ({
  value,
  onChangeText,
  placeholder = "Viết bình luận...",
  style,
  inputStyle,
  userId,
  initialMention = "",
}) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [mentionQuery, setMentionQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (initialMention && value === "") {
      onChangeText(initialMention);
    }
  }, [initialMention]);

  // const handleTextChange = async (text) => {
  //   onChangeText(text);

  //   const lastAtIndex = text.lastIndexOf("@");

  //   if (lastAtIndex === -1) {
  //     setShowSuggestions(false);
  //     return;
  //   }

  //   const textAfterAt = text.substring(lastAtIndex + 1);

  //   const mentionMatch = textAfterAt.match(
  //     /^([\w\u00C0-\u024F\u1E00-\u1EFF ]*)$/ 
  //   );

  //   if (!mentionMatch) {
  //     setShowSuggestions(false);
  //     return;
  //   }

  //   const query = mentionMatch[1].trim();
  //   setMentionQuery(query);

  //   if (query.length >= 0) {
  //     setShowSuggestions(true);

  //     const res = await searchFriendsForMention(query, userId);
  //     if (res.success) {
  //       setSuggestions(res.data || []);
  //     }
  //   } else {
  //     setShowSuggestions(false);
  //   }
  // };

  const handleTextChange = async (text) => {
    onChangeText(text);

    // 1. Không có @ → tắt suggestion
    const lastAtIndex = text.lastIndexOf("@");
    if (lastAtIndex === -1) {
      setShowSuggestions(false);
      setSuggestions([]);
      return;
    }

    // 2. Lấy phần sau dấu @ (đến hết string)
    const textAfterAt = text.substring(lastAtIndex + 1);

    // Cho phép chữ, số, tiếng Việt có dấu và khoảng trắng
    const mentionMatch = textAfterAt.match(
      /^([\w\u00C0-\u024F\u1E00-\u1EFF ]*)$/
    );

    // Nếu sau @ xuất hiện ký tự lạ ( dấu chấm câu, xuống dòng... ) → coi như kết thúc mention
    if (!mentionMatch) {
      setShowSuggestions(false);
      setSuggestions([]);
      return;
    }

    // Query là phần đang gõ sau @, bỏ khoảng trắng dư ở hai đầu
    const query = mentionMatch[1].trim(); // ví dụ "@N" -> "N", "@Nhiii" -> "Nhiii", "@Lê Ho" -> "Lê Ho"

    // 3. Luôn hiển thị suggestion khi đang trong context @...
    setShowSuggestions(true);

    // Gọi API search
    if (!userId) {
      setSuggestions([]);
      return;
    }

    // setLoading(true);
    const res = await searchFriendsForMention(query, userId);
    // setLoading(false);

    if (res.success) {
      setSuggestions(res.data || []);
    } else {
      setSuggestions([]);
    }
  };


  const handleSelectMention = (user) => {
    const lastAtIndex = value.lastIndexOf("@");
    if (lastAtIndex === -1) return;

    const textBeforeAt = value.substring(0, lastAtIndex);

    // Phần sau dấu @ đang gõ dở (ví dụ "@lehoa")
    const textAfterAt = value.substring(lastAtIndex + 1);

    // Xoá đoạn query đang gõ dở sau @, giữ lại phần còn lại (dấu cách, text phía sau…)
    const cleanedAfter = textAfterAt.replace(
      /^([\w\u00C0-\u024F\u1E00-\u1EFF]*)/,
      ""
    );

    // Chèn tên đầy đủ + ZWSP để đánh dấu kết thúc mention
    // Nếu sau đó không bắt đầu bằng khoảng trắng thì tự thêm 1 space
    const newText = `${textBeforeAt}@${user.name}${ZWSP}${
      cleanedAfter.startsWith(" ") ? "" : " "
    }${cleanedAfter}`;

    onChangeText(newText);
    setShowSuggestions(false);
    setSuggestions([]);

    inputRef.current?.focus();
  };

  return (
    <View style={[styles.container, style]}>
      <TextInput
        ref={inputRef}
        style={[styles.input, inputStyle]}
        value={value}
        onChangeText={handleTextChange}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textLight}
        multiline
      />

      {showSuggestions && suggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled={true}
          >
            {suggestions.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.suggestionItem}
                onPress={() => handleSelectMention(item)}
              >
                <Avatar uri={item.image} style={styles.avatar} />
                <Text style={styles.suggestionName}>{item.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

export default MentionInput;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: "relative",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: hp(1.6),
    backgroundColor: "white",
    minHeight: hp(4),
    maxHeight: hp(12),
  },
  suggestionsContainer: {
    position: "absolute",
    bottom: "100%",
    left: 0,
    right: 0,
    maxHeight: 200,
    backgroundColor: "white",
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
    marginBottom: 8,
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
  },
  suggestionName: {
    fontSize: 14,
    fontWeight: "500",
    color: theme.colors.textDark,
  },
});
