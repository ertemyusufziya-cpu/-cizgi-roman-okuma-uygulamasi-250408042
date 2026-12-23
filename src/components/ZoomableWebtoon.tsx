import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

export interface ZoomableWebtoonRef {
  toggleDoubleTapZoom: (tapX: number, tapY: number) => void;
  resetZoom: () => void;
}

interface ZoomableWebtoonProps {
  width: number;
  height: number;
  onZoomChange?: (isZoomed: boolean) => void;
  children: React.ReactNode;
}

const ZoomableWebtoon = forwardRef<ZoomableWebtoonRef, ZoomableWebtoonProps>(
  ({ width, height, onZoomChange, children }, ref) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const translateX = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(0)).current;

    const scaleRef = useRef(1);
    const offsetRef = useRef({ x: 0, y: 0 });
    const gestureStartOffsetRef = useRef({ x: 0, y: 0 });
    const gestureStartPosRef = useRef({ x: width / 2, y: height / 2 });
    const prevTouchCountRef = useRef(0);
    const initialPinchDistRef = useRef<number | null>(null);
    const initialPinchScaleRef = useRef(1);

    const onZoomChangeRef = useRef(onZoomChange);
    const sizeRef = useRef({ width, height });

    useEffect(() => {
      onZoomChangeRef.current = onZoomChange;
      sizeRef.current = { width, height };
    }, [onZoomChange, width, height]);

    const clampOffset = (x: number, y: number, scale: number) => {
      const safeX = Number.isFinite(x) ? x : 0;
      const safeY = Number.isFinite(y) ? y : 0;
      const maxX = Math.max(0, (sizeRef.current.width * (scale - 1)) / 2);
      const maxY = Math.max(0, (sizeRef.current.height * (scale - 1)) / 2);
      return {
        x: Math.min(Math.max(safeX, -maxX), maxX),
        y: Math.min(Math.max(safeY, -maxY), maxY),
      };
    };

    const resetZoom = () => {
      scaleRef.current = 1;
      offsetRef.current = { x: 0, y: 0 };
      onZoomChangeRef.current?.(false);
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
      ]).start();
    };

    const toggleDoubleTapZoom = (tapPageX: number, tapPageY: number) => {
      if (scaleRef.current > 1.05) {
        resetZoom();
        return;
      }

      const targetScale = 2.2;
      const safeX = Number.isFinite(tapPageX) ? tapPageX : sizeRef.current.width / 2;
      const safeY = Number.isFinite(tapPageY) ? tapPageY : sizeRef.current.height / 2;
      const focalX = safeX - sizeRef.current.width / 2;
      const focalY = safeY - sizeRef.current.height / 2;
      const clamped = clampOffset(
        -focalX * (targetScale - 1),
        -focalY * (targetScale - 1),
        targetScale,
      );

      scaleRef.current = targetScale;
      offsetRef.current = clamped;
      onZoomChangeRef.current?.(true);

      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: targetScale, useNativeDriver: true }),
        Animated.spring(translateX, { toValue: clamped.x, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: clamped.y, useNativeDriver: true }),
      ]).start();
    };

    useImperativeHandle(ref, () => ({
      toggleDoubleTapZoom,
      resetZoom,
    }));

    const panResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponderCapture: evt => evt.nativeEvent.touches.length >= 2,
        onMoveShouldSetPanResponderCapture: (evt, gestureState) =>
          evt.nativeEvent.touches.length >= 2 ||
          (scaleRef.current > 1.02 &&
            Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.2 &&
            Math.abs(gestureState.dx) > 8),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: evt => {
          const touches = evt.nativeEvent.touches;
          prevTouchCountRef.current = touches.length;

          if (touches.length === 2) {
            initialPinchDistRef.current = Math.max(
              Math.hypot(
                touches[0].pageX - touches[1].pageX,
                touches[0].pageY - touches[1].pageY,
              ),
              1,
            );
            initialPinchScaleRef.current = scaleRef.current;
            gestureStartPosRef.current = {
              x: (touches[0].pageX + touches[1].pageX) / 2,
              y: (touches[0].pageY + touches[1].pageY) / 2,
            };
            gestureStartOffsetRef.current = { ...offsetRef.current };
          } else if (touches.length === 1) {
            gestureStartPosRef.current = { x: touches[0].pageX, y: touches[0].pageY };
            gestureStartOffsetRef.current = { ...offsetRef.current };
          }
        },
        onPanResponderMove: evt => {
          const touches = evt.nativeEvent.touches;

          if (touches.length === 2) {
            const currentDist = Math.hypot(
              touches[0].pageX - touches[1].pageX,
              touches[0].pageY - touches[1].pageY,
            );
            const midX = (touches[0].pageX + touches[1].pageX) / 2;
            const midY = (touches[0].pageY + touches[1].pageY) / 2;

            if (prevTouchCountRef.current !== 2 || !initialPinchDistRef.current) {
              initialPinchDistRef.current = Math.max(currentDist, 1);
              initialPinchScaleRef.current = scaleRef.current;
              gestureStartPosRef.current = { x: midX, y: midY };
              gestureStartOffsetRef.current = { ...offsetRef.current };
            } else {
              const nextScale = Math.min(
                Math.max(initialPinchScaleRef.current * (currentDist / initialPinchDistRef.current), 1),
                3.5,
              );
              const scaleRatio = nextScale / initialPinchScaleRef.current;
              const centerX = sizeRef.current.width / 2;
              const centerY = sizeRef.current.height / 2;

              const startFocalX = gestureStartPosRef.current.x - centerX;
              const startFocalY = gestureStartPosRef.current.y - centerY;
              const currentFocalX = midX - centerX;
              const currentFocalY = midY - centerY;

              const targetX =
                currentFocalX - scaleRatio * (startFocalX - gestureStartOffsetRef.current.x);
              const targetY =
                currentFocalY - scaleRatio * (startFocalY - gestureStartOffsetRef.current.y);

              const clamped = clampOffset(targetX, targetY, nextScale);

              scaleRef.current = nextScale;
              offsetRef.current = clamped;
              scaleAnim.setValue(nextScale);
              translateX.setValue(clamped.x);
              translateY.setValue(clamped.y);
              onZoomChangeRef.current?.(nextScale > 1.02);
            }
          } else if (touches.length === 1 && scaleRef.current > 1.02) {
            if (prevTouchCountRef.current !== 1) {
              gestureStartPosRef.current = { x: touches[0].pageX, y: touches[0].pageY };
              gestureStartOffsetRef.current = { ...offsetRef.current };
            } else {
              const dx = touches[0].pageX - gestureStartPosRef.current.x;
              const dy = touches[0].pageY - gestureStartPosRef.current.y;
              const clamped = clampOffset(
                gestureStartOffsetRef.current.x + dx,
                gestureStartOffsetRef.current.y + dy,
                scaleRef.current,
              );
              offsetRef.current = clamped;
              translateX.setValue(clamped.x);
              translateY.setValue(clamped.y);
            }
          }

          prevTouchCountRef.current = touches.length;
        },
        onPanResponderRelease: () => {
          initialPinchDistRef.current = null;
          prevTouchCountRef.current = 0;

          if (scaleRef.current <= 1.04) {
            resetZoom();
          }
        },
        onPanResponderTerminate: () => {
          initialPinchDistRef.current = null;
          prevTouchCountRef.current = 0;
        },
      }),
    ).current;

    return (
      <View style={[styles.container, { width, height }]} {...panResponder.panHandlers}>
        <Animated.View
          style={{
            width,
            height,
            transform: [{ translateX }, { translateY }, { scale: scaleAnim }],
          }}
        >
          {children}
        </Animated.View>
      </View>
    );
  },
);

ZoomableWebtoon.displayName = 'ZoomableWebtoon';

export default ZoomableWebtoon;

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
});