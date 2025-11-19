import React, { useEffect, useRef, useState } from "react";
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

  const handleTextChange = async (text) => {
    onChangeText(text);

    const lastAtIndex = text.lastIndexOf("@");

    if (lastAtIndex === -1) {
      setShowSuggestions(false);
      return;
    }

    const textAfterAt = text.substring(lastAtIndex + 1);

    const mentionMatch = textAfterAt.match(/^(\w*)$/);

    if (!mentionMatch) {
      setShowSuggestions(false);
      return;
    }

    const query = mentionMatch[1];
    setMentionQuery(query);

    if (query.length >= 0) {
      setShowSuggestions(true);

      const res = await searchFriendsForMention(query, userId);
      if (res.success) {
        setSuggestions(res.data || []);
      }
    } else {
      setShowSuggestions(false);
    }
  };

  const handleSelectMention = (user) => {
    const lastAtIndex = value.lastIndexOf("@");
    const textBeforeAt = value.substring(0, lastAtIndex);
    const newText = `${textBeforeAt}@${user.name}`;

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
