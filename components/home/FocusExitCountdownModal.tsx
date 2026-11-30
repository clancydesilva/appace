import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Modal,
  TouchableOpacity,
  AppState,
  AppStateStatus,
  Animated,
  Easing,
} from 'react-native';
import { Text } from '../Text';

const COUNTDOWN_SECONDS = 30;
const CIRCLE_SIZE = 160;
const STROKE_WIDTH = 5;

interface Props {
  visible: boolean;
  targetName?: string;
  focusEndTimeMs?: number;
  /** Called when the countdown finishes (user stayed 30s) or if focus expires. */
  onComplete: () => void;
  /** Called when the user cancels or leaves the app during countdown. */
  onCancel: () => void;
}

export function FocusExitCountdownModal({
  visible,
  targetName = 'App Group',
  focusEndTimeMs,
  onComplete,
  onCancel,
}: Props) {
  // Phase 1: 'confirm' (Are you sure?), Phase 2: 'counting' (30s timer)
  const [phase, setPhase] = useState<'confirm' | 'counting'>('confirm');
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef(AppState.currentState);

  // If focus session expires naturally while the modal is open, end immediately
  useEffect(() => {
    if (!visible) return;
    if (focusEndTimeMs && focusEndTimeMs > 0 && Date.now() >= focusEndTimeMs) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      onComplete();
    }
  }, [visible, focusEndTimeMs, onComplete]);

  // Reset to 'confirm' phase whenever modal becomes visible
  useEffect(() => {
    if (visible) {
      setPhase('confirm');
      setSecondsLeft(COUNTDOWN_SECONDS);
      progressAnim.setValue(0);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      progressAnim.stopAnimation();
      pulseAnim.stopAnimation();
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [visible]);

  // Start 30s countdown upon confirmation
  const handleStartCountdown = () => {
    // If focus already expired by the time they hit confirm, finish immediately
    if (focusEndTimeMs && focusEndTimeMs > 0 && Date.now() >= focusEndTimeMs) {
      onComplete();
      return;
    }

    setPhase('counting');
    setSecondsLeft(COUNTDOWN_SECONDS);
    progressAnim.setValue(0);

    // Linear progress animation
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: COUNTDOWN_SECONDS * 1000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();

    // Subtle pulsing animation for urgency
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    let remaining = COUNTDOWN_SECONDS;
    timerRef.current = setInterval(() => {
      remaining -= 1;
      setSecondsLeft(remaining);

      // Check if focus session naturally expired while waiting 30s
      if (focusEndTimeMs && focusEndTimeMs > 0 && Date.now() >= focusEndTimeMs) {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        onComplete();
        return;
      }

      if (remaining <= 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        onComplete();
      }
    }, 1000);
  };

  // Monitor AppState: if user leaves app during countdown, cancel & keep focus active
  useEffect(() => {
    if (!visible || phase !== 'counting') return;

    const handleAppState = (nextState: AppStateStatus) => {
      if (
        appStateRef.current === 'active' &&
        (nextState === 'background' || nextState === 'inactive')
      ) {
        // User left the app — cancel countdown, focus stays active
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        progressAnim.stopAnimation();
        pulseAnim.stopAnimation();
        onCancel();
      }
      appStateRef.current = nextState;
    };

    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [visible, phase, onCancel]);

  const isAllGroups = targetName.toLowerCase().includes('all');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        {phase === 'confirm' ? (
          /* ============================================================ */
          /* PHASE 1: CONFIRMATION PROMPT                                 */
          /* ============================================================ */
          <View style={styles.card}>
            <View style={styles.warningBadge}>
              <Text style={styles.warningBadgeText}>UNLOCK CONFIRMATION</Text>
            </View>

            <Text style={styles.title}>
              {isAllGroups ? 'END ALL FOCUS?' : 'END FOCUS SESSION?'}
            </Text>

            <View style={styles.targetPill}>
              <Text style={styles.targetPillText}>{targetName.toUpperCase()}</Text>
            </View>

            <Text style={styles.confirmDescription}>
              Are you sure you want to end focus?{'\n\n'}
              To prevent impulsive unlocks, you must complete a{' '}
              <Text style={styles.boldRed}>30-second waiting period</Text> without
              leaving the app.{'\n\n'}
              {isAllGroups
                ? 'All app groups will be unlocked once complete.'
                : `Only "${targetName}" will be unlocked. Other groups stay focused.`}
            </Text>

            <View style={styles.buttonsColumn}>
              <TouchableOpacity
                style={styles.primaryStayButton}
                onPress={onCancel}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryStayButtonText}>STAY FOCUSED</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dangerProceedButton}
                onPress={handleStartCountdown}
                activeOpacity={0.8}
              >
                <Text style={styles.dangerProceedButtonText}>
                  YES, START 30s COUNTDOWN
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* ============================================================ */
          /* PHASE 2: 30-SECOND COUNTDOWN                                 */
          /* ============================================================ */
          <View style={styles.card}>
            {/* Animated Ring Indicator */}
            <View style={styles.ringContainer}>
              <View style={styles.ringBg} />

              <Animated.View
                style={[
                  styles.progressRing,
                  {
                    borderColor: '#E74C3C',
                    borderWidth: STROKE_WIDTH,
                    transform: [{ scale: pulseAnim }],
                  },
                ]}
              />

              <View style={styles.centerText}>
                <Text style={styles.countdownNumber}>{secondsLeft}</Text>
                <Text style={styles.countdownUnit}>SECONDS</Text>
              </View>
            </View>

            {/* Countdown Title & Explanations */}
            <Text style={styles.title}>UNLOCKING IN PROGRESS</Text>
            <Text style={styles.subtitle}>
              Wait {secondsLeft}s to end focus for{' '}
              <Text style={styles.boldWhite}>{targetName}</Text>.
            </Text>

            {/* Visual Linear Progress Bar */}
            <View style={styles.linearBarBg}>
              <Animated.View
                style={[
                  styles.linearBarFill,
                  {
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%'],
                    }),
                  },
                ]}
              />
            </View>

            {/* Friction Warning Banner (dark bg, red border, red text) */}
            <View style={styles.warningNote}>
              <Text style={styles.warningNoteHeader}>DO NOT LEAVE THE APP</Text>
              <Text style={styles.warningNoteText}>
                Leaving or switching apps will cancel the timer and keep focus active.
              </Text>
            </View>

            {/* Cancel / Keep Focus Button */}
            <TouchableOpacity
              style={styles.secondaryCancelButton}
              onPress={onCancel}
              activeOpacity={0.7}
            >
              <Text style={styles.secondaryCancelButtonText}>
                CANCEL & STAY FOCUSED
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#141414',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#262626',
    padding: 24,
    alignItems: 'center',
  },
  warningBadge: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#E74C3C',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 12,
  },
  warningBadgeText: {
    color: '#E74C3C',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 8,
  },
  targetPill: {
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333333',
    marginBottom: 14,
  },
  targetPillText: {
    color: '#CCCCCC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  confirmDescription: {
    color: '#888888',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  boldRed: {
    color: '#E74C3C',
    fontWeight: '700',
  },
  boldWhite: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  buttonsColumn: {
    width: '100%',
    gap: 10,
  },
  primaryStayButton: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryStayButtonText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  dangerProceedButton: {
    width: '100%',
    backgroundColor: '#141414',
    borderWidth: 1.5,
    borderColor: '#E74C3C',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerProceedButtonText: {
    color: '#E74C3C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  /* Phase 2: Counting styles */
  ringContainer: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 16,
    position: 'relative',
  },
  ringBg: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    borderWidth: STROKE_WIDTH,
    borderColor: '#1E1E1E',
    position: 'absolute',
  },
  progressRing: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    position: 'absolute',
  },
  centerText: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownNumber: {
    color: '#FFFFFF',
    fontSize: 48,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  countdownUnit: {
    color: '#555555',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: -2,
  },
  subtitle: {
    color: '#777777',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 18,
  },
  linearBarBg: {
    width: '100%',
    height: 4,
    backgroundColor: '#1E1E1E',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 16,
  },
  linearBarFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  warningNote: {
    backgroundColor: '#1A1A1A',
    borderRadius: 8,
    padding: 12,
    width: '100%',
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E74C3C',
    alignItems: 'center',
  },
  warningNoteHeader: {
    color: '#E74C3C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  warningNoteText: {
    color: '#AAAAAA',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  secondaryCancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  secondaryCancelButtonText: {
    color: '#666666',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
