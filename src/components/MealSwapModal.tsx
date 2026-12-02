import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getEligibleRecipesForSlot } from '../engine/planner';
import { estimateRecipeCostPerServing, formatEur } from '../engine/pricing';
import { useApp } from '../store/AppContext';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/theme';
import type { PlannedMeal } from '../types';

interface MealSwapModalProps {
  meal: PlannedMeal | null;
  onClose: () => void;
}

export function MealSwapModal({ meal, onClose }: MealSwapModalProps) {
  const { allRecipes, config, pantry, swapMeal } = useApp();

  const pantryIds = useMemo(
    () => new Set(pantry.filter((p) => p.quantity > 0).map((p) => p.ingredientId)),
    [pantry],
  );

  const alternatives = useMemo(() => {
    if (!meal) return [];
    const eligible = getEligibleRecipesForSlot(allRecipes, meal.slot, config, true);
    return eligible
      .filter((r) => r.id !== meal.recipeId)
      .map((r) => ({
        recipe: r,
        costPerServing: estimateRecipeCostPerServing(
          r,
          config.selectedSupermarkets,
        ),
        pantryHits: r.ingredients.filter((i) => pantryIds.has(i.ingredientId))
          .length,
      }))
      .sort((a, b) => a.costPerServing - b.costPerServing);
  }, [meal, allRecipes, config, pantryIds]);

  return (
    <Modal
      visible={meal !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <View>
            <Text style={TYPOGRAPHY.screenTitle}>Swap Meal</Text>
            <Text style={TYPOGRAPHY.caption}>
              Filtered to match your kitchen equipment
            </Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons name="close" size={22} color={COLORS.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.list}>
          {alternatives.map(({ recipe, costPerServing, pantryHits }) => (
            <Pressable
              key={recipe.id}
              onPress={() => {
                if (meal) {
                  swapMeal(meal.id, recipe.id);
                }
                onClose();
              }}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: COLORS.surfaceSubtle },
              ]}
            >
              <View style={styles.rowMain}>
                <Text style={TYPOGRAPHY.cardTitle}>{recipe.title}</Text>
                <Text style={styles.sub}>{recipe.dutchSubtitle}</Text>
                <View style={styles.badges}>
                  <Text style={styles.badge}>
                    {recipe.activePrepMinutes}m prep ·{' '}
                    {recipe.effort === 'low' ? 'Low effort' : 'Batch/Cook'}
                  </Text>
                  {pantryHits > 0 ? (
                    <Text style={[styles.badge, { color: COLORS.primary }]}>
                      Uses {pantryHits} pantry
                    </Text>
                  ) : null}
                  {recipe.batchFriendly ? (
                    <Text style={[styles.badge, { color: COLORS.accent }]}>
                      Batch-friendly
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.priceCol}>
                <Text style={styles.price}>{formatEur(costPerServing)}</Text>
                <Text style={styles.perServing}>/serving</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
  },
  rowMain: {
    flex: 1,
    gap: 3,
  },
  sub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  badge: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  price: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
  },
  perServing: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
});
