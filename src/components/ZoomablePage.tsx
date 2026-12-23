import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageURISource,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

interface ZoomablePageProps {
  imageUrl: string;
  width: number;
  height: number;
  onSingleTap: () => void;
  onZoomChange?: (isZoomed: boolean) => void;
}

function buildImageSource(url: string): ImageURISource {
  if (!url || !url.startsWith('http')) {
    return { uri: url };
  }
  if (url.includes('mangadex')) {
    return {
      uri: url,
      headers: {
        Referer: 'https://mangadex.org/',
        'User-Agent': 'MangaComicReader/1.0',
      },
    };
  }
  return {
    uri: url,
    headers: {
      Referer: 'https://chapmanganato.to/',
    },
  };
}

export default function ZoomablePage({
  imageUrl,
  width,
  height,
  onSingleTap,
  onZoomChange,
}: ZoomablePageProps) {
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const activeKey = `${imageUrl}::${retryCount}`;
  const isLoading = Boolean(imageUrl) && loadedKey !== activeKey && errorKey !== activeKey;
  const hasError = Boolean(imageUrl) && errorKey === activeKey;

  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [translateX] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(0));

  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const gestureStartOffsetRef = useRef({ x: 0, y: 0 });
  const gestureStartPosRef = useRef({ x: 0, y: 0 });
  const prevTouchCountRef = useRef(0);
  const initialPinchDistRef = useRef<number | null>(null);
  const initialPinchScaleRef = useRef(1);
  const lastTapRef = useRef<number>(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onSingleTapRef = useRef(onSingleTap);
  const onZoomChangeRef = useRef(onZoomChange);
  const sizeRef = useRef({ width, height });

  useEffect(() => {
    onSingleTapRef.current = onSingleTap;
    onZoomChangeRef.current = onZoomChange;
    sizeRef.current = { width, height };
  }, [onSingleTap, onZoomChange, width, height]);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
      }
    };
  }, []);

  const clampOffset = useCallback((x: number, y: number, scale: number) => {
    const maxX = Math.max(0, (sizeRef.current.width * (scale - 1)) / 2);
    const maxY = Math.max(0, (sizeRef.current.height * (scale - 1)) / 2);
    return {
      x: Math.min(Math.max(x, -maxX), maxX),
      y: Math.min(Math.max(y, -maxY), maxY),
    };
  }, []);

  const resetZoom = useCallback(() => {
    scaleRef.current = 1;
    offsetRef.current = { x: 0, y: 0 };
    onZoomChangeRef.current?.(false);
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  }, [scaleAnim, translateX, translateY]);

  const handleTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      if (scaleRef.current > 1.05) {
        resetZoom();
      } else {
        const targetScale = 2.5;
        scaleRef.current = targetScale;
        onZoomChangeRef.current?.(true);
        Animated.spring(scaleAnim, { toValue: targetScale, useNativeDriver: true }).start();
      }
    } else {
      tapTimerRef.current = setTimeout(() => {
        onSingleTapRef.current();
      }, 260);
    }
    lastTapRef.current = now;
  }, [resetZoom, scaleAnim]);

  const [panResponder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: evt => evt.nativeEvent.touches.length >= 2,
      onStartShouldSetPanResponder: evt => evt.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponderCapture: (evt, gestureState) =>
        evt.nativeEvent.touches.length >= 2 ||
        (scaleRef.current > 1.02 &&
          (Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4)),
      onMoveShouldSetPanResponder: (evt, gestureState) =>
        evt.nativeEvent.touches.length >= 2 ||
        (scaleRef.current > 1.02 &&
          (Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4)),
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
          if (prevTouchCountRef.current !== 2 || !initialPinchDistRef.current) {
            initialPinchDistRef.current = Math.max(currentDist, 1);
            initialPinchScaleRef.current = scaleRef.current;
          } else {
            const nextScale = Math.min(
              Math.max(initialPinchScaleRef.current * (currentDist / initialPinchDistRef.current), 1),
              4,
            );
            scaleRef.current = nextScale;
            scaleAnim.setValue(nextScale);

            const clamped = clampOffset(offsetRef.current.x, offsetRef.current.y, nextScale);
            offsetRef.current = clamped;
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
  );

  const pageDimensions = useMemo(() => ({ width, height }), [width, height]);
  const imageSource = useMemo(() => buildImageSource(imageUrl), [imageUrl]);

  return (
    <View style={[styles.container, pageDimensions]} {...panResponder.panHandlers}>
      <Pressable onPress={handleTap} android_disableSound style={pageDimensions}>
        <Animated.View
          style={[
            styles.animatedBox,
            pageDimensions,
            {
              transform: [{ translateX }, { translateY }, { scale: scaleAnim }],
            },
          ]}
        >
          <Image
            key={activeKey}
            source={imageSource}
            style={styles.image}
            resizeMode="contain"
            onLoad={() => setLoadedKey(activeKey)}
            onError={() => setErrorKey(activeKey)}
          />
          {isLoading && (
            <View style={styles.overlay}>
              <ActivityIndicator size="large" color="#3B82F6" />
            </View>
          )}
          {hasError && !isLoading && (
            <View style={styles.overlay}>
              <Text style={styles.errorText}>Sayfa görseli yüklenemedi</Text>
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => setRetryCount(c => c + 1)}
              >
                <Text style={styles.retryText}>Tekrar Dene</Text>
              </TouchableOpacity>
            </View>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  animatedBox: { justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  errorText: { color: '#F87171', fontSize: 13, fontWeight: '600' },
  retryBtn: {
    marginTop: 10,
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});