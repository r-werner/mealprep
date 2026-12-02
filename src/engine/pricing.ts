import { AISLE_MAP, INGREDIENT_MAP, SUPERMARKETS } from '../data/database';
import type {
  Ingredient,
  PantryItem,
  PlannedMeal,
  Recipe,
  ShoppingListItem,
  StorePackPricing,
  SupermarketId,
  MetricUnit,
} from '../types';

export interface BestStoreResult {
  storeId: SupermarketId;
  pricing: StorePackPricing;
  packsToBuy: number;
  totalCostEur: number;
}

export function roundEur(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatEur(value: number): string {
  return `€${roundEur(value).toFixed(2)}`;
}

export function formatMetricQuantity(amount: number, unit: MetricUnit): string {
  const clean = Math.round(amount * 10) / 10;
  if (unit === 'g') {
    if (clean >= 1000) {
      const kg = Math.round((clean / 1000) * 100) / 100;
      return `${kg}kg`;
    }
    return `${Math.round(clean)}g`;
  }
  if (unit === 'ml') {
    if (clean >= 1000) {
      const liters = Math.round((clean / 1000) * 100) / 100;
      return `${liters}L`;
    }
    return `${Math.round(clean)}ml`;
  }
  // pcs
  if (clean === 0.25) return '¼ pc';
  if (clean === 0.5) return '½ pc';
  if (clean === 0.75) return '¾ pc';
  if (clean === 1) return '1 pc';
  return `${clean} pcs`;
}

/**
 * Selects the lowest-cost store option among the user's chosen Maastricht supermarkets
 * for buying at least `neededQty` of `ingredient`.
 */
export function getBestStoreOption(
  ingredient: Ingredient,
  selectedStores: SupermarketId[],
  neededQty: number = 1,
): BestStoreResult {
  const stores: SupermarketId[] =
    selectedStores.length > 0
      ? selectedStores
      : SUPERMARKETS.map((s) => s.id);

  let best: BestStoreResult | null = null;

  for (const storeId of stores) {
    const pricing = ingredient.stores[storeId];
    if (!pricing) continue;
    const packsToBuy = neededQty <= 0 ? 1 : Math.ceil(neededQty / pricing.packSize);
    const totalCostEur = roundEur(packsToBuy * pricing.priceEur);

    if (
      !best ||
      totalCostEur < best.totalCostEur ||
      (totalCostEur === best.totalCostEur &&
        pricing.priceEur / pricing.packSize <
          best.pricing.priceEur / best.pricing.packSize)
    ) {
      best = { storeId, pricing, packsToBuy, totalCostEur };
    }
  }

  if (!best) {
    const fallbackStore = stores[0] ?? 'lidl';
    const pricing = ingredient.stores[fallbackStore] ?? ingredient.stores.lidl;
    const packsToBuy = neededQty <= 0 ? 1 : Math.ceil(neededQty / pricing.packSize);
    return {
      storeId: fallbackStore,
      pricing,
      packsToBuy,
      totalCostEur: roundEur(packsToBuy * pricing.priceEur),
    };
  }

  return best;
}

/**
 * Estimates the proportional ingredient cost for 1 serving of a recipe
 * (useful for recipe cards and sorting).
 */
export function estimateRecipeCostPerServing(
  recipe: Recipe,
  selectedStores: SupermarketId[],
): number {
  let total = 0;
  for (const ing of recipe.ingredients) {
    const item = INGREDIENT_MAP[ing.ingredientId];
    if (!item) {
      total += 0.75; // fallback estimate for unmatched custom ingredient
      continue;
    }
    const best = getBestStoreOption(item, selectedStores, ing.amount);
    const unitPrice = best.pricing.priceEur / best.pricing.packSize;
    total += unitPrice * ing.amount;
  }
  return roundEur(total / Math.max(1, recipe.baseServings));
}

export interface ShoppingListResult {
  shoppingItems: ShoppingListItem[];
  pantryCoveredItems: ShoppingListItem[];
  totalEstimatedCostEur: number;
  totalPantrySavingsEur: number;
  sharedPerishableCount: number;
  estimatedWasteReductionPct: number;
}

/**
 * Aggregates every non-leftover cooked meal in the week, subtracts user pantry stock,
 * rounds up to realistic Dutch supermarket pack sizes, and calculates live basket total.
 */
export function buildShoppingList(
  meals: PlannedMeal[],
  recipesById: Record<string, Recipe>,
  selectedStores: SupermarketId[],
  pantryItems: PantryItem[],
  previousChecked?: Record<string, boolean>,
): ShoppingListResult {
  const pantryQtyByIngredient = new Map<string, number>();
  for (const p of pantryItems) {
    pantryQtyByIngredient.set(
      p.ingredientId,
      (pantryQtyByIngredient.get(p.ingredientId) ?? 0) + Math.max(0, p.quantity),
    );
  }

  interface AggregatedNeed {
    ingredientId: string;
    customName?: string;
    unit: MetricUnit;
    totalNeeded: number;
    recipeIds: Set<string>;
    recipeTitles: Set<string>;
  }

  const needsMap = new Map<string, AggregatedNeed>();

  for (const meal of meals) {
    // Leftover slots draw from their source batch-cook session so we never double-buy
    if (meal.isLeftover) continue;
    const recipe = recipesById[meal.recipeId];
    if (!recipe) continue;

    const scale = meal.cookServings / Math.max(1, recipe.baseServings);
    for (const ing of recipe.ingredients) {
      const key = ing.ingredientId;
      const existing = needsMap.get(key);
      const scaledAmount = ing.amount * scale;
      if (existing) {
        existing.totalNeeded += scaledAmount;
        existing.recipeIds.add(recipe.id);
        existing.recipeTitles.add(recipe.title);
      } else {
        needsMap.set(key, {
          ingredientId: key,
          customName: ing.customName,
          unit: ing.unit,
          totalNeeded: scaledAmount,
          recipeIds: new Set([recipe.id]),
          recipeTitles: new Set([recipe.title]),
        });
      }
    }
  }

  const shoppingItems: ShoppingListItem[] = [];
  const pantryCoveredItems: ShoppingListItem[] = [];

  let totalEstimatedCostEur = 0;
  let totalPantrySavingsEur = 0;
  let sharedPerishableCount = 0;
  let perishableUtilSum = 0;
  let perishableCount = 0;

  for (const need of needsMap.values()) {
    const dbIngredient = INGREDIENT_MAP[need.ingredientId];
    const totalNeeded = Math.round(need.totalNeeded * 100) / 100;
    const pantryHave = pantryQtyByIngredient.get(need.ingredientId) ?? 0;
    const coveredByPantry = Math.min(totalNeeded, pantryHave);
    const netToBuy = Math.max(0, Math.round((totalNeeded - coveredByPantry) * 100) / 100);
    const usedInRecipes = Array.from(need.recipeTitles);

    if (!dbIngredient) {
      // Unmatched custom recipe ingredient fallback
      const fallbackStore = selectedStores[0] ?? 'ah';
      const fallbackPrice = 1.99;
      const estimatedCostEur = netToBuy > 0 ? fallbackPrice : 0;
      const pantrySavedEur = coveredByPantry > 0 ? fallbackPrice : 0;
      const item: ShoppingListItem = {
        ingredientId: need.ingredientId,
        ingredientName: need.customName ?? need.ingredientId,
        dutchName: need.customName ?? need.ingredientId,
        aisle: 'grains_pantry',
        unit: need.unit,
        totalNeeded,
        coveredByPantry,
        netToBuy,
        storeId: fallbackStore,
        storeProductName: need.customName ?? need.ingredientId,
        packSize: Math.max(1, totalNeeded),
        packLabel: formatMetricQuantity(totalNeeded, need.unit),
        packsToBuy: netToBuy > 0 ? 1 : 0,
        totalBoughtQty: netToBuy,
        leftoverQtyAfterWeek: 0,
        unitPackPriceEur: fallbackPrice,
        estimatedCostEur,
        pantrySavedEur,
        usedInRecipes,
        isPerishable: false,
        utilizationRatio: 1,
        checked: Boolean(previousChecked?.[need.ingredientId]),
      };
      if (netToBuy > 0) {
        shoppingItems.push(item);
        totalEstimatedCostEur += estimatedCostEur;
      }
      if (coveredByPantry > 0) {
        pantryCoveredItems.push(item);
        totalPantrySavingsEur += pantrySavedEur;
      }
      continue;
    }

    const fullCostWithoutPantry = getBestStoreOption(
      dbIngredient,
      selectedStores,
      totalNeeded,
    );
    const bestForNet =
      netToBuy > 0
        ? getBestStoreOption(dbIngredient, selectedStores, netToBuy)
        : fullCostWithoutPantry;

    const packsToBuy = netToBuy > 0 ? bestForNet.packsToBuy : 0;
    const estimatedCostEur = netToBuy > 0 ? bestForNet.totalCostEur : 0;
    const totalBoughtQty = packsToBuy * bestForNet.pricing.packSize;
    const leftoverQtyAfterWeek = Math.max(
      0,
      Math.round((totalBoughtQty - netToBuy) * 10) / 10,
    );
    // Exact euros saved by pantry = packs avoided * pack price, or proportional value if partially saved
    const packDiffSavings = roundEur(
      Math.max(0, fullCostWithoutPantry.totalCostEur - estimatedCostEur),
    );
    const proportionalSavings = roundEur(
      (coveredByPantry / bestForNet.pricing.packSize) *
        bestForNet.pricing.priceEur,
    );
    const pantrySavedEur =
      coveredByPantry > 0 ? Math.max(packDiffSavings, proportionalSavings) : 0;

    const utilizationRatio =
      totalBoughtQty > 0
        ? Math.min(1, Math.round((netToBuy / totalBoughtQty) * 100) / 100)
        : 1;

    if (dbIngredient.isPerishable) {
      perishableCount += 1;
      perishableUtilSum += utilizationRatio;
      if (need.recipeIds.size >= 2) {
        sharedPerishableCount += 1;
      }
    }

    const item: ShoppingListItem = {
      ingredientId: dbIngredient.id,
      ingredientName: dbIngredient.name,
      dutchName: dbIngredient.dutchName,
      aisle: dbIngredient.aisle,
      unit: dbIngredient.unit,
      totalNeeded,
      coveredByPantry,
      netToBuy,
      storeId: bestForNet.storeId,
      storeProductName: bestForNet.pricing.productNameNl,
      packSize: bestForNet.pricing.packSize,
      packLabel: bestForNet.pricing.packLabel,
      packsToBuy,
      totalBoughtQty,
      leftoverQtyAfterWeek,
      unitPackPriceEur: bestForNet.pricing.priceEur,
      estimatedCostEur,
      pantrySavedEur,
      usedInRecipes,
      isPerishable: dbIngredient.isPerishable,
      utilizationRatio,
      checked: Boolean(previousChecked?.[dbIngredient.id]),
    };

    if (netToBuy > 0) {
      shoppingItems.push(item);
      totalEstimatedCostEur += estimatedCostEur;
    }
    if (coveredByPantry > 0) {
      pantryCoveredItems.push(item);
      totalPantrySavingsEur += pantrySavedEur;
    }
  }

  shoppingItems.sort((a, b) => {
    const aisleDiff =
      (AISLE_MAP[a.aisle]?.order ?? 99) - (AISLE_MAP[b.aisle]?.order ?? 99);
    if (aisleDiff !== 0) return aisleDiff;
    return a.ingredientName.localeCompare(b.ingredientName);
  });

  pantryCoveredItems.sort((a, b) =>
    a.ingredientName.localeCompare(b.ingredientName),
  );

  const avgPerishableUtil =
    perishableCount > 0 ? perishableUtilSum / perishableCount : 1;
  const estimatedWasteReductionPct = Math.round(avgPerishableUtil * 100);

  return {
    shoppingItems,
    pantryCoveredItems,
    totalEstimatedCostEur: roundEur(totalEstimatedCostEur),
    totalPantrySavingsEur: roundEur(totalPantrySavingsEur),
    sharedPerishableCount,
    estimatedWasteReductionPct,
  };
}
