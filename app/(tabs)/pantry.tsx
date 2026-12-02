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
import { Ionicons } from '@expo/vector-icons';
import { INGREDIENT_MAP, INGREDIENTS } from '../../src/data/database';
import { parsePantryQuickAdd } from '../../src/engine/pantryParser';
import { formatEur, formatMetricQuantity } from '../../src/engine/pricing';
import { useApp } from '../../src/store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../../src/theme/theme';
import { Chip } from '../../src/components/Chip';
import type { Ingredient, PantryItem } from '../../src/types';

const QUICK_STAPLES: Array<{ id: string; label: string; qty: number }> = [
  { id: 'eggs', label: '6 Eggs', qty: 6 },
  { id: 'basmati_rice', label: '500g Rice', qty: 500 },
  { id: 'pasta_penne', label: '500g Pasta', qty: 500 },
  { id: 'rolled_oats', label: '400g Oats', qty: 400 },
  { id: 'olive_oil', label: '300ml Olive Oil', qty: 300 },
  { id: 'green_pesto', label: '½ Jar Pesto', qty: 95 },
  { id: 'frozen_spinach', label: '450g Frozen Spinach', qty: 450 },
  { id: 'peanut_butter', label: '250g Peanut Butter', qty: 250 },
  { id: 'yellow_onion', label: '3 Onions', qty: 3 },
  { id: 'garlic', label: '6 Garlic Cloves', qty: 6 },
];

export default function PantryScreen() {
  const {
    pantry,
    upsertPantryItem,
    removePantryItem,
    activePlan,
    regeneratePlan,
  } = useApp();

  const [quickInput, setQuickInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');

  const handleQuickAdd = () => {
    if (!quickInput.trim()) return;
    const res = parsePantryQuickAdd(quickInput);
    for (const m of res.matched) {
      upsertPantryItem(m.ingredient.id, m.quantity, 'add');
    }
    if (res.matched.length > 0) {
      const addedStr = res.matched
        .map(
          (m) =>
            `${formatMetricQuantity(m.quantity, m.unit)} ${m.ingredient.name}`,
        )
        .join(', ');
      setFeedback(
        res.unmatched.length > 0
          ? `Added ${addedStr}. Unrecognized: ${res.unmatched.join(', ')}`
          : `Added ${addedStr} — shopping list updated automatically!`,
      );
      setQuickInput('');
    } else {
      setFeedback(
        `Couldn't match "${res.unmatched.join(', ')}". Try names like "300g rice, 4 eggs, half a jar of pesto".`,
      );
    }
  };

  const groupedPantry = useMemo(() => {
    const groups: Record<'fridge' | 'freezer' | 'pantry', PantryItem[]> = {
      fridge: [],
      freezer: [],
      pantry: [],
    };
    for (const item of pantry) {
      const db = INGREDIENT_MAP[item.ingredientId];
      const bucket = db?.storage ?? 'pantry';
      groups[bucket].push(item);
    }
    return groups;
  }, [pantry]);

  const catalogMatches = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return [];
    return INGREDIENTS.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.dutchName.toLowerCase().includes(q) ||
        i.aliases.some((a) => a.toLowerCase().includes(q)),
    ).slice(0, 6);
  }, [catalogSearch]);

  const stepAmountFor = (ing: Ingredient): number => {
    if (ing.unit === 'pcs') return 1;
    if (ing.stores.lidl.packSize >= 500) return 100;
    return 50;
  };

  const renderGroup = (
    title: string,
    icon: keyof typeof Ionicons.glyphMap,
    items: PantryItem[],
  ) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.groupBlock}>
        <View style={styles.groupHeader}>
          <Ionicons name={icon} size={16} color={COLORS.primary} />
          <Text style={styles.groupTitle}>
            {title} ({items.length})
          </Text>
        </View>
        {items.map((item) => {
          const db = INGREDIENT_MAP[item.ingredientId];
          if (!db) return null;
          const step = stepAmountFor(db);
          const pack = db.stores.lidl.packSize;
          return (
            <View key={item.id} style={styles.pantryRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={TYPOGRAPHY.cardTitle}>{db.name}</Text>
                <Text style={TYPOGRAPHY.caption}>
                  {db.dutchName}
                  {db.isPerishable ? ' · Perishable' : ''}
                </Text>
              </View>

              <View style={styles.qtyControl}>
                <Pressable
                  onPress={() =>
                    upsertPantryItem(
                      item.ingredientId,
                      Math.max(0, item.quantity - step),
                      'set',
                    )
                  }
                  style={styles.qtyBtn}
                >
                  <Ionicons name="remove" size={16} color={COLORS.text} />
                </Pressable>
                <Text style={styles.qtyLabel}>
                  {formatMetricQuantity(item.quantity, item.unit)}
                </Text>
                <Pressable
                  onPress={() =>
                    upsertPantryItem(
                      item.ingredientId,
                      item.quantity + step,
                      'set',
                    )
                  }
                  style={styles.qtyBtn}
                >
                  <Ionicons name="add" size={16} color={COLORS.text} />
                </Pressable>
                <Pressable
                  onPress={() =>
                    upsertPantryItem(
                      item.ingredientId,
                      Math.round(pack * 0.5),
                      'set',
                    )
                  }
                  style={styles.halfBtn}
                >
                  <Text style={styles.halfBtnText}>½</Text>
                </Pressable>
                <Pressable
                  onPress={() => removePantryItem(item.id)}
                  hitSlop={8}
                  style={{ paddingLeft: 4 }}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={COLORS.textMuted}
                  />
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.kicker}>WHAT I ALREADY HAVE</Text>
          <Text style={TYPOGRAPHY.screenTitle}>Pantry & Fridge</Text>
          <Text style={TYPOGRAPHY.bodyMuted}>
            Items here are prioritized first when building your plan and subtracted from your supermarket list.
          </Text>
        </View>

        {/* Impact banner */}
        <View style={styles.savingsCard}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.savingsTitle}>
              Saving {formatEur(activePlan.totalPantrySavingsEur)} this week
            </Text>
            <Text style={styles.savingsSub}>
              {activePlan.pantryCoveredItems.length} shopping items covered or reduced from your pantry
            </Text>
          </View>
          <Pressable
            onPress={() => {
              regeneratePlan();
              setFeedback('Weekly plan regenerated to prioritize your pantry items!');
            }}
            style={styles.replanBtn}
          >
            <Ionicons name="sparkles" size={14} color={COLORS.white} />
            <Text style={styles.replanBtnText}>Prioritize</Text>
          </Pressable>
        </View>

        {/* Smart Quick-Add Bar */}
        <View style={styles.card}>
          <Text style={TYPOGRAPHY.cardTitle}>Smart Quick-Add</Text>
          <Text style={TYPOGRAPHY.caption}>
            Type naturally in English or Dutch with commas
          </Text>
          <TextInput
            value={quickInput}
            onChangeText={setQuickInput}
            placeholder="e.g. 300g rice, 4 eggs, olive oil, half a jar of pesto"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
            multiline
            onSubmitEditing={handleQuickAdd}
          />
          <Pressable onPress={handleQuickAdd} style={styles.addBtn}>
            <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />
            <Text style={styles.addBtnText}>Add to Pantry</Text>
          </Pressable>

          {feedback ? (
            <View style={styles.feedbackBox}>
              <Text style={styles.feedbackText}>{feedback}</Text>
            </View>
          ) : null}
        </View>

        {/* Quick-Tap Staples */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>1-TAP STUDENT STAPLES</Text>
          <View style={styles.chipWrap}>
            {QUICK_STAPLES.map((s) => {
              const owned = pantry.some((p) => p.ingredientId === s.id);
              return (
                <Chip
                  key={s.id}
                  label={s.label}
                  selected={owned}
                  compact
                  icon={owned ? 'checkmark' : 'add'}
                  onPress={() => {
                    upsertPantryItem(s.id, s.qty, 'add');
                    setFeedback(`Added ${s.label} to Pantry.`);
                  }}
                />
              );
            })}
          </View>
        </View>

        {/* Catalog Search Picker */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>BROWSE DUTCH INGREDIENT CATALOG</Text>
          <View style={styles.searchRow}>
            <Ionicons name="search" size={16} color={COLORS.textMuted} />
            <TextInput
              value={catalogSearch}
              onChangeText={setCatalogSearch}
              placeholder="Search kwark, paksoi, kipfilet, spinach..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            {catalogSearch ? (
              <Pressable onPress={() => setCatalogSearch('')}>
                <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
              </Pressable>
            ) : null}
          </View>
          {catalogMatches.map((ing) => (
            <Pressable
              key={ing.id}
              onPress={() => {
                const pack = ing.stores.lidl.packSize;
                upsertPantryItem(ing.id, Math.max(1, Math.round(pack * 0.5)), 'add');
                setCatalogSearch('');
                setFeedback(
                  `Added ${formatMetricQuantity(
                    Math.max(1, Math.round(pack * 0.5)),
                    ing.unit,
                  )} ${ing.name} to Pantry.`,
                );
              }}
              style={styles.catalogRow}
            >
              <View>
                <Text style={TYPOGRAPHY.cardTitle}>{ing.name}</Text>
                <Text style={TYPOGRAPHY.caption}>
                  {ing.dutchName} · pack {ing.stores.lidl.packLabel}
                </Text>
              </View>
              <Text style={styles.addLink}>+ Add ½ pack</Text>
            </Pressable>
          ))}
        </View>

        {/* Current Inventory */}
        {pantry.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="cube-outline" size={32} color={COLORS.textMuted} />
            <Text style={TYPOGRAPHY.cardTitle}>Your pantry is empty</Text>
            <Text style={TYPOGRAPHY.bodyMuted}>
              Add ingredients you already have to cut your weekly grocery bill.
            </Text>
          </View>
        ) : (
          <>
            {renderGroup('Fridge & Fresh', 'thermometer-outline', groupedPantry.fridge)}
            {renderGroup('Freezer', 'snow-outline', groupedPantry.freezer)}
            {renderGroup('Dry Pantry & Oils', 'basket-outline', groupedPantry.pantry)}
          </>
        )}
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
  header: {
    gap: 4,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.primary,
  },
  savingsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  savingsTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  savingsSub: {
    fontSize: 12,
    color: COLORS.primaryDark,
  },
  replanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  replanBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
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
  input: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    minHeight: 54,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  feedbackBox: {
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primarySoft,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primaryDark,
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
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.bg,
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
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  addLink: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  groupBlock: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groupTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  pantryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    minWidth: 46,
    textAlign: 'center',
  },
  halfBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primarySoft,
  },
  halfBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
