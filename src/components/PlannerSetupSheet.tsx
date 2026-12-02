import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  EQUIPMENT_LIST,
  MEAL_SLOT_META,
  OCCASIONS,
  SUPERMARKETS,
} from '../data/database';
import { recipeFitsEquipment } from '../engine/planner';
import { formatEur } from '../engine/pricing';
import { useApp } from '../store/AppContext';
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from '../theme/theme';
import { Chip } from './Chip';
import type {
  EffortPreference,
  EquipmentId,
  MealSlot,
  OccasionType,
  PlannerConfig,
  SupermarketId,
} from '../types';

interface PlannerSetupSheetProps {
  visible: boolean;
  onClose: () => void;
  onOpenPantry?: () => void;
}

const BUDGET_PRESETS = [25, 35, 45, 60];

const EFFORT_OPTIONS: Array<{
  id: EffortPreference;
  label: string;
  sub: string;
}> = [
  { id: 'low', label: 'Low Effort', sub: '<15m, no/low cook' },
  { id: 'mixed', label: 'Mix Both', sub: 'Sun/Wed batch + fast' },
  { id: 'high', label: 'Batch & Cook', sub: 'Sauces, oven, batch' },
];

export function PlannerSetupSheet({
  visible,
  onClose,
  onOpenPantry,
}: PlannerSetupSheetProps) {
  const { config, updateConfig, regeneratePlan, allRecipes, pantry } = useApp();
  const [draft, setDraft] = useState<PlannerConfig>(config);
  const [budgetText, setBudgetText] = useState(String(config.weeklyBudgetEur));

  React.useEffect(() => {
    if (visible) {
      setDraft(config);
      setBudgetText(String(config.weeklyBudgetEur));
    }
  }, [visible, config]);

  const compatibleCount = useMemo(
    () =>
      allRecipes.filter((r) => recipeFitsEquipment(r, draft.availableEquipment))
        .length,
    [allRecipes, draft.availableEquipment],
  );

  const setBudget = (val: number) => {
    const clamped = Math.max(10, Math.min(250, Math.round(val)));
    setDraft((prev) => ({ ...prev, weeklyBudgetEur: clamped }));
    setBudgetText(String(clamped));
  };

  const toggleStore = (id: SupermarketId) => {
    setDraft((prev) => {
      const exists = prev.selectedSupermarkets.includes(id);
      if (exists && prev.selectedSupermarkets.length === 1) return prev;
      return {
        ...prev,
        selectedSupermarkets: exists
          ? prev.selectedSupermarkets.filter((s) => s !== id)
          : [...prev.selectedSupermarkets, id],
      };
    });
  };

  const toggleEquipment = (id: EquipmentId) => {
    setDraft((prev) => {
      const exists = prev.availableEquipment.includes(id);
      return {
        ...prev,
        availableEquipment: exists
          ? prev.availableEquipment.filter((e) => e !== id)
          : [...prev.availableEquipment, id],
      };
    });
  };

  const toggleSlot = (slot: MealSlot) => {
    setDraft((prev) => {
      const nextSlots = {
        ...prev.enabledSlots,
        [slot]: !prev.enabledSlots[slot],
      };
      const anyEnabled = Object.values(nextSlots).some(Boolean);
      if (!anyEnabled) return prev;
      return { ...prev, enabledSlots: nextSlots };
    });
  };

  const selectOccasion = (occ: OccasionType) => {
    const meta = OCCASIONS.find((o) => o.id === occ);
    setDraft((prev) => ({
      ...prev,
      occasion: occ,
      peopleCount:
        occ === 'exam_week'
          ? 1
          : occ === 'roommate_dinner'
            ? Math.max(2, prev.peopleCount)
            : meta?.suggestedPeople ?? prev.peopleCount,
    }));
  };

  const handleGenerate = () => {
    updateConfig(draft);
    regeneratePlan(draft);
    onClose();
  };

  const selectedStoreBranches = SUPERMARKETS.filter((s) =>
    draft.selectedSupermarkets.includes(s.id),
  )
    .map((s) => `${s.shortName} (${s.maastrichtLocations[0]})`)
    .join(' · ');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <View>
            <Text style={TYPOGRAPHY.screenTitle}>Configure Your Week</Text>
            <Text style={TYPOGRAPHY.caption}>
              Maastricht supermarkets · strict euro cap
            </Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons name="close" size={22} color={COLORS.text} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Dynamic Weekly Budget */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>1. WEEKLY BUDGET CAP (€)</Text>
            <View style={styles.budgetInputCard}>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => setBudget(draft.weeklyBudgetEur - 5)}
              >
                <Ionicons name="remove" size={20} color={COLORS.text} />
              </Pressable>
              <View style={styles.euroFieldWrap}>
                <Text style={styles.euroSymbol}>€</Text>
                <TextInput
                  value={budgetText}
                  onChangeText={(txt) => {
                    setBudgetText(txt.replace(/[^0-9]/g, ''));
                    const parsed = parseInt(txt.replace(/[^0-9]/g, ''), 10);
                    if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 250) {
                      setDraft((prev) => ({ ...prev, weeklyBudgetEur: parsed }));
                    }
                  }}
                  onBlur={() => setBudgetText(String(draft.weeklyBudgetEur))}
                  keyboardType="number-pad"
                  style={styles.euroInput}
                  maxLength={3}
                  accessibilityLabel="Weekly euro budget"
                />
              </View>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => setBudget(draft.weeklyBudgetEur + 5)}
              >
                <Ionicons name="add" size={20} color={COLORS.text} />
              </Pressable>
            </View>
            <View style={styles.chipRow}>
              {BUDGET_PRESETS.map((amount) => (
                <Chip
                  key={amount}
                  label={`€${amount}`}
                  selected={draft.weeklyBudgetEur === amount}
                  onPress={() => setBudget(amount)}
                  compact
                />
              ))}
              <Text style={styles.perDayHint}>
                ≈ {formatEur(draft.weeklyBudgetEur / 7)}/day
              </Text>
            </View>
          </View>

          {/* 2. Maastricht Supermarket Selector */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>2. MAASTRICHT SUPERMARKETS</Text>
            <View style={styles.chipRow}>
              {SUPERMARKETS.map((store) => {
                const selected = draft.selectedSupermarkets.includes(store.id);
                return (
                  <Chip
                    key={store.id}
                    label={store.name}
                    selected={selected}
                    activeColor={store.color}
                    activeBg={store.accentBg}
                    onPress={() => toggleStore(store.id)}
                    icon={selected ? 'checkmark-circle' : 'storefront-outline'}
                  />
                );
              })}
            </View>
            <Text style={styles.helperText}>
              Nearest tiers: {selectedStoreBranches}
            </Text>
          </View>

          {/* 3. Household & Occasion */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>3. HOUSEHOLD & OCCASION</Text>
            <View style={styles.peopleCard}>
              <View>
                <Text style={TYPOGRAPHY.cardTitle}>People eating</Text>
                <Text style={TYPOGRAPHY.caption}>
                  Scales all recipe amounts & supermarket packs
                </Text>
              </View>
              <View style={styles.peopleStepper}>
                <Pressable
                  style={styles.smallStepBtn}
                  onPress={() =>
                    setDraft((p) => ({
                      ...p,
                      peopleCount: Math.max(1, p.peopleCount - 1),
                    }))
                  }
                >
                  <Ionicons name="remove" size={18} color={COLORS.text} />
                </Pressable>
                <Text style={styles.peopleCount}>{draft.peopleCount}</Text>
                <Pressable
                  style={styles.smallStepBtn}
                  onPress={() =>
                    setDraft((p) => ({
                      ...p,
                      peopleCount: Math.min(8, p.peopleCount + 1),
                    }))
                  }
                >
                  <Ionicons name="add" size={18} color={COLORS.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.occasionList}>
              {OCCASIONS.map((occ) => {
                const selected = draft.occasion === occ.id;
                return (
                  <Pressable
                    key={occ.id}
                    onPress={() => selectOccasion(occ.id)}
                    style={[
                      styles.occasionCard,
                      selected && styles.occasionCardActive,
                    ]}
                  >
                    <Ionicons
                      name={occ.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={selected ? COLORS.primary : COLORS.textSecondary}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          TYPOGRAPHY.cardTitle,
                          selected && { color: COLORS.primary },
                        ]}
                      >
                        {occ.label}
                      </Text>
                      <Text style={TYPOGRAPHY.caption}>{occ.subtitle}</Text>
                    </View>
                    {selected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.primary}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.subLabel, { marginTop: SPACING.md }]}>
              Meal Slots to Plan
            </Text>
            <View style={styles.chipRow}>
              {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map(
                (slot) => (
                  <Chip
                    key={slot}
                    label={MEAL_SLOT_META[slot].label}
                    selected={draft.enabledSlots[slot]}
                    onPress={() => toggleSlot(slot)}
                    icon={
                      draft.enabledSlots[slot]
                        ? 'checkmark'
                        : 'add-circle-outline'
                    }
                  />
                ),
              )}
            </View>
          </View>

          {/* 4. Pantry reminder */}
          <Pressable
            style={styles.pantryCallout}
            onPress={() => {
              onClose();
              onOpenPantry?.();
            }}
          >
            <View style={styles.pantryIconWrap}>
              <Ionicons name="cube-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={TYPOGRAPHY.cardTitle}>
                Pantry & Fridge ({pantry.length} items logged)
              </Text>
              <Text style={TYPOGRAPHY.caption}>
                Prioritized first and subtracted automatically from your shopping list
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </Pressable>

          {/* 5. Kitchen Equipment Filter */}
          <View style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionLabel}>4. YOUR KITCHEN EQUIPMENT</Text>
              <Text style={styles.matchPill}>
                {compatibleCount}/{allRecipes.length} recipes fit
              </Text>
            </View>
            <View style={styles.chipRow}>
              {EQUIPMENT_LIST.map((tool) => (
                <Chip
                  key={tool.id}
                  label={tool.label}
                  selected={draft.availableEquipment.includes(tool.id)}
                  onPress={() => toggleEquipment(tool.id)}
                  icon={tool.icon as keyof typeof Ionicons.glyphMap}
                />
              ))}
            </View>
          </View>

          {/* 6. Effort & Prep Style */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>5. EFFORT & PREP STYLE</Text>
            <View style={styles.effortRow}>
              {EFFORT_OPTIONS.map((opt) => {
                const selected = draft.effortPreference === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        effortPreference: opt.id,
                      }))
                    }
                    style={[
                      styles.effortCard,
                      selected && styles.effortCardActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.effortTitle,
                        selected && { color: COLORS.primary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    <Text style={styles.effortSub}>{opt.sub}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={handleGenerate}
            style={({ pressed }) => [
              styles.generateBtn,
              pressed && { opacity: 0.9 },
            ]}
          >
            <Ionicons name="sparkles" size={18} color={COLORS.white} />
            <Text style={styles.generateBtnText}>
              Generate Plan (Cap {formatEur(draft.weeklyBudgetEur)})
            </Text>
          </Pressable>
        </View>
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
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.xl,
    paddingBottom: 40,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
  },
  subLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  matchPill: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  budgetInputCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  euroFieldWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  euroSymbol: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.primary,
  },
  euroInput: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.text,
    minWidth: 62,
    textAlign: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  perDayHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginLeft: 'auto',
  },
  helperText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  peopleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  peopleStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  smallStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peopleCount: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    minWidth: 20,
    textAlign: 'center',
  },
  occasionList: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  occasionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  occasionCardActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  pantryCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  pantryIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  effortRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  effortCard: {
    flex: 1,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  effortCardActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  effortTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  effortSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  footer: {
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
  },
  generateBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
});
