import React, { useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BudgetBar } from '../../src/components/BudgetBar';
import { InstallAppBanner } from '../../src/components/InstallAppBanner';
import { MealSwapModal } from '../../src/components/MealSwapModal';
import { PlannerSetupSheet } from '../../src/components/PlannerSetupSheet';
import {
  DAYS_OF_WEEK,
  MEAL_SLOT_META,
  OCCASIONS,
  SUPERMARKET_MAP,
} from '../../src/data/database';
import { computeRecipeNutritionPerServing } from '../../src/engine/nutrition';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../../src/theme/theme';
import type { DayIndex, PlannedMeal } from '../../src/types';

export default function PlanScreen() {
  const router = useRouter();
  const {
    config,
    activePlan,
    recipesById,
    regeneratePlan,
    toggleMealCompleted,
    totalBasketCostEur,
  } = useApp();

  const [selectedDay, setSelectedDay] = useState<DayIndex>(0);
  const [viewMode, setViewMode] = useState<'daily' | 'week'>('daily');
  const [setupOpen, setSetupOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<PlannedMeal | null>(null);
  const [pagerWidth, setPagerWidth] = useState(
    Math.min(Dimensions.get('window').width, 640),
  );
  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const mealsByDay = useMemo(() => {
    const grouped: Record<number, PlannedMeal[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    };
    for (const meal of activePlan.meals) {
      grouped[meal.dayIndex]?.push(meal);
    }
    return grouped;
  }, [activePlan.meals]);

  const handleSelectDay = (day: DayIndex) => {
    setSelectedDay(day);
    if (viewMode === 'daily') {
      pagerRef.current?.scrollTo({ x: day * pagerWidth, animated: true });
    }
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pagerWidth <= 0) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / pagerWidth);
    if (idx >= 0 && idx <= 6) {
      setSelectedDay(idx as DayIndex);
    }
  };

  const occasionLabel =
    OCCASIONS.find((o) => o.id === config.occasion)?.label ?? 'Weekly Plan';
  const storeSummary = config.selectedSupermarkets
    .map((id) => SUPERMARKET_MAP[id]?.shortName ?? id)
    .join(' + ');

  const renderMealCard = (meal: PlannedMeal) => {
    const recipe = recipesById[meal.recipeId];
    if (!recipe) return null;
    const nutrition = computeRecipeNutritionPerServing(recipe);
    const activeServings = meal.isLeftover ? meal.eatServings : meal.cookServings;

    return (
      <View
        key={meal.id}
        style={[styles.mealCard, meal.completed && styles.mealCardDone]}
      >
        <View style={styles.mealTopRow}>
          <View style={styles.slotPill}>
            <Text style={styles.slotPillText}>
              {MEAL_SLOT_META[meal.slot].shortLabel.toUpperCase()}
            </Text>
          </View>

          {meal.batchLabel ? (
            <View style={styles.batchBadge}>
              <Ionicons name="flame" size={12} color={COLORS.accent} />
              <Text style={styles.batchBadgeText}>{meal.batchLabel}</Text>
            </View>
          ) : meal.leftoverLabel ? (
            <View style={styles.leftoverBadge}>
              <Ionicons name="repeat" size={12} color={COLORS.info} />
              <Text style={styles.leftoverBadgeText}>{meal.leftoverLabel}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => toggleMealCompleted(meal.id)}
            hitSlop={8}
            style={[
              styles.doneToggle,
              meal.completed && styles.doneToggleActive,
            ]}
          >
            <Ionicons
              name={meal.completed ? 'checkmark' : 'ellipse-outline'}
              size={16}
              color={meal.completed ? COLORS.white : COLORS.textMuted}
            />
          </Pressable>
        </View>

        <Pressable
          onPress={() =>
            router.push({
              pathname: '/recipe/[id]',
              params: { id: recipe.id, servings: String(activeServings) },
            })
          }
          style={styles.mealBody}
        >
          <Text
            style={[
              styles.mealTitle,
              meal.completed && {
                textDecorationLine: 'line-through',
                color: COLORS.textMuted,
              },
            ]}
          >
            {recipe.title}
          </Text>
          <Text style={styles.mealSubtitle}>{recipe.dutchSubtitle}</Text>

          <View style={styles.metaLine}>
            <Text style={styles.metaChip}>
              {meal.isLeftover
                ? '3m reheat · No prep'
                : `${recipe.activePrepMinutes}m active · ${
                    recipe.effort === 'low' ? 'Low effort' : 'Batch cook'
                  }`}
            </Text>
            <Text style={styles.metaDot}>·</Text>
            <Text style={styles.metaChip}>
              {meal.isBatchCook
                ? `Cook ${meal.cookServings} portions`
                : `${meal.eatServings} ${
                    meal.eatServings === 1 ? 'portion' : 'portions'
                  }`}
            </Text>
          </View>

          <View style={styles.statRow}>
            <Text style={styles.macroPill}>
              {nutrition.kcal} kcal · {Math.round(nutrition.protein)}g P ·{' '}
              {Math.round(nutrition.carbs)}g C
            </Text>
            {meal.pantryMatchesCount > 0 ? (
              <View style={styles.pantryTag}>
                <Ionicons name="leaf" size={11} color={COLORS.primary} />
                <Text style={styles.pantryTagText}>
                  {meal.pantryMatchesCount} from pantry
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        <View style={styles.mealActions}>
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/cook/[id]',
                params: { id: recipe.id, servings: String(activeServings) },
              })
            }
            style={styles.cookBtn}
          >
            <Ionicons name="play" size={14} color={COLORS.white} />
            <Text style={styles.cookBtnText}>
              {meal.isLeftover ? 'Reheat / Steps' : 'Cook Mode'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSwapTarget(meal)}
            style={styles.swapBtn}
          >
            <Ionicons
              name="swap-horizontal"
              size={15}
              color={COLORS.textSecondary}
            />
            <Text style={styles.swapBtnText}>Swap</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Compact Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.brandKicker}>MAASPREP · MAASTRICHT</Text>
          <Text style={TYPOGRAPHY.screenTitle}>Weekly Meal Prep</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => regeneratePlan()}
            style={styles.iconActionBtn}
            accessibilityLabel="Regenerate weekly plan"
          >
            <Ionicons name="shuffle" size={18} color={COLORS.primary} />
          </Pressable>
          <Pressable
            onPress={() => setSetupOpen(true)}
            style={styles.configBtn}
          >
            <Ionicons name="options-outline" size={16} color={COLORS.white} />
            <Text style={styles.configBtnText}>Setup</Text>
          </Pressable>
        </View>
      </View>

      {/* Active Config Quick Summary */}
      <Pressable
        onPress={() => setSetupOpen(true)}
        style={styles.summaryStrip}
      >
        <Text style={styles.summaryText} numberOfLines={1}>
          {storeSummary} · {config.peopleCount}{' '}
          {config.peopleCount === 1 ? 'person' : 'people'} · {occasionLabel} ·{' '}
          {config.effortPreference === 'low'
            ? 'Low Effort'
            : config.effortPreference === 'high'
              ? 'Batch Cook'
              : 'Mixed Effort'}
        </Text>
        <Ionicons name="chevron-down" size={14} color={COLORS.textMuted} />
      </Pressable>

      {/* Web PWA Home-Screen Install Prompt */}
      <InstallAppBanner />

      {/* Persistent Weekly Budget Bar */}
      <View style={styles.budgetWrap}>
        <BudgetBar
          estimatedCostEur={totalBasketCostEur}
          budgetCapEur={config.weeklyBudgetEur}
          pantrySavingsEur={activePlan.totalPantrySavingsEur}
          sharedPerishables={activePlan.sharedPerishableCount}
          compact
        />
        {activePlan.budgetWarning ? (
          <View style={styles.warningBanner}>
            <Ionicons name="warning-outline" size={16} color={COLORS.warning} />
            <Text style={styles.warningText}>{activePlan.budgetWarning}</Text>
          </View>
        ) : null}
      </View>

      {/* Day Selector + View Toggle */}
      <View style={styles.controlsRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayStrip}
        >
          {DAYS_OF_WEEK.map((d) => {
            const active = selectedDay === d.index && viewMode === 'daily';
            const dayMeals = mealsByDay[d.index] ?? [];
            const hasBatch = dayMeals.some((m) => m.isBatchCook);
            return (
              <Pressable
                key={d.index}
                onPress={() => {
                  if (viewMode !== 'daily') setViewMode('daily');
                  handleSelectDay(d.index);
                }}
                style={[styles.dayPill, active && styles.dayPillActive]}
              >
                <Text
                  style={[
                    styles.dayPillLabel,
                    active && { color: COLORS.white },
                  ]}
                >
                  {d.short}
                </Text>
                {hasBatch ? (
                  <View
                    style={[
                      styles.batchDot,
                      active && { backgroundColor: '#FFD166' },
                    ]}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          onPress={() =>
            setViewMode((m) => (m === 'daily' ? 'week' : 'daily'))
          }
          style={styles.modeToggleBtn}
        >
          <Ionicons
            name={viewMode === 'daily' ? 'list-outline' : 'albums-outline'}
            size={15}
            color={COLORS.primary}
          />
          <Text style={styles.modeToggleText}>
            {viewMode === 'daily' ? 'Week' : 'Swipe'}
          </Text>
        </Pressable>
      </View>

      {/* Swipeable Daily Schedule OR Week Overview */}
      {viewMode === 'daily' ? (
        <View
          style={{ flex: 1 }}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && Math.abs(w - pagerWidth) > 2) {
              setPagerWidth(w);
            }
          }}
        >
          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleMomentumEnd}
            scrollEventThrottle={16}
          >
            {DAYS_OF_WEEK.map((day) => {
              const dayMeals = mealsByDay[day.index] ?? [];
              return (
                <ScrollView
                  key={day.index}
                  style={{ width: pagerWidth }}
                  contentContainerStyle={styles.dayPageContent}
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.dayHeaderRow}>
                    <View>
                      <Text style={styles.dayFullTitle}>
                        {day.full}
                        {day.tag ? ` · ${day.tag} Day` : ''}
                      </Text>
                      <Text style={TYPOGRAPHY.caption}>
                        Swipe left or right to browse the week
                      </Text>
                    </View>
                    <View style={styles.dayNavBtns}>
                      <Pressable
                        disabled={day.index === 0}
                        onPress={() =>
                          handleSelectDay(Math.max(0, day.index - 1) as DayIndex)
                        }
                        style={[
                          styles.arrowBtn,
                          day.index === 0 && { opacity: 0.35 },
                        ]}
                      >
                        <Ionicons
                          name="chevron-back"
                          size={16}
                          color={COLORS.text}
                        />
                      </Pressable>
                      <Pressable
                        disabled={day.index === 6}
                        onPress={() =>
                          handleSelectDay(Math.min(6, day.index + 1) as DayIndex)
                        }
                        style={[
                          styles.arrowBtn,
                          day.index === 6 && { opacity: 0.35 },
                        ]}
                      >
                        <Ionicons
                          name="chevron-forward"
                          size={16}
                          color={COLORS.text}
                        />
                      </Pressable>
                    </View>
                  </View>

                  {dayMeals.length === 0 ? (
                    <View style={styles.emptyCard}>
                      <Text style={TYPOGRAPHY.cardTitle}>
                        No meals scheduled for {day.full}
                      </Text>
                      <Text style={TYPOGRAPHY.bodyMuted}>
                        Tap Setup to enable meal slots or add kitchen equipment.
                      </Text>
                    </View>
                  ) : (
                    dayMeals.map(renderMealCard)
                  )}
                </ScrollView>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.weekListContent}
          showsVerticalScrollIndicator={false}
        >
          {DAYS_OF_WEEK.map((day) => {
            const dayMeals = mealsByDay[day.index] ?? [];
            return (
              <View key={day.index} style={styles.weekDayBlock}>
                <Text style={styles.weekDayTitle}>
                  {day.full}
                  {day.tag ? ` (${day.tag})` : ''}
                </Text>
                {dayMeals.map((meal) => {
                  const recipe = recipesById[meal.recipeId];
                  if (!recipe) return null;
                  return (
                    <Pressable
                      key={meal.id}
                      onPress={() => {
                        setViewMode('daily');
                        setSelectedDay(day.index);
                        setTimeout(
                          () =>
                            pagerRef.current?.scrollTo({
                              x: day.index * pagerWidth,
                              animated: false,
                            }),
                          40,
                        );
                      }}
                      style={styles.weekCompactRow}
                    >
                      <Text style={styles.weekSlotLabel}>
                        {MEAL_SLOT_META[meal.slot].shortLabel}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.weekRecipeTitle} numberOfLines={1}>
                          {recipe.title}
                        </Text>
                        {meal.batchLabel ? (
                          <Text style={styles.weekBatchHint}>
                            {meal.batchLabel}
                          </Text>
                        ) : meal.leftoverLabel ? (
                          <Text style={styles.weekLeftoverHint}>
                            {meal.leftoverLabel}
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={COLORS.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>
      )}

      <PlannerSetupSheet
        visible={setupOpen}
        onClose={() => setSetupOpen(false)}
        onOpenPantry={() => router.push('/(tabs)/pantry')}
      />

      <MealSwapModal
        meal={swapTarget}
        onClose={() => setSwapTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  brandKicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: COLORS.primary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  configBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  configBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    flex: 1,
    marginRight: 6,
  },
  budgetWrap: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.xs,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: '#F3D6A4',
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.warning,
    fontWeight: '600',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SPACING.lg,
    paddingRight: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  dayStrip: {
    gap: 6,
    paddingRight: SPACING.sm,
  },
  dayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dayPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayPillLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  batchDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
  },
  modeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  modeToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  dayPageContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 28,
    gap: SPACING.md,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  dayFullTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  dayNavBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  arrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
    ...SHADOW,
  },
  mealCardDone: {
    opacity: 0.72,
    backgroundColor: '#FAF9F6',
  },
  mealTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  slotPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSubtle,
  },
  slotPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: COLORS.textSecondary,
  },
  batchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accentSoft,
  },
  batchBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
  },
  leftoverBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.infoSoft,
  },
  leftoverBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.info,
  },
  doneToggle: {
    marginLeft: 'auto',
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceSubtle,
  },
  doneToggleActive: {
    backgroundColor: COLORS.primary,
  },
  mealBody: {
    gap: 3,
  },
  mealTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    letterSpacing: -0.2,
  },
  mealSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  metaChip: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  metaDot: {
    color: COLORS.textMuted,
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 4,
  },
  macroPill: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  pantryTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  pantryTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  mealActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  cookBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  cookBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
  },
  swapBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  weekListContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  weekDayBlock: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  weekDayTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 2,
  },
  weekCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  weekSlotLabel: {
    width: 68,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  weekRecipeTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  weekBatchHint: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
  },
  weekLeftoverHint: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.info,
  },
});
