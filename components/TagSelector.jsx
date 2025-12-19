import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import Icon from '../assets/icons';
import { theme } from '../constants/theme';
import { hp, wp } from '../helpers/common';
import { getTags } from '../services/forumService';

const TagSelector = ({ 
  selectedTags, 
  onTagsChange, 
  facultyId = null,
  maxTags = 5 
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [allTags, setAllTags] = useState([]);
  const [filteredTags, setFilteredTags] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Load tags on mount or when faculty changes
  useEffect(() => {
    loadTags();
  }, [facultyId]);

  // Filter tags when search query changes
  useEffect(() => {
    if (searchQuery.length > 0) {
      filterTags();
      setShowDropdown(true);
    } else {
      setFilteredTags([]);
      setShowDropdown(false);
    }
  }, [searchQuery, allTags, selectedTags]);

  const loadTags = async () => {
    setLoading(true);
    const res = await getTags(facultyId);
    
    if (res.success) {
      setAllTags(res.data);
    }
    
    setLoading(false);
  };

  const filterTags = () => {
    const query = searchQuery.toLowerCase().trim();
    
    const filtered = allTags.filter(tag => {
      // Filter by search query
      const matchesQuery = tag.name.toLowerCase().includes(query);
      
      // Exclude already selected tags
      const notSelected = !selectedTags.some(selected => selected.id === tag.id);
      
      return matchesQuery && notSelected;
    });

    setFilteredTags(filtered);
  };

  const handleSelectTag = (tag) => {
    if (selectedTags.length >= maxTags) {
      alert(`Tối đa ${maxTags} tags`);
      return;
    }

    onTagsChange([...selectedTags, tag]);
    setSearchQuery(''); // Clear search
    setShowDropdown(false);
  };

  const handleRemoveTag = (tagId) => {
    onTagsChange(selectedTags.filter(tag => tag.id !== tagId));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Tags</Text>
      
      {/* Search input */}
      <View style={styles.inputContainer}>
        <Icon 
          name="search" 
          size={hp(2)} 
          color={theme.colors.textLight}
          strokeWidth={2}
        />
        <TextInput
          style={styles.input}
          placeholder={`Tìm tags... (tối đa ${maxTags})`}
          value={searchQuery}
          onChangeText={setSearchQuery}
          onFocus={() => {
            if (searchQuery) setShowDropdown(true);
          }}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {loading && <ActivityIndicator size="small" color={theme.colors.primary} />}
      </View>

      {/* Dropdown suggestions */}
      {showDropdown && filteredTags.length > 0 && (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.dropdownList}
            nestedScrollEnabled={true}
          >
            {filteredTags.map((item) => (
              <Pressable
                key={item.id.toString()}
                style={({ pressed }) => [
                  styles.dropdownItem,
                  { opacity: pressed ? 0.7 : 1 }
                ]}
                onPress={() => handleSelectTag(item)}
              >
                <View style={styles.tagInfo}>
                  <Text style={styles.tagName}>
                    {item.name}
                  </Text>
                  {item.description && (
                    <Text style={styles.tagDescription} numberOfLines={1}>
                      {item.description}
                    </Text>
                  )}
                </View>
                <View style={styles.tagMeta}>
                  <Text style={styles.tagCount}>
                    {item.question_count || 0}
                  </Text>
                  <Icon 
                    name="plus" 
                    size={hp(2)} 
                    color={item.color || theme.colors.primary}
                    strokeWidth={2.5}
                  />
                </View>
              </Pressable>
            ))}
            
            {/* Footer */}
            {filteredTags.length > 0 && (
              <Text style={styles.dropdownFooter}>
                {filteredTags.length} tags tìm thấy
              </Text>
            )}
          </ScrollView>
        </View>
      )}

      {/* No results */}
      {showDropdown && !loading && searchQuery && filteredTags.length === 0 && (
        <View style={styles.noResults}>
          <Text style={styles.noResultsText}>
            Không tìm thấy tag &quot;{searchQuery}&quot;
          </Text>
          <Text style={styles.noResultsHint}>
            Tags do Admin quản lý. Vui lòng chọn từ danh sách có sẵn.
          </Text>
        </View>
      )}

      {/* Selected tags */}
      {selectedTags.length > 0 && (
        <View style={styles.selectedContainer}>
          <Text style={styles.selectedLabel}>
            Tags đã chọn ({selectedTags.length}/{maxTags}):
          </Text>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tagsScroll}
          >
            {selectedTags.map((tag) => (
              <View 
                key={tag.id} 
                style={[
                  styles.selectedTag,
                  { backgroundColor: (tag.color || theme.colors.primary) + '15' }
                ]}
              >
                <Text 
                  style={[
                    styles.selectedTagText,
                    { color: tag.color || theme.colors.primary }
                  ]}
                >
                  {tag.name}
                </Text>
                <Pressable
                  onPress={() => handleRemoveTag(tag.id)}
                  hitSlop={8}
                  style={styles.removeButton}
                >
                  <Icon 
                    name="close" 
                    size={hp(1.6)} 
                    color={tag.color || theme.colors.primary}
                    strokeWidth={2.5}
                  />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Helper text */}
      <Text style={styles.helperText}>
        Chọn tags phù hợp để câu hỏi dễ được tìm thấy
      </Text>
    </View>
  );
};

export default TagSelector;

const styles = StyleSheet.create({
  container: {
    marginBottom: hp(2),
  },
  label: {
    fontSize: hp(1.8),
    fontWeight: theme.fonts.semibold,
    color: theme.colors.textDark,
    marginBottom: hp(1),
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: theme.colors.gray,
    borderRadius: theme.radius.xl,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    backgroundColor: 'white',
  },
  input: {
    flex: 1,
    fontSize: hp(1.7),
    color: theme.colors.textDark,
  },
  dropdown: {
    backgroundColor: 'white',
    borderRadius: theme.radius.xl,
    marginTop: 8,
    maxHeight: hp(30),
    borderWidth: 1,
    borderColor: theme.colors.gray,
    overflow: 'hidden',
    ...theme.shadows.md,
  },
  dropdownList: {
    paddingVertical: 4,
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.2),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray + '50',
  },
  tagInfo: {
    flex: 1,
    marginRight: wp(2),
  },
  tagName: {
    fontSize: hp(1.7),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
  },
  tagDescription: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginTop: 2,
  },
  tagMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tagCount: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    fontWeight: theme.fonts.medium,
  },
  dropdownFooter: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    textAlign: 'center',
    paddingVertical: hp(1),
  },
  noResults: {
    padding: wp(4),
    backgroundColor: theme.colors.gray + '50',
    borderRadius: theme.radius.xl,
    marginTop: 8,
    alignItems: 'center',
  },
  noResultsText: {
    fontSize: hp(1.6),
    color: theme.colors.text,
    textAlign: 'center',
    fontWeight: theme.fonts.medium,
  },
  noResultsHint: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    textAlign: 'center',
    marginTop: 6,
  },
  selectedContainer: {
    marginTop: hp(1.5),
  },
  selectedLabel: {
    fontSize: hp(1.6),
    fontWeight: theme.fonts.medium,
    color: theme.colors.textDark,
    marginBottom: 8,
  },
  tagsScroll: {
    gap: 8,
  },
  selectedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.7),
    borderRadius: theme.radius.lg,
  },
  selectedTagText: {
    fontSize: hp(1.5),
    fontWeight: theme.fonts.medium,
  },
  removeButton: {
    padding: 2,
  },
  helperText: {
    fontSize: hp(1.4),
    color: theme.colors.textLight,
    marginTop: hp(1),
  },
});