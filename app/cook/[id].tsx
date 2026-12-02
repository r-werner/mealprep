import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { INGREDIENT_MAP } from '../../src/data/database';
import { formatMetricQuantity } from '../../src/engine/pricing';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SPACING } from '../../src/theme/theme';

interface ActiveTimer {
  stepOrder: number;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  finished: boolean;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CookModeScreen() {
  // Keeps the phone screen awake on iOS/Android native apps
  useKeepAwake();

  // Also request browser Screen Wake Lock when running as an installed iOS/Android PWA
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
    let sentinel: { release?: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
    };
    const acquire = async () => {
      try {
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // Ignore if battery saver or browser disallows wake lock
      }
    };
    void acquire();
    return () => {
      void sentinel?.release?.();
    };
  }, []);

  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; servings?: string }>();
  const { recipesById } = useApp();

  const recipe = params.id ? recipesById[params.id] : undefined;
  const initialServings = Math.max(
    1,
    parseInt(params.servings ?? '', 10) || recipe?.baseServings || 2,
  );

  const [servings, setServings] = useState(initialServings);
  const [activeTab, setActiveTab] = useState<'steps' | 'ingredients'>('steps');
  const [focusStepIdx, setFocusStepIdx] = useState(0);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [checkedIngredients, setCheckedIngredients] = useState<
    Record<number, boolean>
  >({});
  const [timers, setTimers] = useState<ActiveTimer[]>([]);

  useEffect(() => {
    const hasRunning = timers.some((t) => t.running);
    if (!hasRunning) return;

    const interval = setInterval(() => {
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running) return t;
          if (t.remainingSeconds <= 1) {
            if (Platform.OS !== 'web') {
              void Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            }
            return {
              ...t,
              remainingSeconds: 0,
              running: false,
              finished: true,
            };
          }
          return { ...t, remainingSeconds: t.remainingSeconds - 1 };
        }),
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [timers]);

  if (!recipe) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.centerEmpty}>
          <Text style={styles.darkTitle}>Recipe not found</Text>
          <Pressable onPress={() => router.back()} style={styles.doneBtn}>
            <Text style={styles.doneBtnText}>Exit Cook Mode</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const scale = servings / Math.max(1, recipe.baseServings);

  const startOrToggleTimer = (
    stepOrder: number,
    seconds: number,
    label: string,
  ) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setTimers((prev) => {
      const existing = prev.find((t) => t.stepOrder === stepOrder);
      if (existing) {
        return prev.map((t) =>
          t.stepOrder === stepOrder
            ? {
                ...t,
                running: !t.running,
                finished: false,
                remainingSeconds:
                  t.remainingSeconds === 0 ? t.totalSeconds : t.remainingSeconds,
              }
            : t,
        );
      }
      return [
        ...prev,
        {
          stepOrder,
          label,
          totalSeconds: seconds,
          remainingSeconds: seconds,
          running: true,
          finished: false,
        },
      ];
    });
  };

  const resetTimer = (stepOrder: number) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.stepOrder === stepOrder
          ? {
              ...t,
              remainingSeconds: t.totalSeconds,
              running: false,
              finished: false,
            }
          : t,
      ),
    );
  };

  const removeTimer = (stepOrder: number) => {
    setTimers((prev) => prev.filter((t) => t.stepOrder !== stepOrder));
  };

  const toggleStepDone = (order: number) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setCheckedSteps((prev) => ({ ...prev, [order]: !prev[order] }));
  };

  const currentStep = recipe.steps[focusStepIdx] ?? recipe.steps[0];
  const completedStepsCount = Object.values(checkedSteps).filter(Boolean).length;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Top Distraction-Free Header */}
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.awakePill}>
            <Ionicons name="sunny" size={12} color="#86EFAC" />
            <Text style={styles.awakeText}>SCREEN AWAKE · HANDS-FREE MODE</Text>
          </View>
          <Text style={styles.darkTitle} numberOfLines={1}>
            {recipe.title}
          </Text>
        </View>
        <Pressable onPress={() => router.back()} style={styles.exitBtn}>
          <Ionicons name="close" size={22} color="#F8FAF8" />
        </Pressable>
      </View>

      {/* Active Countdown Timers Bar */}
      {timers.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.timerStrip}
          style={{ maxHeight: 74 }}
        >
          {timers.map((t) => (
            <View
              key={t.stepOrder}
              style={[
                styles.timerChip,
                t.finished && styles.timerChipFinished,
              ]}
            >
              <View>
                <Text style={styles.timerChipLabel}>{t.label}</Text>
                <Text style={styles.timerChipClock}>
                  {t.finished ? 'DONE!' : formatClock(t.remainingSeconds)}
                </Text>
              </View>
              <View style={styles.timerChipBtns}>
                <Pressable
                  onPress={() =>
                    startOrToggleTimer(t.stepOrder, t.totalSeconds, t.label)
                  }
                  style={styles.timerMiniBtn}
                >
                  <Ionicons
                    name={t.running ? 'pause' : 'play'}
                    size={14}
                    color="#FFFFFF"
                  />
                </Pressable>
                <Pressable
                  onPress={() => resetTimer(t.stepOrder)}
                  style={styles.timerMiniBtn}
                >
                  <Ionicons name="refresh" size={14} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={() => removeTimer(t.stepOrder)}
                  style={styles.timerMiniBtn}
                >
                  <Ionicons name="close" size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* Switcher + Portion Scaler */}
      <View style={styles.controlsBar}>
        <View style={styles.tabGroup}>
          <Pressable
            onPress={() => setActiveTab('steps')}
            style={[
              styles.modeBtn,
              activeTab === 'steps' && styles.modeBtnActive,
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                activeTab === 'steps' && styles.modeBtnTextActive,
              ]}
            >
              Steps ({completedStepsCount}/{recipe.steps.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('ingredients')}
            style={[
              styles.modeBtn,
              activeTab === 'ingredients' && styles.modeBtnActive,
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                activeTab === 'ingredients' && styles.modeBtnTextActive,
              ]}
            >
              Ingredients ({recipe.ingredients.length})
            </Text>
          </Pressable>
        </View>

        <View style={styles.scaler}>
          <Pressable
            onPress={() => setServings((s) => Math.max(1, s - 1))}
            style={styles.scaleBtn}
          >
            <Ionicons name="remove" size={16} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.scaleText}>{servings}x</Text>
          <Pressable
            onPress={() => setServings((s) => Math.min(12, s + 1))}
            style={styles.scaleBtn}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {activeTab === 'ingredients' ? (
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.sectionHint}>
            Scaled to {servings} {servings === 1 ? 'portion' : 'portions'} · tap to check off prepped items
          </Text>
          {recipe.ingredients.map((ing, idx) => {
            const db = INGREDIENT_MAP[ing.ingredientId];
            const done = Boolean(checkedIngredients[idx]);
            return (
              <Pressable
                key={`${ing.ingredientId}-${idx}`}
                onPress={() =>
                  setCheckedIngredients((prev) => ({ ...prev, [idx]: !done }))
                }
                style={[styles.ingCard, done && styles.ingCardDone]}
              >
                <View style={[styles.darkCheck, done && styles.darkCheckOn]}>
                  {done ? (
                    <Ionicons name="checkmark" size={18} color="#102018" />
                  ) : null}
                </View>
                <Text style={styles.ingCardQty}>
                  {formatMetricQuantity(ing.amount * scale, ing.unit)}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.ingCardName,
                      done && { textDecorationLine: 'line-through', opacity: 0.6 },
                    ]}
                  >
                    {db ? db.name : ing.customName}
                  </Text>
                  {ing.prepNote ? (
                    <Text style={styles.ingCardNote}>{ing.prepNote}</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {/* Big Focused Active Step Card */}
          {currentStep ? (
            <View style={styles.focusCard}>
              <View style={styles.focusTop}>
                <Text style={styles.focusKicker}>
                  STEP {focusStepIdx + 1} OF {recipe.steps.length}
                </Text>
                {currentStep.tempC ? (
                  <View style={styles.tempPill}>
                    <Text style={styles.tempPillText}>
                      {currentStep.tempC}°C
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.focusInstruction}>
                {currentStep.instruction}
              </Text>

              {currentStep.timerSeconds ? (
                <Pressable
                  onPress={() =>
                    startOrToggleTimer(
                      currentStep.order,
                      currentStep.timerSeconds!,
                      currentStep.timerLabel ?? `Step ${currentStep.order}`,
                    )
                  }
                  style={styles.timerCta}
                >
                  <Ionicons name="timer-outline" size={20} color="#102018" />
                  <Text style={styles.timerCtaText}>
                    Start {formatClock(currentStep.timerSeconds)} Timer
                    {currentStep.timerLabel ? ` · ${currentStep.timerLabel}` : ''}
                  </Text>
                </Pressable>
              ) : null}

              <View style={styles.focusNav}>
                <Pressable
                  disabled={focusStepIdx === 0}
                  onPress={() => setFocusStepIdx((i) => Math.max(0, i - 1))}
                  style={[
                    styles.navStepBtn,
                    focusStepIdx === 0 && { opacity: 0.35 },
                  ]}
                >
                  <Ionicons name="arrow-back" size={18} color="#FFFFFF" />
                  <Text style={styles.navStepText}>Previous</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setCheckedSteps((prev) => ({
                      ...prev,
                      [currentStep.order]: true,
                    }));
                    if (focusStepIdx < recipe.steps.length - 1) {
                      setFocusStepIdx((i) => i + 1);
                    }
                  }}
                  style={styles.completeNextBtn}
                >
                  <Text style={styles.completeNextText}>
                    {focusStepIdx === recipe.steps.length - 1
                      ? 'Mark Finished'
                      : 'Complete & Next'}
                  </Text>
                  <Ionicons
                    name={
                      focusStepIdx === recipe.steps.length - 1
                        ? 'checkmark-circle'
                        : 'arrow-forward'
                    }
                    size={18}
                    color="#102018"
                  />
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* All Steps Tap-to-Complete Checklist */}
          <Text style={styles.sectionHint}>ALL STEPS (TAP TO CHECK OFF)</Text>
          {recipe.steps.map((step, idx) => {
            const done = Boolean(checkedSteps[step.order]);
            const isFocused = idx === focusStepIdx;
            return (
              <Pressable
                key={step.order}
                onPress={() => {
                  setFocusStepIdx(idx);
                  toggleStepDone(step.order);
                }}
                style={[
                  styles.stepRow,
                  isFocused && styles.stepRowFocused,
                  done && styles.stepRowDone,
                ]}
              >
                <View style={[styles.darkCheck, done && styles.darkCheckOn]}>
                  {done ? (
                    <Ionicons name="checkmark" size={16} color="#102018" />
                  ) : (
                    <Text style={styles.stepNumText}>{step.order}</Text>
                  )}
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text
                    style={[
                      styles.stepRowText,
                      done && { textDecorationLine: 'line-through', opacity: 0.6 },
                    ]}
                  >
                    {step.instruction}
                  </Text>
                  {step.timerSeconds ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        startOrToggleTimer(
                          step.order,
                          step.timerSeconds!,
                          step.timerLabel ?? `Step ${step.order}`,
                        );
                      }}
                      style={styles.inlineTimerPill}
                    >
                      <Ionicons name="timer-outline" size={14} color="#FDE68A" />
                      <Text style={styles.inlineTimerText}>
                        {formatClock(step.timerSeconds)} · Tap to start timer
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#101C15',
  },
  centerEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderColor: '#1E3327',
    gap: SPACING.md,
  },
  awakePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  awakeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: '#86EFAC',
  },
  darkTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F8FAF8',
  },
  exitBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E3327',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerStrip: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  timerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: '#1E3327',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#365B46',
  },
  timerChipFinished: {
    backgroundColor: COLORS.accent,
    borderColor: '#FDBA74',
  },
  timerChipLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#CBD5CE',
  },
  timerChipClock: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  timerChipBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  timerMiniBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  tabGroup: {
    flexDirection: 'row',
    backgroundColor: '#192B21',
    borderRadius: RADIUS.md,
    padding: 3,
    flex: 1,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: '#2B533C',
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9EB3A6',
  },
  modeBtnTextActive: {
    color: '#FFFFFF',
  },
  scaler: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#192B21',
    borderRadius: RADIUS.md,
    padding: 4,
  },
  scaleBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#2B533C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    minWidth: 26,
    textAlign: 'center',
  },
  body: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 36,
  },
  sectionHint: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: '#8DA395',
    marginTop: 4,
  },
  focusCard: {
    backgroundColor: '#192B21',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: '#2F553F',
    gap: SPACING.lg,
  },
  focusTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  focusKicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#86EFAC',
  },
  tempPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(253, 230, 138, 0.16)',
  },
  tempPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FDE68A',
  },
  focusInstruction: {
    fontSize: 22,
    lineHeight: 31,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  timerCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FDE68A',
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  timerCtaText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#102018',
  },
  focusNav: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  navStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    backgroundColor: '#263F30',
  },
  navStepText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  completeNextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    backgroundColor: '#86EFAC',
  },
  completeNextText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#102018',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    backgroundColor: '#16261D',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#233B2D',
  },
  stepRowFocused: {
    borderColor: '#86EFAC',
  },
  stepRowDone: {
    opacity: 0.65,
  },
  darkCheck: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#5B7C68',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  darkCheckOn: {
    backgroundColor: '#86EFAC',
    borderColor: '#86EFAC',
  },
  stepNumText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#D5E3DA',
  },
  stepRowText: {
    fontSize: 16,
    lineHeight: 23,
    color: '#F3F7F4',
  },
  inlineTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(253, 230, 138, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  inlineTimerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FDE68A',
  },
  ingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: '#192B21',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#263F30',
  },
  ingCardDone: {
    opacity: 0.6,
  },
  ingCardQty: {
    width: 68,
    fontSize: 16,
    fontWeight: '800',
    color: '#86EFAC',
  },
  ingCardName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  ingCardNote: {
    fontSize: 13,
    color: '#A5BBAE',
  },
  doneBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#86EFAC',
  },
  doneBtnText: {
    fontWeight: '800',
    color: '#102018',
  },
});
