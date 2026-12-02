import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { BudgetBar } from '../../src/components/BudgetBar';
import { AISLES, SUPERMARKET_MAP } from '../../src/data/database';
import { formatEur, formatMetricQuantity } from '../../src/engine/pricing';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../../src/theme/theme';
import type { ShoppingListItem, SupermarketId } from '../../src/types';

export default function ShopScreen() {
  const {
    config,
    activePlan,
    toggleShoppingItem,
    markItemAlreadyInPantry,
    restockLeftoversToPantry,
    manualExtras,
    addManualExtra,
    toggleManualExtra,
    removeManualExtra,
    clearCheckedShopItems,
    totalBasketCostEur,
    checkedBasketCostEur,
  } = useApp();

  const [groupBy, setGroupBy] = useState<'aisle' | 'store'>('aisle');
  const [pantryExpanded, setPantryExpanded] = useState(false);
  const [addingExtra, setAddingExtra] = useState(false);
  const [extraName, setExtraName] = useState('');
  const [extraPrice, setExtraPrice] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerHaptic = () => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const groupedSections = useMemo(() => {
    if (groupBy === 'aisle') {
      return AISLES.map((aisle) => ({
        key: aisle.id,
        title: aisle.label,
        subtitle: aisle.dutchLabel,
        accentColor: COLORS.primary,
        items: activePlan.shoppingItems.filter((i) => i.aisle === aisle.id),
      })).filter((s) => s.items.length > 0);
    }

    const stores = Array.from(
      new Set(activePlan.shoppingItems.map((i) => i.storeId)),
    ) as SupermarketId[];
    return stores.map((storeId) => {
      const info = SUPERMARKET_MAP[storeId];
      const items = activePlan.shoppingItems.filter(
        (i) => i.storeId === storeId,
      );
      const subtotal = items.reduce((s, i) => s + i.estimatedCostEur, 0);
      return {
        key: storeId,
        title: info?.name ?? storeId,
        subtitle: `${info?.maastrichtLocations[0] ?? 'Maastricht'} · ${formatEur(subtotal)}`,
        accentColor: info?.color ?? COLORS.primary,
        items,
      };
    });
  }, [activePlan.shoppingItems, groupBy]);

  const checkedCount =
    activePlan.shoppingItems.filter((i) => i.checked).length +
    manualExtras.filter((e) => e.checked).length;
  const totalCount = activePlan.shoppingItems.length + manualExtras.length;

  const handleAddExtra = () => {
    if (!extraName.trim()) return;
    const price = parseFloat(extraPrice.replace(',', '.')) || 1.5;
    addManualExtra({
      name: extraName.trim(),
      quantityLabel: '1 pack',
      estimatedCostEur: price,
    });
    setExtraName('');
    setExtraPrice('');
    setAddingExtra(false);
  };

  const handleRestockLeftovers = () => {
    const count = restockLeftoversToPantry();
    setToastMsg(
      count > 0
        ? `Moved unused pack leftovers from ${count} checked items into your Pantry for next week!`
        : 'Check off bought items first to log leftover pack portions into Pantry.',
    );
  };

  const renderShoppingRow = (item: ShoppingListItem) => {
    const store = SUPERMARKET_MAP[item.storeId];
    return (
      <Pressable
        key={item.ingredientId}
        onPress={() => {
          triggerHaptic();
          toggleShoppingItem(item.ingredientId);
        }}
        style={[styles.shopRow, item.checked && styles.shopRowChecked]}
      >
        <View
          style={[styles.checkbox, item.checked && styles.checkboxChecked]}
        >
          {item.checked ? (
            <Ionicons name="checkmark" size={16} color={COLORS.white} />
          ) : null}
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={[
              styles.itemName,
              item.checked && styles.itemNameChecked,
            ]}
          >
            {item.ingredientName}
          </Text>
          <Text style={styles.itemDutch} numberOfLines={1}>
            {item.packsToBuy} × {item.packLabel} · {item.storeProductName}
          </Text>

          <View style={styles.itemMetaRow}>
            {store ? (
              <View
                style={[styles.storePill, { backgroundColor: store.accentBg }]}
              >
                <Text style={[styles.storePillText, { color: store.color }]}>
                  {store.shortName}
                </Text>
              </View>
            ) : null}
            {item.usedInRecipes.length >= 2 ? (
              <Text style={styles.overlapText}>
                Shared across {item.usedInRecipes.length} meals (
                {Math.round(item.utilizationRatio * 100)}% used)
              </Text>
            ) : (
              <Text style={styles.needText}>
                Need {formatMetricQuantity(item.netToBuy, item.unit)}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.rightCol}>
          <Text
            style={[styles.itemPrice, item.checked && { color: COLORS.textMuted }]}
          >
            {formatEur(item.estimatedCostEur)}
          </Text>
          {!item.checked ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                triggerHaptic();
                markItemAlreadyInPantry(item.ingredientId);
                setToastMsg(`Moved ${item.ingredientName} to Pantry & updated basket.`);
              }}
              hitSlop={6}
              style={styles.haveItBtn}
            >
              <Text style={styles.haveItText}>Have it</Text>
            </Pressable>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Sticky Header + Live Basket Budget Bar */}
      <View style={styles.topSticky}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.kicker}>IN-STORE MODE · WORKS OFFLINE</Text>
            <Text style={TYPOGRAPHY.screenTitle}>
              Shopping List ({checkedCount}/{totalCount})
            </Text>
          </View>
          <Pressable
            onPress={() => setAddingExtra((v) => !v)}
            style={styles.addExtraToggle}
          >
            <Ionicons name="add" size={18} color={COLORS.primary} />
            <Text style={styles.addExtraToggleText}>Extra</Text>
          </Pressable>
        </View>

        <BudgetBar
          estimatedCostEur={totalBasketCostEur}
          budgetCapEur={config.weeklyBudgetEur}
          pantrySavingsEur={activePlan.totalPantrySavingsEur}
          checkedCostEur={checkedBasketCostEur}
          compact
        />

        <View style={styles.toolbar}>
          <View style={styles.segment}>
            <Pressable
              onPress={() => setGroupBy('aisle')}
              style={[
                styles.segmentBtn,
                groupBy === 'aisle' && styles.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  groupBy === 'aisle' && styles.segmentTextActive,
                ]}
              >
                By Aisle
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setGroupBy('store')}
              style={[
                styles.segmentBtn,
                groupBy === 'store' && styles.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  groupBy === 'store' && styles.segmentTextActive,
                ]}
              >
                By Store
              </Text>
            </Pressable>
          </View>

          {checkedCount > 0 ? (
            <Pressable
              onPress={handleRestockLeftovers}
              style={styles.restockBtn}
            >
              <Ionicons name="cube-outline" size={14} color={COLORS.primary} />
              <Text style={styles.restockBtnText}>Save Leftovers</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {toastMsg ? (
          <Pressable onPress={() => setToastMsg(null)} style={styles.toast}>
            <Text style={styles.toastText}>{toastMsg}</Text>
            <Ionicons name="close" size={15} color={COLORS.primaryDark} />
          </Pressable>
        ) : null}

        {addingExtra ? (
          <View style={styles.extraForm}>
            <Text style={TYPOGRAPHY.cardTitle}>Add Extra Supermarket Item</Text>
            <View style={styles.extraRow}>
              <TextInput
                value={extraName}
                onChangeText={setExtraName}
                placeholder="e.g. Coffee beans, Dishwasher tabs"
                placeholderTextColor={COLORS.textMuted}
                style={[styles.input, { flex: 1 }]}
              />
              <TextInput
                value={extraPrice}
                onChangeText={setExtraPrice}
                placeholder="€2.50"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="decimal-pad"
                style={[styles.input, { width: 78 }]}
              />
            </View>
            <Pressable onPress={handleAddExtra} style={styles.extraSaveBtn}>
              <Text style={styles.extraSaveText}>Add to Basket</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Manual / Nutrition-Suggested Extras */}
        {manualExtras.length > 0 ? (
          <View style={styles.aisleCard}>
            <View style={styles.aisleHeader}>
              <Text style={styles.aisleTitle}>Added Extras & Boosters</Text>
              <Text style={styles.aisleSub}>{manualExtras.length} items</Text>
            </View>
            {manualExtras.map((extra) => {
              const store = SUPERMARKET_MAP[extra.storeId];
              return (
                <Pressable
                  key={extra.id}
                  onPress={() => {
                    triggerHaptic();
                    toggleManualExtra(extra.id);
                  }}
                  style={[styles.shopRow, extra.checked && styles.shopRowChecked]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      extra.checked && styles.checkboxChecked,
                    ]}
                  >
                    {extra.checked ? (
                      <Ionicons name="checkmark" size={16} color={COLORS.white} />
                    ) : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.itemName,
                        extra.checked && styles.itemNameChecked,
                      ]}
                    >
                      {extra.name}
                    </Text>
                    <Text style={styles.itemDutch}>
                      {extra.quantityLabel} · {store?.shortName ?? extra.storeId}
                    </Text>
                  </View>
                  <Text style={styles.itemPrice}>
                    {formatEur(extra.estimatedCostEur)}
                  </Text>
                  <Pressable
                    onPress={() => removeManualExtra(extra.id)}
                    hitSlop={8}
                    style={{ paddingLeft: 6 }}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={18}
                      color={COLORS.textMuted}
                    />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Aisle or Store Sections */}
        {groupedSections.map((section) => {
          const remainingInSection = section.items.filter((i) => !i.checked).length;
          return (
            <View key={section.key} style={styles.aisleCard}>
              <View style={styles.aisleHeader}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.aisleTitle, { color: section.accentColor }]}
                  >
                    {section.title}
                  </Text>
                  <Text style={styles.aisleSub}>{section.subtitle}</Text>
                </View>
                <Text style={styles.aisleCount}>
                  {remainingInSection} left
                </Text>
              </View>
              {section.items.map(renderShoppingRow)}
            </View>
          );
        })}

        {/* Collapsible Pantry-Skipped Section */}
        <View style={styles.pantrySkipCard}>
          <Pressable
            onPress={() => setPantryExpanded((v) => !v)}
            style={styles.pantrySkipHeader}
          >
            <View style={styles.pantrySkipLeft}>
              <Ionicons name="leaf" size={18} color={COLORS.primary} />
              <View>
                <Text style={styles.pantrySkipTitle}>
                  Skipped — Already in Pantry (
                  {activePlan.pantryCoveredItems.length})
                </Text>
                <Text style={TYPOGRAPHY.caption}>
                  Saved {formatEur(activePlan.totalPantrySavingsEur)} automatically
                </Text>
              </View>
            </View>
            <Ionicons
              name={pantryExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={COLORS.primary}
            />
          </Pressable>

          {pantryExpanded ? (
            <View style={styles.pantrySkipBody}>
              {activePlan.pantryCoveredItems.length === 0 ? (
                <Text style={TYPOGRAPHY.bodyMuted}>
                  No active plan ingredients matched your pantry yet. Log items in the Pantry tab to save euros!
                </Text>
              ) : (
                activePlan.pantryCoveredItems.map((item) => (
                  <View key={item.ingredientId} style={styles.pantrySkipRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pantrySkipName}>
                        {item.ingredientName} ({item.dutchName})
                      </Text>
                      <Text style={TYPOGRAPHY.caption}>
                        Used {formatMetricQuantity(item.coveredByPantry, item.unit)} from pantry
                        {item.netToBuy > 0
                          ? ` · still buying ${formatMetricQuantity(item.netToBuy, item.unit)}`
                          : ' · 100% covered!'}
                      </Text>
                    </View>
                    <Text style={styles.savedAmt}>
                      -{formatEur(item.pantrySavedEur)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          ) : null}
        </View>

        {checkedCount > 0 ? (
          <Pressable
            onPress={clearCheckedShopItems}
            style={styles.resetCheckedBtn}
          >
            <Text style={styles.resetCheckedText}>Uncheck All Items</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topSticky: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
    gap: SPACING.sm,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.primary,
  },
  addExtraToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  addExtraToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.primary,
  },
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  restockBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 40,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  toastText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  extraForm: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  extraRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  extraSaveBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  extraSaveText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  aisleCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SHADOW,
  },
  aisleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    backgroundColor: '#FAF9F6',
    borderBottomWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  aisleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  aisleSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  aisleCount: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  shopRowChecked: {
    backgroundColor: '#FAF9F6',
    opacity: 0.65,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  itemNameChecked: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  itemDutch: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  storePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  storePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  overlapText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.accent,
  },
  needText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  haveItBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSubtle,
  },
  haveItText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  pantrySkipCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#C5E1D1',
    overflow: 'hidden',
  },
  pantrySkipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  pantrySkipLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  pantrySkipTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  pantrySkipBody: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  pantrySkipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderColor: '#CEE6D8',
  },
  pantrySkipName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  savedAmt: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },
  resetCheckedBtn: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  resetCheckedText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
});
