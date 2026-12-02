import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  EQUIPMENT_LIST,
  INGREDIENT_MAP,
  INGREDIENTS,
  MEAL_SLOT_META,
} from '../data/database';
import {
  estimateRecipeCostPerServing,
  formatEur,
  formatMetricQuantity,
} from '../engine/pricing';
import {
  finalizeImportedRecipe,
  importRecipeFromUrl,
  parseIngredientLine,
  parseRecipeText,
  SAMPLE_IMPORT_TEMPLATES,
} from '../engine/recipeImporter';
import { useApp } from '../store/AppContext';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/theme';
import { Chip } from './Chip';
import type {
  EquipmentId,
  ImportedRecipeDraft,
  MealSlot,
  Recipe,
} from '../types';

type ImportMode = 'url' | 'text' | 'photo';

interface RecipeImportModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (recipe: Recipe) => void;
}

export function RecipeImportModal({
  visible,
  onClose,
  onSaved,
}: RecipeImportModalProps) {
  const { addCustomRecipe, config } = useApp();
  const [mode, setMode] = useState<ImportMode>('text');
  const [urlInput, setUrlInput] = useState('');
  const [rawText, setRawText] = useState('');
  const [photoUri, setPhotoUri] = useState<string | undefined>();
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<ImportedRecipeDraft | null>(null);
  const [newIngLine, setNewIngLine] = useState('');
  const [newStepLine, setNewStepLine] = useState('');

  const resetAll = () => {
    setUrlInput('');
    setRawText('');
    setPhotoUri(undefined);
    setLoadingUrl(false);
    setStatusMessage(null);
    setDraft(null);
    setNewIngLine('');
    setNewStepLine('');
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) {
      setStatusMessage('Paste a recipe URL (Allerhande, blog, or shared link).');
      return;
    }
    setLoadingUrl(true);
    setStatusMessage(null);
    const res = await importRecipeFromUrl(urlInput);
    setLoadingUrl(false);
    if (res.ok && res.draft) {
      setDraft(res.draft);
    } else {
      setStatusMessage(res.error ?? 'Could not parse link.');
    }
  };

  const handleParseText = (textOverride?: string, imgUri?: string) => {
    const source = textOverride ?? rawText;
    if (!source.trim()) {
      setStatusMessage('Paste recipe ingredients and steps first.');
      return;
    }
    setStatusMessage(null);
    const parsed = parseRecipeText(source, {
      sourceImageUri: imgUri ?? photoUri,
      sourceUrl: urlInput.trim() || undefined,
    });
    setDraft(parsed);
  };

  const handlePickImage = async (fromCamera: boolean) => {
    setStatusMessage(null);
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        setStatusMessage(
          'Permission denied. Allow photo access in settings to import screenshots.',
        );
        return;
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            quality: 0.7,
            allowsEditing: false,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
            allowsEditing: false,
          });

      if (!result.canceled && result.assets[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
        setStatusMessage(
          'Screenshot attached! Copy/paste text from iOS Live Text or Android Lens below, or tap Parse to build the recipe alongside your photo.',
        );
      }
    } catch {
      setStatusMessage(
        'Camera/Gallery is unavailable in this environment. You can still paste recipe text directly.',
      );
    }
  };

  const previewCostPerServing = useMemo(() => {
    if (!draft) return 0;
    const tempRecipe = finalizeImportedRecipe(draft);
    return estimateRecipeCostPerServing(tempRecipe, config.selectedSupermarkets);
  }, [draft, config.selectedSupermarkets]);

  const handleSaveDraft = () => {
    if (!draft) return;
    const finalized = finalizeImportedRecipe(draft);
    addCustomRecipe(finalized);
    onSaved?.(finalized);
    handleClose();
  };

  const addDraftIngredient = () => {
    if (!draft || !newIngLine.trim()) return;
    const parsed = parseIngredientLine(newIngLine.trim());
    setDraft({
      ...draft,
      ingredients: [...draft.ingredients, parsed.ingredient],
    });
    setNewIngLine('');
  };

  const addDraftStep = () => {
    if (!draft || !newStepLine.trim()) return;
    const reparsed = parseRecipeText(`Tmp\nSteps:\n1. ${newStepLine.trim()}`);
    const newStep = reparsed.steps[0];
    setDraft({
      ...draft,
      steps: [
        ...draft.steps,
        { ...newStep, order: draft.steps.length + 1 },
      ],
    });
    setNewStepLine('');
  };

  const toggleDraftSlot = (slot: MealSlot) => {
    if (!draft) return;
    const exists = draft.slots.includes(slot);
    if (exists && draft.slots.length === 1) return;
    setDraft({
      ...draft,
      slots: exists
        ? draft.slots.filter((s) => s !== slot)
        : [...draft.slots, slot],
    });
  };

  const toggleDraftEquip = (eq: EquipmentId) => {
    if (!draft) return;
    const exists = draft.equipment.includes(eq);
    setDraft({
      ...draft,
      equipment: exists
        ? draft.equipment.filter((e) => e !== eq)
        : [...draft.equipment, eq],
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <View>
            <Text style={TYPOGRAPHY.screenTitle}>
              {draft ? 'Review Imported Recipe' : 'Import Recipe'}
            </Text>
            <Text style={TYPOGRAPHY.caption}>
              Auto-converts to metric & maps Dutch supermarket prices
            </Text>
          </View>
          <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons name="close" size={22} color={COLORS.text} />
          </Pressable>
        </View>

        {!draft ? (
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {/* Mode Switcher */}
            <View style={styles.modeTabs}>
              {(
                [
                  { id: 'url', label: 'Paste URL', icon: 'link-outline' },
                  { id: 'text', label: 'Paste Text', icon: 'document-text-outline' },
                  { id: 'photo', label: 'Screenshot', icon: 'image-outline' },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => {
                      setMode(tab.id);
                      setStatusMessage(null);
                    }}
                    style={[styles.modeTab, active && styles.modeTabActive]}
                  >
                    <Ionicons
                      name={tab.icon}
                      size={16}
                      color={active ? COLORS.primary : COLORS.textSecondary}
                    />
                    <Text
                      style={[
                        styles.modeTabText,
                        active && { color: COLORS.primary, fontWeight: '700' },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {mode === 'url' ? (
              <View style={styles.card}>
                <Text style={TYPOGRAPHY.cardTitle}>
                  Recipe Link (Allerhande, Food Blogs, Shared URLs)
                </Text>
                <Text style={TYPOGRAPHY.bodyMuted}>
                  Extracts JSON-LD recipe ingredients, steps, prep time, and converts to metric units.
                </Text>
                <TextInput
                  value={urlInput}
                  onChangeText={setUrlInput}
                  placeholder="https://www.ah.nl/allerhande/recept/..."
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={styles.input}
                />
                <Pressable
                  onPress={handleFetchUrl}
                  disabled={loadingUrl}
                  style={styles.primaryBtn}
                >
                  {loadingUrl ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Ionicons name="download-outline" size={18} color={COLORS.white} />
                      <Text style={styles.primaryBtnText}>Fetch & Parse Link</Text>
                    </>
                  )}
                </Pressable>
              </View>
            ) : null}

            {mode === 'text' ? (
              <View style={styles.card}>
                <Text style={TYPOGRAPHY.cardTitle}>
                  Paste Raw Recipe or Social Caption
                </Text>
                <Text style={TYPOGRAPHY.bodyMuted}>
                  Works 100% offline. Imperial cups/oz/°F are automatically converted to g, ml, and °C.
                </Text>
                <TextInput
                  value={rawText}
                  onChangeText={setRawText}
                  placeholder={
                    'Title\nServings: 2\nIngredients:\n- 250g pasta\n- 150g spinach...\nSteps:\n1. Boil pasta for 10 min...'
                  }
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  textAlignVertical="top"
                  style={[styles.input, styles.multiline]}
                />
                <Pressable
                  onPress={() => handleParseText()}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="sparkles-outline" size={18} color={COLORS.white} />
                  <Text style={styles.primaryBtnText}>Parse Into Recipe</Text>
                </Pressable>

                <Text style={[TYPOGRAPHY.caption, { marginTop: SPACING.sm }]}>
                  OR TRY A QUICK SAMPLE:
                </Text>
                <View style={styles.sampleList}>
                  {SAMPLE_IMPORT_TEMPLATES.map((tpl) => (
                    <Pressable
                      key={tpl.id}
                      onPress={() => {
                        setRawText(tpl.rawText);
                        handleParseText(tpl.rawText);
                      }}
                      style={styles.sampleBtn}
                    >
                      <Ionicons
                        name="flash-outline"
                        size={16}
                        color={COLORS.primary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sampleTitle}>{tpl.label}</Text>
                        <Text style={TYPOGRAPHY.caption}>{tpl.sourceHint}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {mode === 'photo' ? (
              <View style={styles.card}>
                <Text style={TYPOGRAPHY.cardTitle}>
                  Import From Screenshot or Camera Roll
                </Text>
                <Text style={TYPOGRAPHY.bodyMuted}>
                  Attach a TikTok/Instagram screenshot or recipe photo, then paste recognized text or edit ingredients right alongside it.
                </Text>
                <View style={styles.photoBtnRow}>
                  <Pressable
                    onPress={() => handlePickImage(false)}
                    style={[styles.secondaryBtn, { flex: 1 }]}
                  >
                    <Ionicons name="images-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.secondaryBtnText}>Camera Roll</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handlePickImage(true)}
                    style={[styles.secondaryBtn, { flex: 1 }]}
                  >
                    <Ionicons name="camera-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.secondaryBtnText}>Take Photo</Text>
                  </Pressable>
                </View>

                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.previewImg}
                    resizeMode="cover"
                  />
                ) : null}

                <TextInput
                  value={rawText}
                  onChangeText={setRawText}
                  placeholder="Paste text selected from your screenshot (Live Text / Lens) or type ingredients here..."
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  textAlignVertical="top"
                  style={[styles.input, { minHeight: 110 }]}
                />

                <Pressable
                  onPress={() => {
                    if (rawText.trim()) {
                      handleParseText(rawText, photoUri);
                    } else {
                      // Create a starter draft with attached photo so user can add items cleanly
                      setDraft(
                        parseRecipeText(
                          'Photo Recipe\nServings: 2\nIngredients:\n- 200g pasta\n- 100g fresh spinach\nSteps:\n1. Cook ingredients until done.',
                          { sourceImageUri: photoUri },
                        ),
                      );
                    }
                  }}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="checkmark-outline" size={18} color={COLORS.white} />
                  <Text style={styles.primaryBtnText}>
                    Continue to Recipe Editor
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {statusMessage ? (
              <View style={styles.noticeBox}>
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={COLORS.warning}
                />
                <Text style={styles.noticeText}>{statusMessage}</Text>
              </View>
            ) : null}
          </ScrollView>
        ) : (
          /* Editable Review Form */
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {draft.sourceImageUri ? (
              <Image
                source={{ uri: draft.sourceImageUri }}
                style={styles.previewImg}
                resizeMode="cover"
              />
            ) : null}

            <View style={styles.costBanner}>
              <View>
                <Text style={TYPOGRAPHY.caption}>ESTIMATED MAASTRICHT COST</Text>
                <Text style={styles.costBannerValue}>
                  {formatEur(previewCostPerServing)} / serving
                </Text>
              </View>
              <Pressable
                onPress={() => setDraft(null)}
                style={styles.reparseBtn}
              >
                <Text style={styles.reparseText}>← Back</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.fieldLabel}>Recipe Name</Text>
              <TextInput
                value={draft.title}
                onChangeText={(title) => setDraft({ ...draft, title })}
                style={styles.input}
              />

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Servings</Text>
                  <TextInput
                    value={String(draft.baseServings)}
                    keyboardType="number-pad"
                    onChangeText={(v) =>
                      setDraft({
                        ...draft,
                        baseServings: Math.max(1, parseInt(v || '1', 10) || 1),
                      })
                    }
                    style={styles.input}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Total Time (min)</Text>
                  <TextInput
                    value={String(draft.totalMinutes)}
                    keyboardType="number-pad"
                    onChangeText={(v) =>
                      setDraft({
                        ...draft,
                        totalMinutes: Math.max(2, parseInt(v || '10', 10) || 10),
                      })
                    }
                    style={styles.input}
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Meal Slots</Text>
              <View style={styles.chipRow}>
                {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map(
                  (slot) => (
                    <Chip
                      key={slot}
                      label={MEAL_SLOT_META[slot].shortLabel}
                      selected={draft.slots.includes(slot)}
                      onPress={() => toggleDraftSlot(slot)}
                      compact
                    />
                  ),
                )}
              </View>

              <Text style={styles.fieldLabel}>Effort & Equipment</Text>
              <View style={styles.chipRow}>
                <Chip
                  label="Low Effort (<15m)"
                  selected={draft.effort === 'low'}
                  onPress={() => setDraft({ ...draft, effort: 'low' })}
                  compact
                />
                <Chip
                  label="High / Batch Cook"
                  selected={draft.effort === 'high'}
                  onPress={() => setDraft({ ...draft, effort: 'high' })}
                  compact
                />
              </View>
              <View style={styles.chipRow}>
                {EQUIPMENT_LIST.map((tool) => (
                  <Chip
                    key={tool.id}
                    label={tool.shortLabel}
                    selected={draft.equipment.includes(tool.id)}
                    onPress={() => toggleDraftEquip(tool.id)}
                    compact
                  />
                ))}
              </View>
            </View>

            {/* Parsed Ingredients */}
            <View style={styles.card}>
              <Text style={TYPOGRAPHY.cardTitle}>
                Ingredients ({draft.ingredients.length})
              </Text>
              {draft.ingredients.map((ing, idx) => {
                const db = INGREDIENT_MAP[ing.ingredientId];
                return (
                  <View key={`${ing.ingredientId}-${idx}`} style={styles.ingRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ingName}>
                        {formatMetricQuantity(ing.amount, ing.unit)}{' '}
                        {db ? db.name : ing.customName}
                      </Text>
                      <Text style={TYPOGRAPHY.caption}>
                        {db
                          ? `Matched: ${db.dutchName} · priced in JSON DB`
                          : 'Custom item (estimated €1.99)'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        setDraft({
                          ...draft,
                          ingredients: draft.ingredients.filter((_, i) => i !== idx),
                        })
                      }
                      hitSlop={8}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={COLORS.danger}
                      />
                    </Pressable>
                  </View>
                );
              })}

              <View style={styles.inlineAddRow}>
                <TextInput
                  value={newIngLine}
                  onChangeText={setNewIngLine}
                  placeholder="Add e.g. 200g frozen spinach"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 1 }]}
                  onSubmitEditing={addDraftIngredient}
                />
                <Pressable onPress={addDraftIngredient} style={styles.addMiniBtn}>
                  <Ionicons name="add" size={20} color={COLORS.white} />
                </Pressable>
              </View>

              <Text style={TYPOGRAPHY.caption}>
                Quick DB ingredients: {INGREDIENTS.slice(0, 6).map((i) => i.name).join(', ')}...
              </Text>
            </View>

            {/* Parsed Steps */}
            <View style={styles.card}>
              <Text style={TYPOGRAPHY.cardTitle}>
                Steps ({draft.steps.length})
              </Text>
              {draft.steps.map((step, idx) => (
                <View key={idx} style={styles.stepRow}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumText}>{idx + 1}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={TYPOGRAPHY.body}>{step.instruction}</Text>
                    {step.timerSeconds ? (
                      <Text style={styles.timerTag}>
                        ⏱ Auto timer: {Math.round(step.timerSeconds / 60)} min
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() =>
                      setDraft({
                        ...draft,
                        steps: draft.steps
                          .filter((_, i) => i !== idx)
                          .map((s, newIdx) => ({ ...s, order: newIdx + 1 })),
                      })
                    }
                    hitSlop={8}
                  >
                    <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                  </Pressable>
                </View>
              ))}
              <View style={styles.inlineAddRow}>
                <TextInput
                  value={newStepLine}
                  onChangeText={setNewStepLine}
                  placeholder="Add step (e.g. Simmer 8 min)..."
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 1 }]}
                  onSubmitEditing={addDraftStep}
                />
                <Pressable onPress={addDraftStep} style={styles.addMiniBtn}>
                  <Ionicons name="add" size={20} color={COLORS.white} />
                </Pressable>
              </View>
            </View>

            <Pressable onPress={handleSaveDraft} style={styles.primaryBtn}>
              <Ionicons name="bookmark" size={18} color={COLORS.white} />
              <Text style={styles.primaryBtnText}>Save to My Recipe Library</Text>
            </Pressable>
          </ScrollView>
        )}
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
  body: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 44,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  modeTabActive: {
    backgroundColor: COLORS.surface,
  },
  modeTabText: {
    fontSize: 13,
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
  },
  input: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
  },
  multiline: {
    minHeight: 165,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  previewImg: {
    width: '100%',
    height: 180,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
  },
  sampleList: {
    gap: SPACING.sm,
  },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sampleTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: '#F3D6A4',
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.warning,
    fontWeight: '500',
  },
  costBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  costBannerValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
  },
  reparseBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
  },
  reparseText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: COLORS.surfaceSubtle,
  },
  ingName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  inlineAddRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
    marginTop: 4,
  },
  addMiniBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingVertical: 6,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepNumText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  timerTag: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
  },
});
