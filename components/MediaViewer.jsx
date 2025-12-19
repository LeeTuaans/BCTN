import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming
} from 'react-native-reanimated';
import Icon from '../assets/icons';
import { hp } from '../helpers/common';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * MediaViewer - Fullscreen viewer for images and videos
 * @param {boolean} visible - Show/hide modal
 * @param {string} mediaUri - URI of the media
 * @param {string} mediaType - 'image' or 'video'
 * @param {function} onClose - Callback when closing
 */
const MediaViewer = ({ visible, mediaUri, mediaType = 'image', onClose }) => {
  const [isLoading, setIsLoading] = useState(true);

  // Video player using expo-video (same as PostCard)
  const player = useVideoPlayer(
    mediaType === 'video' && visible ? { uri: mediaUri } : null,
    (player) => {
      if (player) {
        player.loop = false;
      }
    }
  );

  // Ghi chú: VideoView + useVideoPlayer tự giải phóng khi unmount, không cần gọi pause/replace thủ công để tránh lỗi khi player đã bị release.

  // Reset loading when modal opens & auto-play video
  useEffect(() => {
    if (visible) {
      setIsLoading(true);
      // Auto-play video when modal opens
      if (mediaType === 'video' && player) {
        // Give a small delay to ensure player is ready
        const timer = setTimeout(() => {
          player.play();
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [visible, mediaType, player]);

  // Animated values for image
  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedScale = useSharedValue(1);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  // Reset all values
  const resetValues = useCallback(() => {
    'worklet';
    scale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedScale.value = 1;
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
  }, [scale, translateX, translateY, savedScale, savedTranslateX, savedTranslateY]);

  const handleResetAndClose = () => {
    setIsLoading(true);
    if (player) {
      player.pause();
    }
    resetValues();
    onClose();
  };

  // Pinch gesture (zoom) - only for images
  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      if (mediaType === 'image') {
        scale.value = savedScale.value * e.scale;
      }
    })
    .onEnd(() => {
      if (mediaType === 'image') {
        if (scale.value < 1) {
          scale.value = withSpring(1);
        } else if (scale.value > 3) {
          scale.value = withSpring(3);
        }
        savedScale.value = scale.value;
      }
    });

  // Pan gesture (drag)
  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      if (mediaType === 'image') {
        translateX.value = savedTranslateX.value + e.translationX;
        translateY.value = savedTranslateY.value + e.translationY;
      } else {
        // Video: only allow vertical pan for dismiss
        translateY.value = savedTranslateY.value + e.translationY;
      }
    })
    .onEnd(() => {
      // Swipe down to dismiss
      if (translateY.value > 100 && scale.value === 1) {
        resetValues();
      } else {
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      }
    });

  // Double tap gesture (zoom in/out) - only for images
  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (mediaType === 'image') {
        if (scale.value > 1) {
          scale.value = withSpring(1);
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
          savedScale.value = 1;
          savedTranslateX.value = 0;
          savedTranslateY.value = 0;
        } else {
          scale.value = withSpring(2);
          savedScale.value = 2;
        }
      }
    });

  // Compose gestures
  const composedGesture = Gesture.Simultaneous(
    doubleTapGesture,
    Gesture.Simultaneous(pinchGesture, panGesture)
  );

  // Animated styles
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const backgroundStyle = useAnimatedStyle(() => ({
    opacity: withTiming(translateY.value > 50 ? 0.5 : 1, { duration: 200 }),
  }));

  const handleClose = () => {
    handleResetAndClose();
  };

  if (!visible || !mediaUri) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[styles.container, backgroundStyle]}>
          {/* Close button */}
          <View style={styles.header}>
            <Pressable style={styles.closeButton} onPress={handleClose}>
              <Icon name="close" size={hp(3)} color="white" strokeWidth={2} />
            </Pressable>
          </View>

          {/* Loading indicator */}
          {isLoading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="white" />
            </View>
          )}

          {mediaType === 'image' ? (
            // Image viewer with gestures
            <GestureDetector gesture={composedGesture}>
              <Animated.View style={[styles.mediaContainer, animatedStyle]}>
                <Image
                  source={{ uri: mediaUri }}
                  style={styles.image}
                  contentFit="contain"
                  transition={200}
                  onLoadEnd={() => setIsLoading(false)}
                />
              </Animated.View>
            </GestureDetector>
          ) : (
            // Video viewer using expo-video (same as PostCard)
            <GestureDetector gesture={panGesture}>
              <Animated.View style={[styles.mediaContainer, animatedStyle]}>
                <VideoView
                  style={styles.video}
                  player={player}
                  allowsFullscreen
                  allowsPictureInPicture
                  nativeControls
                  contentFit="contain"
                  onReadyForDisplay={() => setIsLoading(false)}
                />
              </Animated.View>
            </GestureDetector>
          )}

          {/* Hint text */}
          <View style={styles.hintContainer}>
            <Animated.Text style={[styles.hintText, backgroundStyle]}>
              {mediaType === 'image'
                ? 'Pinch to zoom • Double tap • Swipe down to close'
                : 'Swipe down to close'}
            </Animated.Text>
          </View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
};

export default MediaViewer;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingTop: hp(6),
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  closeButton: {
    width: hp(5),
    height: hp(5),
    borderRadius: hp(2.5),
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  mediaContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  video: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.7,
  },
  hintContainer: {
    position: 'absolute',
    bottom: hp(4),
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  hintText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: hp(1.4),
    textAlign: 'center',
  },
});
