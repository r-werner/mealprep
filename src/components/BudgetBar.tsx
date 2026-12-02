import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatEur } from '../engine/pricing';
import { COLORS, RADIUS, SHADOW, SPACING } from '../theme/theme';

interface BudgetBarProps {
  estimatedCostEur: number;
  budgetCapEur: number;
  pantrySavingsEur?: number;
  checkedCostEur?: number;
  compact?: boolean;
  sharedPerishables?: number;
}

export function BudgetBar({
  estimatedCostEur,
  budgetCapEur,
  pantrySavingsEur = 0,
  checkedCostEur,
  compact = false,
  sharedPerishables,
}: BudgetBarProps) {
  const safeCap = Math.max(1, budgetCapEur);
  const ratio = estimatedCostEur / safeCap;
  const pct = Math.min(100, Math.round(ratio * 100));
  const overBudget = estimatedCostEur > budgetCapEur + 0.005;
  const nearLimit = !overBudget && ratio >= 0.88;

  const barColor = overBudget
    ? COLORS.danger
    : nearLimit
      ? COLORS.warning
      : COLORS.primary;

  const remaining = budgetCapEur - estimatedCostEur;

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      <View style={styles.topRow}>
        <View style={styles.leftCol}>
          <Text style={styles.label}>WEEKLY BUDGET CAP</Text>
          <View style={styles.amountRow}>
            <Text style={[styles.spent, overBudget && { color: COLORS.danger }]}>
              {formatEur(estimatedCostEur)}
            </Text>
            <Text style={styles.cap}> / {formatEur(budgetCapEur)}</Text>
          </View>
        </View>

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: overBudget
                ? COLORS.dangerSoft
                : nearLimit
                  ? COLORS.warningSoft
                  : COLORS.primarySoft,
            },
          ]}
        >
          <Ionicons
            name={overBudget ? 'alert-circle' : 'checkmark-circle'}
            size={14}
            color={barColor}
          />
          <Text style={[styles.statusText, { color: barColor }]}>
            {overBudget
              ? `${formatEur(Math.abs(remaining))} over`
              : `${formatEur(Math.max(0, remaining))} left`}
          </Text>
        </View>
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${pct}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      <View style={styles.metaRow}>
        {checkedCostEur !== undefined ? (
          <Text style={styles.metaText}>
            In basket: <Text style={styles.metaBold}>{formatEur(checkedCostEur)}</Text>
          </Text>
        ) : null}

        {pantrySavingsEur > 0 ? (
          <View style={styles.metaBadge}>
            <Ionicons name="leaf" size={12} color={COLORS.primary} />
            <Text style={styles.metaHighlight}>
              Pantry saves {formatEur(pantrySavingsEur)}
            </Text>
          </View>
        ) : null}

        {sharedPerishables !== undefined && sharedPerishables > 0 ? (
          <View style={styles.metaBadge}>
            <Ionicons name="sync-outline" size={12} color={COLORS.accent} />
            <Text style={[styles.metaHighlight, { color: COLORS.accent }]}>
              {sharedPerishables} shared fresh packs
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW,
  },
  compactContainer: {
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: SPACING.sm,
  },
  leftCol: {
    gap: 2,
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  spent: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.4,
  },
  cap: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  track: {
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceSubtle,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  metaBold: {
    fontWeight: '700',
    color: COLORS.text,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaHighlight: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
});
