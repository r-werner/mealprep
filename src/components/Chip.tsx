import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  activeColor?: string;
  activeBg?: string;
  compact?: boolean;
}

export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  activeColor = COLORS.primary,
  activeBg = COLORS.primarySoft,
  compact = false,
}: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        compact && styles.compact,
        selected && {
          backgroundColor: activeBg,
          borderColor: activeColor,
        },
        pressed && styles.pressed,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={compact ? 14 : 16}
          color={selected ? activeColor : COLORS.textSecondary}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          compact && styles.compactLabel,
          selected && { color: activeColor, fontWeight: '700' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  compact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pressed: {
    opacity: 0.78,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  compactLabel: {
    fontSize: 12,
  },
});
