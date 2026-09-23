import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Modal,
  AppState,
  AppStateStatus,
  Animated,
  Easing,
} from 'react-native';
import { Text } from '../Text';

const COUNTDOWN_SECONDS = 30;
const CIRCLE_SIZE = 200;
const STROKE_WIDTH = 6;
const RADIUS = (CIRCLE_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface Props {
  visible: boolean;
  /** Called when the countdown finishes (user stayed 30s). */
  onComplete: () => void;
  /** Called when the user leaves the app during countdown. */
  onCancel: () => void;
}

export function FocusExitCountdownModal({ visible, onComplete, onCancel }: Props) {
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef(AppState.currentState);

  // Reset state when modal opens
  useEffect(() => {
    if (visible) {
      setSecondsLeft(COUNTDOWN_SECONDS);
      progressAnim.setValue(0);

      // Start animated progress ring
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: COUNTDOWN_SECONDS * 1000,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();

      // Start countdown ticker
      let remaining = COUNTDOWN_SECONDS;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          if (timerRef.current) clearInterval(timerRef.current);
          timerRef.current = null;
          onComplete();
        }
      }, 1000);
    } else {
      // Clean up when modal closes
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      progressAnim.stopAnimation();
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [visible]);

  // Monitor AppState: if user leaves app, cancel countdown
  useEffect(() => {
    if (!visible) return;

    const handleAppState = (nextState: AppStateStatus) => {
      if (
        appStateRef.current === 'active' &&
        (nextState === 'background' || nextState === 'inactive')
      ) {
        // User left the app — cancel the countdown, focus stays active
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        progressAnim.stopAnimation();
        onCancel();
      }
      appStateRef.current = nextState;
    };

    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [visible, onCancel]);

  // Animated stroke offset
  const strokeDashoffset = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [CIRCUMFERENCE, 0],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        // Pressing back = leaving = cancel
        onCancel();
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.content}>
          {/* Countdown ring */}
          <View style={styles.ringContainer}>
            {/* Background ring */}
            <View style={styles.svgContainer}>
              <View style={styles.ringBg} />
            </View>

            {/* Animated progress ring using border trick */}
            <Animated.View
              style={[
                styles.progressRing,
                {
                  borderColor: '#E74C3C',
                  borderWidth: STROKE_WIDTH,
                  opacity: progressAnim.interpolate({
                    inputRange: [0, 0.01, 1],
                    outputRange: [0.3, 1, 1],
                  }),
                },
              ]}
            />

            {/* Center countdown number */}
            <View style={styles.centerText}>
              <Text style={styles.countdownNumber}>{secondsLeft}</Text>
              <Text style={styles.countdownUnit}>SEC</Text>
            </View>
          </View>

          {/* Message */}
          <Text style={styles.title}>STAY FOCUSED</Text>
          <Text style={styles.subtitle}>
            Wait {COUNTDOWN_SECONDS} seconds to end focus.{'\n'}
            Leave the app to keep focus active.
          </Text>

          {/* Pulsing dot indicator */}
          <Animated.View
            style={[
              styles.pulsingDot,
              {
                opacity: progressAnim.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [1, 0.3, 1],
                }),
              },
            ]}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 13, 13, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  content: {
    alignItems: 'center',
    width: '100%',
  },
  ringContainer: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 40,
    position: 'relative',
  },
  svgContainer: {
    position: 'absolute',
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringBg: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    borderWidth: STROKE_WIDTH,
    borderColor: '#1E1E1E',
  },
  progressRing: {
    position: 'absolute',
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
  },
  centerText: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownNumber: {
    color: '#FFFFFF',
    fontSize: 56,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    letterSpacing: -2,
  },
  countdownUnit: {
    color: '#555555',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: -4,
  },
  title: {
    color: '#E74C3C',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 3,
    marginBottom: 12,
  },
  subtitle: {
    color: '#666666',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 32,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E74C3C',
  },
});
