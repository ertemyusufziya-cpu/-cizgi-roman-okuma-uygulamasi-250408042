import React, { useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

interface PageSliderProps {
  currentIndex: number;
  totalPages: number;
  inverted?: boolean;
  onSelectPage: (index: number) => void;
}

export default function PageSlider({
  currentIndex,
  totalPages,
  inverted = false,
  onSelectPage,
}: PageSliderProps) {
  const [barWidth, setBarWidth] = useState(1);
  const barWidthRef = useRef(1);

  const calculateIndexFromX = (x: number) => {
    const clampedX = Math.min(Math.max(x, 0), barWidthRef.current);
    let ratio = clampedX / barWidthRef.current;
    if (inverted) ratio = 1 - ratio;
    const maxIdx = Math.max(totalPages - 1, 0);
    return Math.round(ratio * maxIdx);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: evt => {
        onSelectPage(calculateIndexFromX(evt.nativeEvent.locationX));
      },
      onPanResponderMove: evt => {
        onSelectPage(calculateIndexFromX(evt.nativeEvent.locationX));
      },
    }),
  ).current;

  const progressRatio = totalPages > 1 ? currentIndex / (totalPages - 1) : 1;
  const thumbLeft = inverted
    ? (1 - progressRatio) * barWidth
    : progressRatio * barWidth;

  return (
    <View
      style={styles.trackWrapper}
      onLayout={e => {
        const w = Math.max(e.nativeEvent.layout.width, 1);
        setBarWidth(w);
        barWidthRef.current = w;
      }}
      {...panResponder.panHandlers}
    >
    <View
        style={[
          styles.trackFill,
          inverted ? styles.alignRight : styles.alignLeft,
          { width: progressRatio * barWidth },
        ]}
      />
  
      <View style={[styles.thumb, { left: Math.min(Math.max(thumbLeft - 9, 0), barWidth - 18) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  alignRight: { right: 0 },
  alignLeft: { left: 0 },
  trackWrapper: { height: 28, justifyContent: 'center', width: '100%' },
  trackBg: { height: 4, backgroundColor: '#374151', borderRadius: 2 },
  trackFill: { position: 'absolute', height: 4, backgroundColor: '#3B82F6', borderRadius: 2 },
  thumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#7CC4FA',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});