import { INGREDIENTS } from '../data/database';
import type { Ingredient, MetricUnit } from '../types';

export interface ParsedPantryMatch {
  ingredient: Ingredient;
  quantity: number;
  unit: MetricUnit;
  rawSegment: string;
}

export interface PantryParseResult {
  matched: ParsedPantryMatch[];
  unmatched: string[];
}

function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s%/.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches a natural-language ingredient description (English or Dutch) to our
 * canonical Maastricht supermarket database.
 */
export function matchIngredientByName(rawQuery: string): Ingredient | null {
  const cleaned = normalize(rawQuery)
    .replace(
      /\b(fresh|dried|chopped|diced|sliced|minced|cooked|raw|organic|bio|ripe|large|small|medium|half|quarter|jar|bottle|can|tin|bag|box|pack|tub|bunch|head|of|a|an|some|leftover|the|met|verse|gesneden|blik|pot|zak|pak)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;

  let bestMatch: Ingredient | null = null;
  let bestScore = 0;

  for (const ing of INGREDIENTS) {
    const candidates = [
      normalize(ing.name),
      normalize(ing.dutchName),
      ...ing.aliases.map(normalize),
    ];

    for (const candidate of candidates) {
      if (!candidate) continue;
      if (cleaned === candidate) {
        return ing;
      }
      if (cleaned.includes(candidate)) {
        const score = 80 + candidate.length;
        if (score > bestScore) {
          bestScore = score;
          bestMatch = ing;
        }
      } else if (candidate.includes(cleaned) && cleaned.length >= 3) {
        const score = 50 + cleaned.length;
        if (score > bestScore) {
          bestScore = score;
          bestMatch = ing;
        }
      }
    }

    // Token overlap fallback for multi-word descriptions
    const queryTokens = cleaned.split(' ').filter((t) => t.length >= 3);
    if (queryTokens.length > 0) {
      const targetText = candidates.join(' ');
      let tokenHits = 0;
      for (const token of queryTokens) {
        if (targetText.includes(token)) tokenHits += 1;
      }
      if (tokenHits > 0) {
        const ratio = tokenHits / queryTokens.length;
        const score = ratio * 45 + tokenHits * 8;
        if (score > bestScore && score >= 30) {
          bestScore = score;
          bestMatch = ing;
        }
      }
    }
  }

  return bestMatch;
}

function defaultPackSize(ing: Ingredient): number {
  return ing.stores.lidl?.packSize ?? ing.stores.ah.packSize;
}

/**
 * Parses quick-add pantry phrases like:
 * "300g rice, 4 eggs, olive oil, half a jar of pesto, 0.5kg oats"
 */
export function parsePantryQuickAdd(rawInput: string): PantryParseResult {
  const segments = rawInput
    .split(/[,\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const matched: ParsedPantryMatch[] = [];
  const unmatched: string[] = [];

  for (const segment of segments) {
    const lower = segment.toLowerCase().trim();

    // Check qualitative fraction words ("half a jar of pesto", "quarter cucumber")
    let fractionMultiplier: number | null = null;
    if (/\b(half|1\/2|0\.5|halve)\b/.test(lower)) {
      fractionMultiplier = 0.5;
    } else if (/\b(quarter|1\/4|0\.25|kwart)\b/.test(lower)) {
      fractionMultiplier = 0.25;
    } else if (/\b(third|1\/3)\b/.test(lower)) {
      fractionMultiplier = 0.33;
    }

    // Extract explicit metric/numeric quantities (e.g. "300g", "1.5 kg", "250 ml", "4 eggs", "2 cans")
    const qtyMatch = lower.match(
      /^(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gram|grams|l|liter|litre|ml|cl|pcs|pc|stuks|st|tbsp|tsp|el|tl|cups?|cans?|jars?|packs?|bags?|bottles?)?\b/,
    );

    const textForLookup = qtyMatch
      ? segment.slice(qtyMatch[0].length).trim() || segment
      : segment;

    const ingredient = matchIngredientByName(textForLookup);
    if (!ingredient) {
      unmatched.push(segment);
      continue;
    }

    const pack = defaultPackSize(ingredient);
    let quantity = pack;

    if (qtyMatch) {
      const rawNum = parseFloat(qtyMatch[1].replace(',', '.'));
      const rawUnit = (qtyMatch[2] ?? '').toLowerCase();

      if (rawUnit === 'kg') {
        quantity = ingredient.unit === 'g' ? rawNum * 1000 : rawNum;
      } else if (rawUnit === 'l' || rawUnit === 'liter' || rawUnit === 'litre') {
        quantity = ingredient.unit === 'ml' ? rawNum * 1000 : rawNum;
      } else if (rawUnit === 'cl') {
        quantity = rawNum * 10;
      } else if (rawUnit === 'g' || rawUnit === 'gr' || rawUnit === 'gram' || rawUnit === 'grams') {
        quantity =
          ingredient.unit === 'pcs' && ingredient.gramsPerPiece
            ? Math.max(0.5, Math.round((rawNum / ingredient.gramsPerPiece) * 2) / 2)
            : rawNum;
      } else if (rawUnit === 'ml') {
        quantity = rawNum;
      } else if (rawUnit === 'tbsp' || rawUnit === 'el') {
        quantity = rawNum * 15;
      } else if (rawUnit === 'tsp' || rawUnit === 'tl') {
        quantity = rawNum * 5;
      } else if (rawUnit.startsWith('cup')) {
        quantity = rawNum * (ingredient.unit === 'ml' ? 240 : 180);
      } else if (
        rawUnit.startsWith('can') ||
        rawUnit.startsWith('jar') ||
        rawUnit.startsWith('pack') ||
        rawUnit.startsWith('bag') ||
        rawUnit.startsWith('bottle')
      ) {
        quantity = rawNum * pack;
      } else if (!rawUnit) {
        // Bare number: e.g. "4 eggs", "2 bananas", or "2 pesto" -> treat as pcs or packs
        if (ingredient.unit === 'pcs') {
          quantity = rawNum;
        } else if (rawNum >= 20) {
          quantity = rawNum; // likely grams/ml typed without unit
        } else {
          quantity = rawNum * pack;
        }
      } else {
        quantity = rawNum;
      }
    } else if (fractionMultiplier !== null) {
      if (ingredient.unit === 'pcs' && pack <= 3) {
        quantity = Math.max(0.5, Math.round(pack * fractionMultiplier * 2) / 2);
      } else {
        quantity = Math.max(1, Math.round(pack * fractionMultiplier));
      }
    } else {
      // Bare name like "olive oil" or "soy sauce" -> assume realistic ~half/full staple amount
      quantity = ingredient.pantryStaple
        ? Math.round(pack * 0.6)
        : Math.round(pack * 0.5);
      if (ingredient.unit === 'pcs') {
        quantity = Math.max(1, Math.round(pack * 0.5));
      }
    }

    matched.push({
      ingredient,
      quantity: Math.round(quantity * 10) / 10,
      unit: ingredient.unit,
      rawSegment: segment,
    });
  }

  return { matched, unmatched };
}
