import React, { useRef } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, View } from 'react-native';

interface ZoomablePageProps {
  imageUrl: string;
  width: number;
  height: number;
  onSingleTap: () => void;
  referer?: string;
}

export default function ZoomablePage({
  imageUrl,
  width,
  height,
  onSingleTap,
  referer = 'https://chapmanganato.to/',
}: ZoomablePageProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;

  const scaleRef = useRef(1);
  const lastOffset = useRef({ x: 0, y: 0 });
  const initialPinchDist = useRef<number | null>(null);
  const initialScale = useRef(1);
  const lastTapRef = useRef<number>(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetZoom = () => {
    scaleRef.current = 1;
    lastOffset.current = { x: 0, y: 0 };
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  };

  const handleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      if (scaleRef.current > 1.05) {
        resetZoom();
      } else {
        scaleRef.current = 2.2;
        Animated.spring(scaleAnim, { toValue: 2.2, useNativeDriver: true }).start();
      }
    } else {
      tapTimerRef.current = setTimeout(() => {
        onSingleTap();
      }, 260);
    }
    lastTapRef.current = now;
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: evt => evt.nativeEvent.touches.length === 2,
      onMoveShouldSetPanResponder: evt =>
        evt.nativeEvent.touches.length === 2 || scaleRef.current > 1.02,
      onPanResponderGrant: evt => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) {
          initialPinchDist.current = Math.hypot(
            touches[0].pageX - touches[1].pageX,
            touches[0].pageY - touches[1].pageY,
          );
          initialScale.current = scaleRef.current;
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2 && initialPinchDist.current) {
          const currentDist = Math.hypot(
            touches[0].pageX - touches[1].pageX,
            touches[0].pageY - touches[1].pageY,
          );
          const nextScale = Math.min(
            Math.max(initialScale.current * (currentDist / initialPinchDist.current), 1),
            4,
          );
          scaleRef.current = nextScale;
          scaleAnim.setValue(nextScale);
        } else if (touches.length === 1 && scaleRef.current > 1.02) {
          translateX.setValue(lastOffset.current.x + gestureState.dx);
          translateY.setValue(lastOffset.current.y + gestureState.dy);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        initialPinchDist.current = null;
        if (scaleRef.current <= 1.02) {
          resetZoom();
        } else {
          lastOffset.current = {
            x: lastOffset.current.x + gestureState.dx,
            y: lastOffset.current.y + gestureState.dy,
          };
        }
      },
    }),
  ).current;

  const imageSource = imageUrl.startsWith('http')
    ? { uri: imageUrl, headers: { Referer: referer } }
    : { uri: imageUrl };

  return (
    <View style={[styles.container, { width, height }]} {...panResponder.panHandlers}>
      <Pressable onPress={handleTap} style={{ width, height }}>
        <Animated.View
          style={{
            width,
            height,
            transform: [{ translateX }, { translateY }, { scale: scaleAnim }],
          }}
        >
          <Image source={imageSource} style={{ width, height }} resizeMode="contain" />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
});