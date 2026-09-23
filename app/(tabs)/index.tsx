import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, StyleSheet, TouchableOpacity, SafeAreaView, ScrollView, AppState, AppStateStatus, RefreshControl } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useTimerStore } from '../../store/useTimerStore';
import { GroupCard } from '../../components/home/GroupCard';
import { PermissionHealthCard } from '../../components/home/PermissionHealthCard';
import { AccessibilityDisclosureModal } from '../../components/AccessibilityDisclosureModal';
import { FocusDurationModal } from '../../components/home/FocusDurationModal';
import { FocusExitCountdownModal } from '../../components/home/FocusExitCountdownModal';

export default function HomeScreen() {
  const router = useRouter();
  const store = useTimerStore();

  const [disclosureVisible, setDisclosureVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [, setClockTick] = useState(0);

  // Focus mode state
  // focusTarget: which group/all triggered the duration picker
  const [focusTarget, setFocusTarget] = useState<number | 'all' | null>(null);
  const [durationModalVisible, setDurationModalVisible] = useState(false);
  const [exitCountdownVisible, setExitCountdownVisible] = useState(false);
  // Which group(s) the exit countdown is for
  const [exitTarget, setExitTarget] = useState<number | 'all' | null>(null);

  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const clockTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // 1. Initial fetches
    refreshState().catch(console.warn);

    // 2. 10-second database sync interval
    pollTimer.current = setInterval(() => {
      store.fetchAppGroups().catch(console.warn);
      store.checkAccessibility().catch(console.warn);
      store.checkUsageAccess().catch(console.warn);
      store.checkBatteryOptimization().catch(console.warn);
      store.checkNotifications().catch(console.warn);
    }, 10000);

    // 3. 1-second clock timer to smoothly advance progress bars, drop countdowns, and expire focus
    clockTimer.current = setInterval(() => {
      setClockTick((t) => (t + 1) % 1000000);
      // Check for expired focus sessions every tick
      store.expireFocusSessions().catch(console.warn);
    }, 1000);

    // 4. AppState change listener for immediate resume sync
    const handleAppStateChange = (nextStatus: AppStateStatus) => {
      if (nextStatus === 'active') {
        refreshState().catch(console.warn);
      }
    };
    const sub = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
      if (clockTimer.current) clearInterval(clockTimer.current);
      sub.remove();
    };
  }, []);

  const refreshState = async () => {
    const completed = await store.checkOnboarding();
    if (!completed) {
      router.replace('/onboarding');
      return;
    }
    await store.startService();
    // Allow brief settle for background tracking writes
    await new Promise((resolve) => setTimeout(resolve, 150));
    await store.fetchAppGroups();
    await store.fetchInstalledApps();
    await Promise.all([
      store.checkAccessibility(),
      store.checkUsageAccess(),
      store.checkBatteryOptimization(),
      store.checkNotifications(),
    ]);
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshState();
    } finally {
      setRefreshing(false);
    }
  };

  const handleApplyTopUp = async (groupId: number, seconds: number) => {
    await store.applyEmergencyTopUp(groupId, seconds);
  };

  const handleNavigateToSettings = () => {
    router.push('/(tabs)/settings');
  };

  // --- Focus mode handlers ---

  const handleFocusPress = useCallback((groupId: number) => {
    const group = store.appGroups.find((g) => g.id === groupId);
    if (!group) return;

    if (group.focusEndTimeMs > 0) {
      // Already focused → start exit countdown
      setExitTarget(groupId);
      setExitCountdownVisible(true);
    } else {
      // Not focused → open duration picker
      setFocusTarget(groupId);
      setDurationModalVisible(true);
    }
  }, [store.appGroups]);

  const handleFocusAllPress = useCallback(() => {
    const anyFocused = store.appGroups.some((g) => g.focusEndTimeMs > 0);
    if (anyFocused) {
      // End all focus → start exit countdown
      setExitTarget('all');
      setExitCountdownVisible(true);
    } else {
      // Start focus all → open duration picker
      setFocusTarget('all');
      setDurationModalVisible(true);
    }
  }, [store.appGroups]);

  const handleDurationConfirm = useCallback(async (totalSeconds: number) => {
    const target = focusTarget;
    setDurationModalVisible(false);
    setFocusTarget(null);
    try {
      if (target === 'all') {
        await store.startFocusAll(totalSeconds);
      } else if (target !== null) {
        await store.startFocus(target, totalSeconds);
      }
    } catch (err) {
      console.warn('Failed to start focus:', err);
    }
  }, [focusTarget, store]);

  const handleExitCountdownComplete = useCallback(async () => {
    const target = exitTarget;
    setExitCountdownVisible(false);
    setExitTarget(null);
    try {
      if (target === 'all') {
        await store.endFocusAll();
      } else if (target !== null) {
        await store.endFocus(target);
      }
    } catch (err) {
      console.warn('Failed to end focus:', err);
    }
  }, [exitTarget, store]);

  const handleExitCountdownCancel = useCallback(() => {
    // User left the app during countdown — focus stays active
    setExitCountdownVisible(false);
    setExitTarget(null);
  }, []);

  // Derived state
  const anyFocused = store.appGroups.some((g) => g.focusEndTimeMs > 0);
  const allFocused = store.appGroups.length > 0 && store.appGroups.every((g) => g.focusEndTimeMs > 0);

  // Calculate remaining seconds for the "Focus All" button (use the latest expiry)
  const focusAllRemainingSeconds = anyFocused
    ? Math.max(
        0,
        ...store.appGroups
          .filter((g) => g.focusEndTimeMs > 0)
          .map((g) => Math.ceil((g.focusEndTimeMs - Date.now()) / 1000)),
      )
    : 0;

  const todayDateString = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleManualRefresh}
            tintColor="#FFFFFF"
          />
        }
      >
        {/* Header Bar */}
        <View style={styles.topHeader}>
          <View>
            <Text style={styles.brandTitle}>APPACE</Text>
            <Text style={styles.dateSubtitle}>{todayDateString.toUpperCase()}</Text>
          </View>

          {/* Focus All Button */}
          {store.appGroups.length > 0 && (
            <TouchableOpacity
              style={[
                styles.focusAllButton,
                anyFocused && styles.focusAllButtonActive,
              ]}
              onPress={handleFocusAllPress}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.focusAllButtonText,
                  anyFocused && styles.focusAllButtonTextActive,
                ]}
              >
                {anyFocused
                  ? `END ALL FOCUS${focusAllRemainingSeconds > 0 ? ` · ${formatCompact(focusAllRemainingSeconds)}` : ''}`
                  : 'FOCUS ALL'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Permission Health Warning Banner */}
        <PermissionHealthCard onOpenAccessibility={() => setDisclosureVisible(true)} />

        {/* Group Cards List or Empty State */}
        {store.appGroups.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>No App Groups Configured</Text>
            <Text style={styles.emptySubtitle}>
              Create an app group to assign apps, earn screen time budget, and set custom rules.
            </Text>
            <TouchableOpacity
              style={styles.emptyActionButton}
              onPress={handleNavigateToSettings}
              activeOpacity={0.8}
            >
              <Text style={styles.emptyActionButtonText}>+ Create Your First Group</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.groupsContainer}>
            {store.appGroups.map((group) => {
              const isFocused = group.focusEndTimeMs > 0;
              const focusRemainingSeconds = isFocused
                ? Math.max(0, Math.ceil((group.focusEndTimeMs - Date.now()) / 1000))
                : 0;

              return (
                <GroupCard
                  key={group.id}
                  group={group}
                  installedApps={store.installedApps}
                  onTopUp={handleApplyTopUp}
                  onPress={handleNavigateToSettings}
                  isFocused={isFocused}
                  focusRemainingSeconds={focusRemainingSeconds}
                  onFocusPress={() => handleFocusPress(group.id)}
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      <AccessibilityDisclosureModal
        visible={disclosureVisible}
        onClose={() => setDisclosureVisible(false)}
      />

      <FocusDurationModal
        visible={durationModalVisible}
        onClose={() => {
          setDurationModalVisible(false);
          setFocusTarget(null);
        }}
        onConfirm={handleDurationConfirm}
      />

      <FocusExitCountdownModal
        visible={exitCountdownVisible}
        targetName={
          exitTarget === 'all'
            ? 'All App Groups'
            : store.appGroups.find((g) => g.id === exitTarget)?.name || 'App Group'
        }
        focusEndTimeMs={
          exitTarget === 'all'
            ? Math.max(0, ...store.appGroups.map((g) => g.focusEndTimeMs))
            : store.appGroups.find((g) => g.id === exitTarget)?.focusEndTimeMs || 0
        }
        onComplete={handleExitCountdownComplete}
        onCancel={handleExitCountdownCancel}
      />
    </SafeAreaView>
  );
}

/** Compact time format for the header Focus All button */
function formatCompact(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0:00';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  dateSubtitle: {
    color: '#666666',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },
  focusAllButton: {
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  focusAllButtonActive: {
    backgroundColor: '#1C1C1C',
    borderColor: '#E74C3C',
    borderWidth: 1.5,
  },
  focusAllButtonText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  focusAllButtonTextActive: {
    color: '#E74C3C',
    fontWeight: '900',
  },
  addGroupButton: {
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  addGroupButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  groupsContainer: {
    marginTop: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
    backgroundColor: '#141414',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#222222',
    marginTop: 10,
  },
  emptyIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#1C1C1C',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyIcon: {
    fontSize: 28,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    color: '#777777',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 24,
  },
  emptyActionButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  emptyActionButtonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '800',
  },
});
