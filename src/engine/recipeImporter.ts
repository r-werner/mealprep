import { matchIngredientByName } from './pantryParser';
import type {
  EffortLevel,
  EquipmentId,
  ImportedRecipeDraft,
  MealSlot,
  MetricUnit,
  Recipe,
  RecipeIngredient,
  RecipeStep,
} from '../types';

export interface SampleImportTemplate {
  id: string;
  label: string;
  sourceHint: string;
  rawText: string;
}

export const SAMPLE_IMPORT_TEMPLATES: SampleImportTemplate[] = [
  {
    id: 'garlic-mushroom-pasta',
    label: 'Creamy Garlic Mushroom Pasta',
    sourceHint: 'Instagram / TikTok caption',
    rawText: `Creamy Garlic Mushroom Spinach Pasta
Servings: 3
Prep time: 15 min

Ingredients:
- 250g whole wheat pasta
- 250g mushrooms, sliced
- 150g fresh spinach
- 3 cloves garlic, minced
- 100g grated gouda cheese
- 150ml milk
- 15ml olive oil

Steps:
1. Boil 250g pasta in salted water for 10 minutes until al dente.
2. Fry 250g sliced mushrooms and 3 minced garlic cloves in 15ml olive oil for 6 minutes until golden.
3. Stir in 150ml milk and 100g grated cheese, simmer 3 minutes until creamy.
4. Fold in 150g fresh spinach and drained pasta until wilted.`,
  },
  {
    id: 'airfryer-tofu-wrap',
    label: 'Crispy Air Fryer Tofu Wraps',
    sourceHint: 'Student WhatsApp share',
    rawText: `Crispy Air Fryer Peanut Tofu Wraps
Servings: 2
Time: 18 min

Ingredients:
- 250g firm tofu, cubed
- 4 tortilla wraps
- 40g peanut butter
- 25ml soy sauce
- 100g carrots, shredded
- 0.5 cucumber, sliced
- 60g fresh spinach

Instructions:
1. Toss 250g cubed tofu with 15ml soy sauce and air-fry at 195°C for 12 minutes until crispy.
2. Mix 40g peanut butter, 10ml soy sauce, and 40ml warm water into a quick satay drizzle.
3. Fill 4 wraps with spinach, carrots, cucumber, hot crispy tofu, and peanut drizzle.`,
  },
];

function convertFahrenheitToCelsius(text: string): {
  converted: string;
  tempC?: number;
} {
  let detectedTempC: number | undefined;

  // Convert °F -> °C cleanly
  let converted = text.replace(
    /(\d{3})\s*°?\s*(?:F|fahrenheit)\b/gi,
    (_, numStr) => {
      const f = parseInt(numStr, 10);
      const c = Math.round(((f - 32) * 5) / 9 / 5) * 5;
      detectedTempC = c;
      return `${c}°C`;
    },
  );

  // Detect existing °C
  const cMatch = converted.match(/(\d{2,3})\s*°?\s*C\b/i);
  if (cMatch) {
    detectedTempC = parseInt(cMatch[1], 10);
  }

  return { converted, tempC: detectedTempC };
}

function detectTimerInStep(text: string): {
  timerSeconds?: number;
  timerLabel?: string;
} {
  const minRange = text.match(/(\d+)\s*(?:-|to|–)\s*(\d+)\s*(?:mins?|minutes?|minuten)\b/i);
  if (minRange) {
    const avgMin = Math.round(
      (parseInt(minRange[1], 10) + parseInt(minRange[2], 10)) / 2,
    );
    return { timerSeconds: avgMin * 60, timerLabel: `${avgMin} min step` };
  }
  const singleMin = text.match(/(\d+)\s*(?:mins?|minutes?|minuten)\b/i);
  if (singleMin) {
    const mins = parseInt(singleMin[1], 10);
    if (mins > 0 && mins <= 180) {
      return { timerSeconds: mins * 60, timerLabel: `${mins} min timer` };
    }
  }
  const secMatch = text.match(/(\d+)\s*(?:secs?|seconds?|seconden)\b/i);
  if (secMatch) {
    const secs = parseInt(secMatch[1], 10);
    if (secs >= 15 && secs <= 300) {
      return { timerSeconds: secs, timerLabel: `${secs}s timer` };
    }
  }
  return {};
}

function parseFractionOrNumber(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  if (cleaned.includes('½')) return parseFloat(cleaned.replace('½', '')) + 0.5 || 0.5;
  if (cleaned.includes('¼')) return parseFloat(cleaned.replace('¼', '')) + 0.25 || 0.25;
  if (cleaned.includes('¾')) return parseFloat(cleaned.replace('¾', '')) + 0.75 || 0.75;

  const mixed = cleaned.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    return (
      parseInt(mixed[1], 10) +
      parseInt(mixed[2], 10) / Math.max(1, parseInt(mixed[3], 10))
    );
  }
  const frac = cleaned.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    return parseInt(frac[1], 10) / Math.max(1, parseInt(frac[2], 10));
  }
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 1;
}

/**
 * Converts a single raw ingredient line into a metric RecipeIngredient matched against
 * the Dutch supermarket JSON database when possible.
 */
export function parseIngredientLine(line: string): {
  ingredient: RecipeIngredient;
  matched: boolean;
} {
  const stripped = line
    .replace(/^[-•*▪▫·\d.)]+\s*/, '')
    .trim();

  // Extract optional prep note after comma (e.g. "250g mushrooms, sliced")
  const [mainPart, ...noteParts] = stripped.split(',');
  const prepNote = noteParts.join(',').trim() || undefined;

  const qtyUnitRegex =
    /^((?:\d+\s+)?\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾])\s*(kg|g|gr|gram|grams|ml|l|liter|litre|cl|oz|lb|lbs|cups?|tbsp|tablespoons?|tsp|teaspoons?|el|tl|pcs|pc|stuks|cloves?|cans?|tins?|slices?|handfuls?)?\b\s*(.*)$/i;

  const m = mainPart.trim().match(qtyUnitRegex);
  const rawQty = m ? parseFractionOrNumber(m[1]) : 1;
  const rawUnit = (m?.[2] ?? '').toLowerCase();
  const restName = (m?.[3] ?? mainPart).replace(/^of\s+/i, '').trim();

  const dbMatch = matchIngredientByName(restName || mainPart);

  // Convert any imperial or kitchen volume unit strictly to metric (g / ml / pcs)
  let unit: MetricUnit = dbMatch?.unit ?? 'g';
  let amount = rawQty;

  if (rawUnit === 'kg') {
    amount = rawQty * 1000;
    unit = 'g';
  } else if (rawUnit === 'g' || rawUnit === 'gr' || rawUnit.startsWith('gram')) {
    amount = rawQty;
    unit = 'g';
  } else if (rawUnit === 'l' || rawUnit === 'liter' || rawUnit === 'litre') {
    amount = rawQty * 1000;
    unit = 'ml';
  } else if (rawUnit === 'cl') {
    amount = rawQty * 10;
    unit = 'ml';
  } else if (rawUnit === 'ml') {
    amount = rawQty;
    unit = 'ml';
  } else if (rawUnit === 'oz') {
    amount = Math.round(rawQty * 28.35);
    unit = 'g';
  } else if (rawUnit === 'lb' || rawUnit === 'lbs') {
    amount = Math.round(rawQty * 453.6);
    unit = 'g';
  } else if (rawUnit.startsWith('cup')) {
    unit = dbMatch?.unit === 'ml' ? 'ml' : 'g';
    amount = Math.round(rawQty * (unit === 'ml' ? 240 : 160));
  } else if (
    rawUnit === 'tbsp' ||
    rawUnit.startsWith('tablespoon') ||
    rawUnit === 'el'
  ) {
    unit = dbMatch?.unit === 'ml' ? 'ml' : 'g';
    amount = Math.round(rawQty * 15);
  } else if (
    rawUnit === 'tsp' ||
    rawUnit.startsWith('teaspoon') ||
    rawUnit === 'tl'
  ) {
    unit = dbMatch?.unit === 'ml' ? 'ml' : 'g';
    amount = Math.round(rawQty * 5);
  } else if (rawUnit.startsWith('can') || rawUnit.startsWith('tin')) {
    const pack = dbMatch?.stores.lidl.packSize ?? 400;
    amount = rawQty * pack;
    unit = dbMatch?.unit ?? 'g';
  } else if (rawUnit.startsWith('handful')) {
    amount = Math.round(rawQty * 40);
    unit = 'g';
  } else if (
    rawUnit.startsWith('clove') ||
    rawUnit.startsWith('slice') ||
    rawUnit === 'pcs' ||
    rawUnit === 'pc' ||
    rawUnit === 'stuks'
  ) {
    unit = dbMatch?.unit ?? 'pcs';
    amount =
      unit === 'pcs'
        ? rawQty
        : Math.round(rawQty * (dbMatch?.gramsPerPiece ?? 30));
  } else if (!rawUnit && dbMatch) {
    unit = dbMatch.unit;
    if (dbMatch.unit === 'pcs') {
      amount = rawQty;
    } else if (rawQty <= 4) {
      // e.g. "1 spinach" -> half pack heuristic
      amount = Math.round(dbMatch.stores.lidl.packSize * 0.5 * rawQty);
    } else {
      amount = rawQty;
    }
  }

  // Align unit with canonical DB ingredient unit so shopping aggregation works cleanly
  if (dbMatch) {
    if (dbMatch.unit === 'pcs' && unit === 'g') {
      const gpp = dbMatch.gramsPerPiece ?? 100;
      amount = Math.max(0.5, Math.round((amount / gpp) * 2) / 2);
      unit = 'pcs';
    } else if (dbMatch.unit === 'g' && unit === 'pcs') {
      amount = Math.round(amount * (dbMatch.gramsPerPiece ?? 100));
      unit = 'g';
    } else if (dbMatch.unit === 'ml' && unit === 'g') {
      unit = 'ml';
    } else if (dbMatch.unit === 'g' && unit === 'ml') {
      unit = 'g';
    }
  }

  const cleanAmount = Math.max(0.25, Math.round(amount * 10) / 10);

  if (dbMatch) {
    return {
      matched: true,
      ingredient: {
        ingredientId: dbMatch.id,
        amount: cleanAmount,
        unit: dbMatch.unit,
        prepNote,
      },
    };
  }

  const slug = (restName || mainPart)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);

  return {
    matched: false,
    ingredient: {
      ingredientId: `custom_${slug || 'item'}`,
      customName: restName || mainPart,
      amount: cleanAmount,
      unit,
      prepNote,
    },
  };
}

function detectEquipment(fullText: string): EquipmentId[] {
  const lower = fullText.toLowerCase();
  const tools = new Set<EquipmentId>();

  if (/\b(air\s*fryer|airfryer|air-fry)\b/.test(lower)) tools.add('air_fryer');
  if (/\b(oven|bake|roast|baking tray|preheat|ovenschaal)\b/.test(lower))
    tools.add('oven');
  if (/\b(microwave|magnetron)\b/.test(lower)) tools.add('microwave');
  if (/\b(blender|blend|smoothie|puree)\b/.test(lower)) tools.add('blender');
  if (/\b(rice\s*cooker|rijstkoker)\b/.test(lower)) tools.add('rice_cooker');
  if (
    /\b(boil|simmer|fry|saute|sauté|pan|skillet|pot|wok|stove|hob|kook|bakken|koekenpan)\b/.test(
      lower,
    )
  ) {
    tools.add('stove');
  }
  if (/\b(frozen|diepvries)\b/.test(lower)) tools.add('freezer');

  return Array.from(tools);
}

function guessSlots(title: string, fullText: string): MealSlot[] {
  const text = `${title} ${fullText}`.toLowerCase();
  const slots: MealSlot[] = [];
  if (/\b(oat|havermout|omelet|pancake|smoothie|breakfast|ontbijt|kwark|toast)\b/.test(text)) {
    slots.push('breakfast');
  }
  if (/\b(wrap|sandwich|broodje|tosti|salad|salade|couscous|lunch|soup|soep)\b/.test(text)) {
    slots.push('lunch');
  }
  if (/\b(pasta|curry|chili|rice|rijst|noodle|noedel|chicken|kip|tofu|salmon|zalm|stamppot|bolognese|dinner|diner|bowl|oven)\b/.test(text)) {
    slots.push('dinner');
  }
  if (/\b(snack|dip|mug cake|rice cake|rijstwafel|bite|bar)\b/.test(text)) {
    slots.push('snack');
  }
  return slots.length > 0 ? slots : ['dinner', 'lunch'];
}

/**
 * Parses raw recipe text (social captions, notes, OCR text, pasted web text) into a
 * structured metric ImportedRecipeDraft mapped to the local Dutch ingredient database.
 */
export function parseRecipeText(
  rawText: string,
  meta?: { sourceUrl?: string; sourceImageUri?: string },
): ImportedRecipeDraft {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = 'My Custom Recipe';
  let baseServings = 2;
  let totalMinutes = 20;

  const ingredientLines: string[] = [];
  const stepLines: string[] = [];
  let section: 'header' | 'ingredients' | 'steps' = 'header';

  for (const line of lines) {
    const lower = line.toLowerCase();

    if (/^(ingredients|ingrediënten|benodigdheden)\b:?/i.test(lower)) {
      section = 'ingredients';
      continue;
    }
    if (/^(steps|instructions|directions|method|preparation|bereiding|bereidingswijze)\b:?/i.test(lower)) {
      section = 'steps';
      continue;
    }

    const servingsMatch = lower.match(/(?:servings?|serves|portions?|personen)\s*:?\s*(\d+)/i);
    if (servingsMatch) {
      baseServings = Math.max(1, Math.min(12, parseInt(servingsMatch[1], 10)));
      continue;
    }

    const timeMatch = lower.match(/(?:prep\s*time|cook\s*time|total\s*time|time|tijd)\s*:?\s*(\d+)\s*(?:min|m)/i);
    if (timeMatch) {
      totalMinutes = Math.max(2, Math.min(180, parseInt(timeMatch[1], 10)));
      continue;
    }

    if (section === 'header') {
      if (title === 'My Custom Recipe' && line.length >= 3 && line.length <= 90) {
        title = line.replace(/^#+\s*/, '');
        continue;
      }
      // Auto-detect section transitions if headers were omitted
      if (/^[-•*]\s+/.test(line) || /^\d+\s*(g|kg|ml|l|pcs|cups?|tbsp|tsp)\b/i.test(line)) {
        section = 'ingredients';
        ingredientLines.push(line);
      } else if (/^\d+[.)]\s+/.test(line)) {
        section = 'steps';
        stepLines.push(line);
      }
    } else if (section === 'ingredients') {
      // Switch to steps automatically if numbered full sentences start appearing
      if (/^\d+[.)]\s+[A-Z]/.test(line) && line.length > 35) {
        section = 'steps';
        stepLines.push(line);
      } else {
        ingredientLines.push(line);
      }
    } else {
      stepLines.push(line);
    }
  }

  const ingredients: RecipeIngredient[] = [];
  const unmatchedLines: string[] = [];

  for (const rawLine of ingredientLines) {
    const parsed = parseIngredientLine(rawLine);
    ingredients.push(parsed.ingredient);
    if (!parsed.matched) {
      unmatchedLines.push(rawLine);
    }
  }

  const steps: RecipeStep[] = stepLines.map((rawStep, idx) => {
    const cleanStep = rawStep.replace(/^\d+[.)]\s*|^[-•*]\s*/, '').trim();
    const { converted, tempC } = convertFahrenheitToCelsius(cleanStep);
    const { timerSeconds, timerLabel } = detectTimerInStep(converted);
    return {
      order: idx + 1,
      instruction: converted,
      timerSeconds,
      timerLabel,
      tempC,
    };
  });

  if (steps.length === 0) {
    steps.push({
      order: 1,
      instruction: 'Prep all measured ingredients and cook according to your preferred method.',
    });
  }

  const fullText = `${title}\n${rawText}`;
  const equipment = detectEquipment(fullText);
  const slots = guessSlots(title, fullText);
  const activePrepMinutes = Math.min(totalMinutes, Math.max(5, Math.round(totalMinutes * 0.65)));
  const effort: EffortLevel = activePrepMinutes <= 15 && steps.length <= 4 ? 'low' : 'high';
  const batchFriendly = baseServings >= 2 || slots.includes('dinner');

  return {
    title,
    dutchSubtitle: 'Custom imported recipe',
    description: meta?.sourceUrl
      ? `Imported from ${meta.sourceUrl}`
      : 'Imported into your personal Maastricht recipe library.',
    slots,
    effort,
    activePrepMinutes,
    totalMinutes,
    baseServings,
    batchFriendly,
    leftoverDays: batchFriendly ? 2 : 1,
    equipment,
    ingredients,
    steps,
    sourceUrl: meta?.sourceUrl,
    sourceImageUri: meta?.sourceImageUri,
    rawInput: rawText,
    unmatchedLines,
  };
}

function parseIsoDurationMinutes(iso?: string): number | undefined {
  if (!iso || typeof iso !== 'string') return undefined;
  const hMatch = iso.match(/(\d+)H/i);
  const mMatch = iso.match(/(\d+)M/i);
  const total =
    (hMatch ? parseInt(hMatch[1], 10) * 60 : 0) +
    (mMatch ? parseInt(mMatch[1], 10) : 0);
  return total > 0 ? total : undefined;
}

function findRecipeJsonLd(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const typeVal = obj['@type'];
  if (
    typeVal === 'Recipe' ||
    (Array.isArray(typeVal) && typeVal.includes('Recipe'))
  ) {
    return obj;
  }
  if (obj['@graph']) {
    return findRecipeJsonLd(obj['@graph']);
  }
  return null;
}

/**
 * Extracts structured Recipe JSON-LD (Schema.org — used by Albert Heijn Allerhande,
 * Jumbo, BBC Good Food, NYT Cooking, and most food blogs) from fetched HTML.
 */
export function extractRecipeFromHtml(
  html: string,
  sourceUrl: string,
): ImportedRecipeDraft | null {
  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const json = JSON.parse(match[1].trim());
      const recipeNode = findRecipeJsonLd(json);
      if (!recipeNode) continue;

      const title = String(recipeNode.name ?? 'Imported Recipe').trim();
      const rawYield = recipeNode.recipeYield;
      const yieldStr = Array.isArray(rawYield)
        ? String(rawYield[0] ?? '2')
        : String(rawYield ?? '2');
      const servingsMatch = yieldStr.match(/\d+/);
      const baseServings = servingsMatch
        ? Math.max(1, Math.min(12, parseInt(servingsMatch[0], 10)))
        : 2;

      const totalMinutes =
        parseIsoDurationMinutes(String(recipeNode.totalTime ?? '')) ??
        (parseIsoDurationMinutes(String(recipeNode.prepTime ?? '')) ?? 10) +
          (parseIsoDurationMinutes(String(recipeNode.cookTime ?? '')) ?? 15);

      const rawIngredients = Array.isArray(recipeNode.recipeIngredient)
        ? recipeNode.recipeIngredient.map(String)
        : [];

      const rawInstructions = recipeNode.recipeInstructions;
      const instructionTexts: string[] = [];
      if (typeof rawInstructions === 'string') {
        instructionTexts.push(
          ...rawInstructions.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        );
      } else if (Array.isArray(rawInstructions)) {
        for (const step of rawInstructions) {
          if (typeof step === 'string') {
            instructionTexts.push(step.trim());
          } else if (step && typeof step === 'object') {
            const obj = step as Record<string, unknown>;
            if (typeof obj.text === 'string') {
              instructionTexts.push(obj.text.trim());
            } else if (Array.isArray(obj.itemListElement)) {
              for (const sub of obj.itemListElement) {
                if (sub && typeof sub === 'object' && typeof (sub as Record<string, unknown>).text === 'string') {
                  instructionTexts.push(String((sub as Record<string, unknown>).text).trim());
                }
              }
            }
          }
        }
      }

      const syntheticText = [
        title,
        `Servings: ${baseServings}`,
        `Time: ${totalMinutes} min`,
        'Ingredients:',
        ...rawIngredients.map((l) => `- ${l}`),
        'Steps:',
        ...instructionTexts.map((s, idx) => `${idx + 1}. ${s}`),
      ].join('\n');

      const draft = parseRecipeText(syntheticText, { sourceUrl });
      if (typeof recipeNode.description === 'string' && recipeNode.description.trim()) {
        draft.description = recipeNode.description.trim().slice(0, 180);
      }
      return draft;
    } catch {
      // Continue scanning other JSON-LD blocks
    }
  }

  // Fallback: extract page title / og:description
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descMatch = html.match(
    /<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i,
  );
  if (titleMatch || descMatch) {
    const fallbackText = `${titleMatch?.[1]?.trim() ?? 'Web Recipe'}\n${descMatch?.[1]?.trim() ?? ''}`;
    return parseRecipeText(fallbackText, { sourceUrl });
  }

  return null;
}

export async function importRecipeFromUrl(url: string): Promise<{
  ok: boolean;
  draft?: ImportedRecipeDraft;
  error?: string;
}> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      error: 'Please enter a valid http:// or https:// recipe link.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(trimmed, {
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        error: `Could not fetch link (HTTP ${res.status}). Copy the recipe caption/text and switch to Paste Text.`,
      };
    }
    const html = await res.text();
    const draft = extractRecipeFromHtml(html, trimmed);
    if (!draft) {
      return {
        ok: false,
        error:
          'No structured recipe data found on this page (common for Instagram/TikTok links). Paste the caption in the Paste Text tab!',
      };
    }
    return { ok: true, draft };
  } catch {
    return {
      ok: false,
      error:
        'Offline or blocked by website CORS policy. Paste the recipe caption in the Paste Text tab — it works 100% offline!',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function finalizeImportedRecipe(draft: ImportedRecipeDraft): Recipe {
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title: draft.title.trim() || 'My Imported Recipe',
    dutchSubtitle: draft.dutchSubtitle.trim() || 'Personal recipe',
    description:
      draft.description.trim() || 'Added to your personal recipe library.',
    slots: draft.slots.length > 0 ? draft.slots : ['dinner'],
    effort: draft.effort,
    activePrepMinutes: Math.max(2, draft.activePrepMinutes),
    totalMinutes: Math.max(draft.activePrepMinutes, draft.totalMinutes),
    baseServings: Math.max(1, draft.baseServings),
    batchFriendly: draft.batchFriendly,
    leftoverDays: draft.batchFriendly ? Math.max(2, draft.leftoverDays) : 1,
    equipment: draft.equipment,
    equipmentAnyOf: draft.equipmentAnyOf,
    tags: ['custom-import', draft.effort === 'low' ? 'quick' : 'batch-prep'],
    occasions: ['exam_week', 'roommate_dinner', 'hosting_friends'],
    ingredients:
      draft.ingredients.length > 0
        ? draft.ingredients
        : [{ ingredientId: 'pasta_penne', amount: 180, unit: 'g' }],
    steps:
      draft.steps.length > 0
        ? draft.steps
        : [{ order: 1, instruction: 'Prepare and cook ingredients until ready.' }],
    isCustom: true,
    sourceUrl: draft.sourceUrl,
    sourceImageUri: draft.sourceImageUri,
    createdAt: new Date().toISOString(),
  };
}
