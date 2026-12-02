import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SUPERMARKET_MAP } from '../../src/data/database';
import { formatEur } from '../../src/engine/pricing';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../../src/theme/theme';

type TrendMetric = 'vegServings' | 'protein' | 'fiber' | 'ironMg' | 'spend';

const METRIC_TABS: Array<{
  id: TrendMetric;
  label: string;
  unit: string;
  target: number;
}> = [
  { id: 'vegServings', label: 'Veg', unit: 'srv/d', target: 3.5 },
  { id: 'protein', label: 'Protein', unit: 'g/d', target: 70 },
  { id: 'fiber', label: 'Fiber', unit: 'g/d', target: 28 },
  { id: 'ironMg', label: 'Iron', unit: 'mg/d', target: 12 },
  { id: 'spend', label: 'Spend', unit: '€/wk', target: 40 },
];

export default function NutritionScreen() {
  const {
    currentWeekNutrition,
    nutritionHistory,
    multiWeekSummary,
    nutritionRecommendations,
    addSuggestedIngredientToShop,
    archiveCurrentWeekNutrition,
  } = useApp();

  const [trendMetric, setTrendMetric] = useState<TrendMetric>('vegServings');
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [archivedToast, setArchivedToast] = useState(false);

  const rollingWeeks = [currentWeekNutrition, ...nutritionHistory]
    .slice(0, 4)
    .reverse();

  const activeTabMeta =
    METRIC_TABS.find((m) => m.id === trendMetric) ?? METRIC_TABS[0];

  const getMetricValue = (
    week: typeof currentWeekNutrition,
    metric: TrendMetric,
  ): number => {
    if (metric === 'spend') return week.estimatedSpendEur;
    return week.dailyAverage[metric];
  };

  const maxBarVal = Math.max(
    activeTabMeta.target * 1.15,
    ...rollingWeeks.map((w) => getMetricValue(w, trendMetric)),
  );

  const { rollingAverage, macroSplitPct, varietyScore, weeksIncluded } =
    multiWeekSummary;

  const microRows = [
    {
      label: 'Vegetables',
      value: `${rollingAverage.vegServings} / 3.5 servings`,
      ratio: Math.min(1, rollingAverage.vegServings / 3.5),
      color: COLORS.primary,
    },
    {
      label: 'Dietary Fiber',
      value: `${rollingAverage.fiber}g / 28g`,
      ratio: Math.min(1, rollingAverage.fiber / 28),
      color: '#2E7D5B',
    },
    {
      label: 'Iron (Study Focus)',
      value: `${rollingAverage.ironMg}mg / 12mg`,
      ratio: Math.min(1, rollingAverage.ironMg / 12),
      color: COLORS.accent,
    },
    {
      label: 'Healthy Fats',
      value: `${rollingAverage.healthyFatServings} / 1.5 servings`,
      ratio: Math.min(1, rollingAverage.healthyFatServings / 1.5),
      color: COLORS.warning,
    },
    {
      label: 'Whole-Food Variety',
      value: `${rollingAverage.uniqueWholeFoods} unique ingredients/wk`,
      ratio: Math.min(1, rollingAverage.uniqueWholeFoods / 16),
      color: COLORS.info,
    },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>ROLLING {weeksIncluded}-WEEK BALANCE</Text>
            <Text style={TYPOGRAPHY.screenTitle}>Nutrition & Variety</Text>
            <Text style={TYPOGRAPHY.bodyMuted}>
              Big-picture multi-week nutrition — no daily macro stress.
            </Text>
          </View>
          <View style={styles.scoreBadge}>
            <Text style={styles.scoreNum}>{varietyScore}</Text>
            <Text style={styles.scoreLabel}>Balance</Text>
          </View>
        </View>

        {/* Rolling Macros Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={TYPOGRAPHY.sectionTitle}>
              Daily Macro Average ({weeksIncluded}-Week Rolling)
            </Text>
            <Text style={styles.kcalBadge}>
              ~{rollingAverage.kcal} kcal/day
            </Text>
          </View>

          {/* Stacked Bar */}
          <View style={styles.macroBar}>
            <View
              style={[
                styles.macroSeg,
                { flex: macroSplitPct.protein, backgroundColor: COLORS.primary },
              ]}
            />
            <View
              style={[
                styles.macroSeg,
                { flex: macroSplitPct.carbs, backgroundColor: COLORS.warning },
              ]}
            />
            <View
              style={[
                styles.macroSeg,
                { flex: macroSplitPct.fat, backgroundColor: COLORS.accent },
              ]}
            />
          </View>

          <View style={styles.macroGrid}>
            <View style={styles.macroBox}>
              <View style={[styles.dot, { backgroundColor: COLORS.primary }]} />
              <Text style={styles.macroName}>Protein</Text>
              <Text style={styles.macroVal}>{rollingAverage.protein}g</Text>
              <Text style={TYPOGRAPHY.caption}>{macroSplitPct.protein}%</Text>
            </View>
            <View style={styles.macroBox}>
              <View style={[styles.dot, { backgroundColor: COLORS.warning }]} />
              <Text style={styles.macroName}>Carbs</Text>
              <Text style={styles.macroVal}>{rollingAverage.carbs}g</Text>
              <Text style={TYPOGRAPHY.caption}>{macroSplitPct.carbs}%</Text>
            </View>
            <View style={styles.macroBox}>
              <View style={[styles.dot, { backgroundColor: COLORS.accent }]} />
              <Text style={styles.macroName}>Fats</Text>
              <Text style={styles.macroVal}>{rollingAverage.fat}g</Text>
              <Text style={TYPOGRAPHY.caption}>{macroSplitPct.fat}%</Text>
            </View>
          </View>
        </View>

        {/* Multi-Week Rolling Bar Chart */}
        <View style={styles.card}>
          <Text style={TYPOGRAPHY.sectionTitle}>Multi-Week Trend</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.metricTabs}
          >
            {METRIC_TABS.map((tab) => {
              const active = trendMetric === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setTrendMetric(tab.id)}
                  style={[styles.metricTab, active && styles.metricTabActive]}
                >
                  <Text
                    style={[
                      styles.metricTabText,
                      active && { color: COLORS.white },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.chartArea}>
            {rollingWeeks.map((week) => {
              const val = getMetricValue(week, trendMetric);
              const pct = Math.max(8, Math.round((val / maxBarVal) * 100));
              const meetsTarget =
                trendMetric === 'spend'
                  ? val <= activeTabMeta.target
                  : val >= activeTabMeta.target * 0.82;
              return (
                <View key={week.id} style={styles.barCol}>
                  <Text style={styles.barValue}>
                    {trendMetric === 'spend' ? `€${Math.round(val)}` : val}
                  </Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${pct}%`,
                          backgroundColor: week.isCurrent
                            ? COLORS.primary
                            : meetsTarget
                              ? '#8CC5A8'
                              : '#E6B980',
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.barLabel,
                      week.isCurrent && {
                        color: COLORS.primary,
                        fontWeight: '800',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {week.isCurrent ? 'This Wk' : week.weekLabel.replace(' Weeks Ago', 'w ago').replace('Last Week', 'Last Wk')}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={TYPOGRAPHY.caption}>
            Target benchmark: {activeTabMeta.target} {activeTabMeta.unit}
          </Text>
        </View>

        {/* Micronutrients & Variety */}
        <View style={styles.card}>
          <Text style={TYPOGRAPHY.sectionTitle}>
            Micronutrient & Variety Check
          </Text>
          {microRows.map((row) => (
            <View key={row.label} style={styles.microRow}>
              <View style={styles.microTop}>
                <Text style={styles.microLabel}>{row.label}</Text>
                <Text style={styles.microVal}>{row.value}</Text>
              </View>
              <View style={styles.microTrack}>
                <View
                  style={[
                    styles.microFill,
                    {
                      width: `${Math.round(row.ratio * 100)}%`,
                      backgroundColor: row.color,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>

        {/* Smart Gap Flags & Cheap Supermarket Additions */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            SMART BOOSTERS FROM MAASTRICHT STORES
          </Text>
          {nutritionRecommendations.length === 0 ? (
            <View style={styles.allGoodCard}>
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={COLORS.primary}
              />
              <View style={{ flex: 1 }}>
                <Text style={TYPOGRAPHY.cardTitle}>
                  Great multi-week balance!
                </Text>
                <Text style={TYPOGRAPHY.bodyMuted}>
                  Your vegetables, protein, fiber, iron, and healthy fats are all on track.
                </Text>
              </View>
            </View>
          ) : (
            nutritionRecommendations.map((rec) => {
              const store = SUPERMARKET_MAP[rec.storeId];
              const isAdded = Boolean(addedIds[rec.id]);
              return (
                <View key={rec.id} style={styles.recCard}>
                  <View style={styles.recHeader}>
                    <Ionicons
                      name={
                        rec.severity === 'warning'
                          ? 'alert-circle'
                          : 'bulb-outline'
                      }
                      size={18}
                      color={
                        rec.severity === 'warning'
                          ? COLORS.warning
                          : COLORS.primary
                      }
                    />
                    <Text style={styles.recTitle}>{rec.title}</Text>
                  </View>
                  <Text style={TYPOGRAPHY.bodyMuted}>{rec.detail}</Text>
                  <View style={styles.recActionRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recProduct}>{rec.productNameNl}</Text>
                      <Text style={TYPOGRAPHY.caption}>
                        {rec.packLabel} · {store?.name ?? rec.storeId} ·{' '}
                        <Text style={{ fontWeight: '800', color: COLORS.primary }}>
                          {formatEur(rec.priceEur)}
                        </Text>
                        {rec.fitsRemainingBudget
                          ? ' · Fits remaining budget'
                          : ''}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        addSuggestedIngredientToShop(rec.suggestedIngredientId);
                        setAddedIds((p) => ({ ...p, [rec.id]: true }));
                      }}
                      disabled={isAdded}
                      style={[
                        styles.recAddBtn,
                        isAdded && styles.recAddBtnDone,
                      ]}
                    >
                      <Ionicons
                        name={isAdded ? 'checkmark' : 'cart-outline'}
                        size={14}
                        color={isAdded ? COLORS.primary : COLORS.white}
                      />
                      <Text
                        style={[
                          styles.recAddText,
                          isAdded && { color: COLORS.primary },
                        ]}
                      >
                        {isAdded ? 'Added' : 'Add to Shop'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Archive Current Week */}
        <Pressable
          onPress={() => {
            archiveCurrentWeekNutrition();
            setArchivedToast(true);
          }}
          style={styles.archiveBtn}
        >
          <Ionicons name="archive-outline" size={17} color={COLORS.primary} />
          <Text style={styles.archiveBtnText}>
            {archivedToast
              ? 'Logged this week to multi-week history!'
              : 'Log This Week to Rolling History'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 36,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.primary,
  },
  scoreBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNum: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.white,
    lineHeight: 24,
  },
  scoreLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#CFE8DA',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
    ...SHADOW,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  kcalBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  macroBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    gap: 2,
  },
  macroSeg: {
    height: '100%',
  },
  macroGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  macroBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: SPACING.sm + 2,
    alignItems: 'center',
    gap: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 2,
  },
  macroName: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  macroVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  metricTabs: {
    gap: 6,
  },
  metricTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  metricTabActive: {
    backgroundColor: COLORS.primary,
  },
  metricTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 148,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  barValue: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  barTrack: {
    flex: 1,
    width: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSubtle,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: RADIUS.sm,
  },
  barLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  microRow: {
    gap: 5,
  },
  microTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  microLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  microVal: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  microTrack: {
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceSubtle,
    overflow: 'hidden',
  },
  microFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
  },
  allGoodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  recCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
    ...SHADOW,
  },
  recHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  recActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  recProduct: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  recAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  recAddBtnDone: {
    backgroundColor: COLORS.primarySoft,
  },
  recAddText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  archiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  archiveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
