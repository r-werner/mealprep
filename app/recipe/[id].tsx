import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  EQUIPMENT_MAP,
  INGREDIENT_MAP,
  SUPERMARKETS,
} from '../../src/data/database';
import { computeRecipeNutritionPerServing } from '../../src/engine/nutrition';
import {
  estimateRecipeCostPerServing,
  formatEur,
  formatMetricQuantity,
} from '../../src/engine/pricing';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../../src/theme/theme';

export default function RecipeDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; servings?: string }>();
  const { recipesById, pantry, config } = useApp();

  const recipe = params.id ? recipesById[params.id] : undefined;
  const initialServings = Math.max(
    1,
    parseInt(params.servings ?? '', 10) || recipe?.baseServings || 2,
  );
  const [servings, setServings] = useState(initialServings);

  const pantryByIng = useMemo(
    () => new Map(pantry.map((p) => [p.ingredientId, p.quantity])),
    [pantry],
  );

  if (!recipe) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.notFound}>
          <Text style={TYPOGRAPHY.screenTitle}>Recipe not found</Text>
          <Pressable onPress={() => router.back()} style={styles.backPill}>
            <Text style={styles.backPillText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const scale = servings / Math.max(1, recipe.baseServings);
  const nutrition = computeRecipeNutritionPerServing(recipe);

  const storeEstimates = SUPERMARKETS.map((s) => ({
    store: s,
    perServing: estimateRecipeCostPerServing(recipe, [s.id]),
    selected: config.selectedSupermarkets.includes(s.id),
  }));

  const equipLabels = [
    ...recipe.equipment.map((e) => EQUIPMENT_MAP[e]?.label ?? e),
    ...(recipe.equipmentAnyOf?.length
      ? [
          `Either: ${recipe.equipmentAnyOf
            .map((e) => EQUIPMENT_MAP[e]?.shortLabel ?? e)
            .join(' or ')}`,
        ]
      : []),
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.navBtn} hitSlop={8}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <Text style={styles.topBarTitle} numberOfLines={1}>
          {recipe.title}
        </Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={TYPOGRAPHY.heroTitle}>{recipe.title}</Text>
          <Text style={styles.subtitle}>{recipe.dutchSubtitle}</Text>
          <Text style={TYPOGRAPHY.bodyMuted}>{recipe.description}</Text>

          <View style={styles.pillRow}>
            <View style={styles.infoPill}>
              <Ionicons name="time-outline" size={14} color={COLORS.primary} />
              <Text style={styles.infoPillText}>
                {recipe.activePrepMinutes}m active · {recipe.totalMinutes}m total
              </Text>
            </View>
            <View style={styles.infoPill}>
              <Ionicons name="flame-outline" size={14} color={COLORS.accent} />
              <Text style={styles.infoPillText}>
                {recipe.effort === 'low' ? 'Low Effort' : 'Batch / Cook'}
              </Text>
            </View>
            {recipe.batchFriendly ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Keeps {recipe.leftoverDays} days
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Nutrition per serving */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>PER SERVING NUTRITION</Text>
          <View style={styles.macroRow}>
            <View style={styles.macroCell}>
              <Text style={styles.macroVal}>{nutrition.kcal}</Text>
              <Text style={TYPOGRAPHY.caption}>kcal</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={styles.macroVal}>{nutrition.protein}g</Text>
              <Text style={TYPOGRAPHY.caption}>Protein</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={styles.macroVal}>{nutrition.carbs}g</Text>
              <Text style={TYPOGRAPHY.caption}>Carbs</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={styles.macroVal}>{nutrition.fat}g</Text>
              <Text style={TYPOGRAPHY.caption}>Fat</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={styles.macroVal}>{nutrition.fiber}g</Text>
              <Text style={TYPOGRAPHY.caption}>Fiber</Text>
            </View>
          </View>
        </View>

        {/* Maastricht Store Price Tiers */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>
            ESTIMATED COST / SERVING BY STORE
          </Text>
          <View style={styles.storeGrid}>
            {storeEstimates.map(({ store, perServing, selected }) => (
              <View
                key={store.id}
                style={[
                  styles.storeTile,
                  selected && {
                    borderColor: store.color,
                    backgroundColor: store.accentBg,
                  },
                ]}
              >
                <Text style={[styles.storeName, { color: store.color }]}>
                  {store.shortName}
                </Text>
                <Text style={styles.storePrice}>{formatEur(perServing)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Equipment */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>KITCHEN EQUIPMENT</Text>
          <Text style={TYPOGRAPHY.body}>
            {equipLabels.length > 0
              ? equipLabels.join(' · ')
              : 'No cooking equipment needed (assemble only)'}
          </Text>
        </View>

        {/* Scaled Metric Ingredients */}
        <View style={styles.card}>
          <View style={styles.scaleHeader}>
            <Text style={TYPOGRAPHY.sectionTitle}>Ingredients (Metric)</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => setServings((s) => Math.max(1, s - 1))}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={COLORS.text} />
              </Pressable>
              <Text style={styles.servingNum}>{servings} srv</Text>
              <Pressable
                onPress={() => setServings((s) => Math.min(12, s + 1))}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.text} />
              </Pressable>
            </View>
          </View>

          {recipe.ingredients.map((ing, idx) => {
            const db = INGREDIENT_MAP[ing.ingredientId];
            const scaledQty = ing.amount * scale;
            const haveQty = pantryByIng.get(ing.ingredientId) ?? 0;
            const hasEnough = haveQty >= scaledQty;

            return (
              <View key={`${ing.ingredientId}-${idx}`} style={styles.ingRow}>
                <Text style={styles.ingQty}>
                  {formatMetricQuantity(scaledQty, ing.unit)}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ingName}>
                    {db ? db.name : ing.customName}
                    {ing.prepNote ? `, ${ing.prepNote}` : ''}
                  </Text>
                  {db ? (
                    <Text style={TYPOGRAPHY.caption}>{db.dutchName}</Text>
                  ) : null}
                </View>
                {haveQty > 0 ? (
                  <View style={styles.inPantryPill}>
                    <Text style={styles.inPantryText}>
                      {hasEnough ? 'In Pantry' : 'Partial'}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Steps */}
        <View style={styles.card}>
          <Text style={TYPOGRAPHY.sectionTitle}>Preparation Steps</Text>
          {recipe.steps.map((step) => (
            <View key={step.order} style={styles.stepItem}>
              <View style={styles.stepCircle}>
                <Text style={styles.stepCircleText}>{step.order}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={TYPOGRAPHY.body}>{step.instruction}</Text>
                <View style={styles.stepTags}>
                  {step.timerSeconds ? (
                    <Text style={styles.timerBadge}>
                      ⏱ {Math.round(step.timerSeconds / 60)} min timer in Cook Mode
                    </Text>
                  ) : null}
                  {step.tempC ? (
                    <Text style={styles.tempBadge}>{step.tempC}°C</Text>
                  ) : null}
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/cook/[id]',
              params: { id: recipe.id, servings: String(servings) },
            })
          }
          style={styles.cookCta}
        >
          <Ionicons name="play-circle" size={22} color={COLORS.white} />
          <Text style={styles.cookCtaText}>
            Start Hands-Free Cook Mode ({servings}{' '}
            {servings === 1 ? 'portion' : 'portions'})
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  backPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  backPillText: {
    color: COLORS.white,
    fontWeight: '700',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginHorizontal: SPACING.sm,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  hero: {
    gap: 6,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: 4,
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  infoPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
    ...SHADOW,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
  },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  macroCell: {
    alignItems: 'center',
    flex: 1,
  },
  macroVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  storeGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  storeTile: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 2,
  },
  storeName: {
    fontSize: 12,
    fontWeight: '800',
  },
  storePrice: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  scaleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  servingNum: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    minWidth: 44,
    textAlign: 'center',
  },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  ingQty: {
    width: 60,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  ingName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  inPantryPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  inPantryText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepCircleText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.white,
  },
  stepTags: {
    flexDirection: 'row',
    gap: 8,
  },
  timerBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
  },
  tempBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warning,
  },
  footer: {
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  cookCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
  },
  cookCtaText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
});
