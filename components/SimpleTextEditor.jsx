  import React, { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { theme } from '../constants/theme';

  // const SimpleTextEditor = ({
  //   onChange
  // }) => {
  //   const [text, setText] = useState('');

  //   const handleChange = (value) => {
  //     setText(value);
  //     onChange(`<div>${value}</div>`);
  //   };

  //   return (
  //     <View style={styles.container}>
  //       <TextInput
  //         style={styles.input}
  //         placeholder="What's on your mind?"
  //         placeholderTextColor={theme.colors.textLight}
  //         multiline
  //         value={text}
  //         onChangeText={handleChange}
  //         textAlignVertical="top"
  //       />
  //     </View>
  //   )
  // }
  const stripHtml = (html) => {
    if (!html) return '';
    return String(html).replace(/<\/?[^>]+(>|$)/g, '');
  };
  
  const SimpleTextEditor = forwardRef(({ onChange, initialContent = '', value }, ref) => {
    const isControlled = value !== undefined;
    const [internalText, setInternalText] = useState(() => stripHtml(initialContent));
  
    // update internal state only when uncontrolled OR when initialContent changes before user types
    useEffect(() => {
      if (!isControlled) {
        setInternalText(stripHtml(initialContent));
      }
    }, [initialContent, isControlled]);
  
    // if controlled, mirror value to internalText for rendering
    useEffect(() => {
      if (isControlled) {
        setInternalText(stripHtml(value));
      }
    }, [value, isControlled]);
  
    useImperativeHandle(ref, () => ({
      // When parent calls setContentHTML, propagate to onChange (if controlled) or set internal state
      setContentHTML: (html) => {
        const plain = stripHtml(html);
        if (isControlled) {
          onChange?.(`<div>${plain}</div>`);
        } else {
          setInternalText(plain);
          onChange?.(`<div>${plain}</div>`);
        }
      },
    }), [isControlled, onChange]);
  
    const handleChange = (text) => {
      if (!isControlled) setInternalText(text);
      onChange?.(`<div>${text}</div>`);
    };
  
    return (
      <View style={styles.container}>
        <TextInput
          style={styles.input}
          placeholder="What's on your mind?"
          placeholderTextColor={theme.colors.textLight}
          multiline
          value={internalText}
          onChangeText={handleChange}
          textAlignVertical="top"
        />
      </View>
    );
  });
  
  SimpleTextEditor.displayName = 'SimpleTextEditor';

  export default SimpleTextEditor

  const styles = StyleSheet.create({
    container: {
      backgroundColor: theme.colors.background,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    input: {
      backgroundColor: 'white',
      borderRadius: 16,
      padding: 14,
      fontSize: 16,
      minHeight: 140,
      maxHeight: 250,
      color: theme.colors.textDark,
      shadowColor: '#000',
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 2,
    },
  })
