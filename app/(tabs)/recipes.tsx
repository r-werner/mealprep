import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Chip } from '../../src/components/Chip';
import { RecipeImportModal } from '../../src/components/RecipeImportModal';
import { EQUIPMENT_MAP, INGREDIENT_MAP } from '../../src/data/database';
import { computeRecipeNutritionPerServing } from '../../src/engine/nutrition';
import { recipeFitsEquipment } from '../../src/engine/planner';
import { estimateRecipeCostPerServing, formatEur } from '../../src/engine/pricing';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../../src/theme/theme';

type FilterId =
  | 'all'
  | 'custom'
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'fits_kitchen'
  | 'pantry_match'
  | 'low_effort'
  | 'batch';

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'custom', label: 'My Imports' },
  { id: 'fits_kitchen', label: 'Fits Kitchen' },
  { id: 'pantry_match', label: 'Uses Pantry' },
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
  { id: 'low_effort', label: '<15m Easy' },
  { id: 'batch', label: 'Batch Cook' },
];

export default function RecipesScreen() {
  const router = useRouter();
  const {
    allRecipes,
    customRecipes,
    config,
    pantry,
    deleteCustomRecipe,
  } = useApp();

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterId>('all');
  const [importOpen, setImportOpen] = useState(false);

  const pantryIds = useMemo(
    () => new Set(pantry.filter((p) => p.quantity > 0).map((p) => p.ingredientId)),
    [pantry],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRecipes.filter((recipe) => {
      if (activeFilter === 'custom' && !recipe.isCustom) return false;
      if (
        (activeFilter === 'breakfast' ||
          activeFilter === 'lunch' ||
          activeFilter === 'dinner' ||
          activeFilter === 'snack') &&
        !recipe.slots.includes(activeFilter)
      ) {
        return false;
      }
      if (
        activeFilter === 'fits_kitchen' &&
        !recipeFitsEquipment(recipe, config.availableEquipment)
      ) {
        return false;
      }
      if (
        activeFilter === 'pantry_match' &&
        !recipe.ingredients.some((i) => pantryIds.has(i.ingredientId))
      ) {
        return false;
      }
      if (activeFilter === 'low_effort' && recipe.effort !== 'low') {
        return false;
      }
      if (activeFilter === 'batch' && !recipe.batchFriendly) {
        return false;
      }

      if (!q) return true;
      const inTitle =
        recipe.title.toLowerCase().includes(q) ||
        recipe.dutchSubtitle.toLowerCase().includes(q) ||
        recipe.tags.some((t) => t.toLowerCase().includes(q));
      if (inTitle) return true;
      return recipe.ingredients.some((ing) => {
        const db = INGREDIENT_MAP[ing.ingredientId];
        return (
          db?.name.toLowerCase().includes(q) ||
          db?.dutchName.toLowerCase().includes(q) ||
          ing.customName?.toLowerCase().includes(q)
        );
      });
    });
  }, [allRecipes, activeFilter, search, config.availableEquipment, pantryIds]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>DUTCH STUDENT LIBRARY</Text>
          <Text style={TYPOGRAPHY.screenTitle}>
            Recipes ({allRecipes.length})
          </Text>
        </View>
        <Pressable
          onPress={() => setImportOpen(true)}
          style={styles.importBtn}
        >
          <Ionicons name="add-circle" size={18} color={COLORS.white} />
          <Text style={styles.importBtnText}>Import</Text>
        </Pressable>
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={17} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search spinach, curry, stamppot, tofu..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Filter Pills */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((f) => (
            <Chip
              key={f.id}
              label={
                f.id === 'custom' && customRecipes.length > 0
                  ? `${f.label} (${customRecipes.length})`
                  : f.label
              }
              selected={activeFilter === f.id}
              onPress={() => setActiveFilter(f.id)}
              compact
            />
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      >
        {/* Custom importer teaser card */}
        <Pressable
          onPress={() => setImportOpen(true)}
          style={styles.importTeaser}
        >
          <View style={styles.teaserIcon}>
            <Ionicons name="sparkles-outline" size={20} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={TYPOGRAPHY.cardTitle}>Import any recipe you love</Text>
            <Text style={TYPOGRAPHY.caption}>
              Paste a URL, TikTok/IG caption, or attach a screenshot — auto-priced for Maastricht stores
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
        </Pressable>

        {filtered.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={TYPOGRAPHY.cardTitle}>No matching recipes</Text>
            <Text style={TYPOGRAPHY.bodyMuted}>
              Try clearing your search filter or import your own recipe above.
            </Text>
          </View>
        ) : (
          filtered.map((recipe) => {
            const costPerServing = estimateRecipeCostPerServing(
              recipe,
              config.selectedSupermarkets,
            );
            const nutrition = computeRecipeNutritionPerServing(recipe);
            const fitsKitchen = recipeFitsEquipment(
              recipe,
              config.availableEquipment,
            );
            const pantryHits = recipe.ingredients.filter((i) =>
              pantryIds.has(i.ingredientId),
            ).length;

            const equipLabels = [
              ...recipe.equipment.map((e) => EQUIPMENT_MAP[e]?.shortLabel ?? e),
              ...(recipe.equipmentAnyOf?.length
                ? [
                    recipe.equipmentAnyOf
                      .map((e) => EQUIPMENT_MAP[e]?.shortLabel ?? e)
                      .join('/'),
                  ]
                : []),
            ];

            return (
              <Pressable
                key={recipe.id}
                onPress={() =>
                  router.push({
                    pathname: '/recipe/[id]',
                    params: { id: recipe.id },
                  })
                }
                style={styles.card}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle}>{recipe.title}</Text>
                      {recipe.isCustom ? (
                        <View style={styles.customPill}>
                          <Text style={styles.customPillText}>Imported</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.subtitle}>{recipe.dutchSubtitle}</Text>
                  </View>
                  <View style={styles.costBox}>
                    <Text style={styles.costValue}>
                      {formatEur(costPerServing)}
                    </Text>
                    <Text style={styles.costSub}>/serving</Text>
                  </View>
                </View>

                <Text style={styles.desc} numberOfLines={2}>
                  {recipe.description}
                </Text>

                <View style={styles.metaWrap}>
                  <Text style={styles.metaBadge}>
                    ⏱ {recipe.activePrepMinutes}m active
                  </Text>
                  <Text style={styles.metaBadge}>
                    {recipe.effort === 'low' ? 'Low effort' : 'Batch/Cook'}
                  </Text>
                  <Text style={styles.metaBadge}>
                    {nutrition.kcal} kcal · {Math.round(nutrition.protein)}g P
                  </Text>
                  {equipLabels.length > 0 ? (
                    <Text
                      style={[
                        styles.metaBadge,
                        !fitsKitchen && { color: COLORS.warning },
                      ]}
                    >
                      {equipLabels.join(', ')}
                      {!fitsKitchen ? ' (needs tool)' : ''}
                    </Text>
                  ) : (
                    <Text style={styles.metaBadge}>No-cook</Text>
                  )}
                </View>

                <View style={styles.cardFooter}>
                  {pantryHits > 0 ? (
                    <View style={styles.pantryBadge}>
                      <Ionicons name="leaf" size={12} color={COLORS.primary} />
                      <Text style={styles.pantryBadgeText}>
                        Uses {pantryHits} pantry items
                      </Text>
                    </View>
                  ) : (
                    <View />
                  )}

                  <View style={styles.footerRight}>
                    {recipe.isCustom ? (
                      <Pressable
                        onPress={() => deleteCustomRecipe(recipe.id)}
                        hitSlop={8}
                        style={styles.deleteMini}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={15}
                          color={COLORS.danger}
                        />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/cook/[id]',
                          params: {
                            id: recipe.id,
                            servings: String(recipe.baseServings),
                          },
                        })
                      }
                      style={styles.cookMiniBtn}
                    >
                      <Ionicons name="play" size={12} color={COLORS.primary} />
                      <Text style={styles.cookMiniText}>Cook</Text>
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <RecipeImportModal
        visible={importOpen}
        onClose={() => setImportOpen(false)}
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
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.primary,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  importBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  searchWrap: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  filterRow: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    gap: 6,
  },
  list: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 32,
    gap: SPACING.md,
  },
  importTeaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  teaserIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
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
  cardTop: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'flex-start',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  customPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accentSoft,
  },
  customPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.accent,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  costBox: {
    alignItems: 'flex-end',
  },
  costValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  costSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  desc: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  metaWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  pantryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pantryBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  deleteMini: {
    padding: 6,
  },
  cookMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  cookMiniText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
