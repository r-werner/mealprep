import { INGREDIENT_MAP } from '../data/database';
import { getBestStoreOption } from './pricing';
import type {
  NutritionRecommendation,
  NutritionTotals,
  Recipe,
  SupermarketId,
  WeeklyNutritionRecord,
  WeeklyPlan,
} from '../types';

export function emptyNutritionTotals(): NutritionTotals {
  return {
    kcal: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    ironMg: 0,
    vegServings: 0,
    healthyFatServings: 0,
    uniqueWholeFoods: 0,
  };
}

function toGrams(amount: number, unit: 'g' | 'ml' | 'pcs', gramsPerPiece = 100): number {
  if (unit === 'pcs') return amount * gramsPerPiece;
  return amount; // g or ml (~1g/ml density approximation for milk/oil/broth)
}

export function computeRecipeNutritionPerServing(recipe: Recipe): NutritionTotals {
  const totals = emptyNutritionTotals();
  const uniqueIds = new Set<string>();
  const divisor = Math.max(1, recipe.baseServings);

  for (const ing of recipe.ingredients) {
    const db = INGREDIENT_MAP[ing.ingredientId];
    if (!db) continue;
    uniqueIds.add(db.id);

    const grams = toGrams(ing.amount, ing.unit, db.gramsPerPiece ?? 100);
    const factor = grams / 100 / divisor;
    const n = db.nutritionPer100g;

    totals.kcal += n.kcal * factor;
    totals.protein += n.protein * factor;
    totals.carbs += n.carbs * factor;
    totals.fat += n.fat * factor;
    totals.fiber += n.fiber * factor;
    totals.ironMg += n.ironMg * factor;

    if (db.isVegetable) {
      totals.vegServings += grams / 80 / divisor;
    }
    if (db.isHealthyFat && grams / divisor >= 8) {
      totals.healthyFatServings += Math.min(1.5, grams / divisor / 20);
    }
  }

  return {
    kcal: Math.round(totals.kcal),
    protein: Math.round(totals.protein * 10) / 10,
    carbs: Math.round(totals.carbs * 10) / 10,
    fat: Math.round(totals.fat * 10) / 10,
    fiber: Math.round(totals.fiber * 10) / 10,
    ironMg: Math.round(totals.ironMg * 10) / 10,
    vegServings: Math.round(totals.vegServings * 10) / 10,
    healthyFatServings: Math.round(totals.healthyFatServings * 10) / 10,
    uniqueWholeFoods: uniqueIds.size,
  };
}

/**
 * Computes per-person daily nutritional averages across the entire planned week.
 */
export function computeWeeklyNutrition(
  plan: WeeklyPlan,
  recipesById: Record<string, Recipe>,
): WeeklyNutritionRecord {
  const sum = emptyNutritionTotals();
  const uniqueWholeFoods = new Set<string>();
  const activeDays = new Set<number>();

  for (const meal of plan.meals) {
    const recipe = recipesById[meal.recipeId];
    if (!recipe) continue;
    activeDays.add(meal.dayIndex);

    // Nutrition per person (1 serving per person eating)
    const perServing = computeRecipeNutritionPerServing(recipe);
    sum.kcal += perServing.kcal;
    sum.protein += perServing.protein;
    sum.carbs += perServing.carbs;
    sum.fat += perServing.fat;
    sum.fiber += perServing.fiber;
    sum.ironMg += perServing.ironMg;
    sum.vegServings += perServing.vegServings;
    sum.healthyFatServings += perServing.healthyFatServings;

    for (const ing of recipe.ingredients) {
      const db = INGREDIENT_MAP[ing.ingredientId];
      if (db && !db.pantryStaple) {
        uniqueWholeFoods.add(db.id);
      }
    }
  }

  const daysCovered = Math.max(1, activeDays.size);
  return {
    id: plan.id,
    weekLabel: plan.weekLabel,
    recordedAt: plan.createdAt,
    daysCovered,
    estimatedSpendEur: plan.totalEstimatedCostEur,
    isCurrent: true,
    dailyAverage: {
      kcal: Math.round(sum.kcal / daysCovered),
      protein: Math.round((sum.protein / daysCovered) * 10) / 10,
      carbs: Math.round((sum.carbs / daysCovered) * 10) / 10,
      fat: Math.round((sum.fat / daysCovered) * 10) / 10,
      fiber: Math.round((sum.fiber / daysCovered) * 10) / 10,
      ironMg: Math.round((sum.ironMg / daysCovered) * 10) / 10,
      vegServings: Math.round((sum.vegServings / daysCovered) * 10) / 10,
      healthyFatServings: Math.round((sum.healthyFatServings / daysCovered) * 10) / 10,
      uniqueWholeFoods: uniqueWholeFoods.size,
    },
  };
}

export interface MultiWeekNutritionSummary {
  rollingAverage: NutritionTotals;
  weeksIncluded: number;
  macroSplitPct: { protein: number; carbs: number; fat: number };
  varietyScore: number; // 0..100
}

export function computeMultiWeekSummary(
  records: WeeklyNutritionRecord[],
): MultiWeekNutritionSummary {
  if (records.length === 0) {
    return {
      rollingAverage: emptyNutritionTotals(),
      weeksIncluded: 0,
      macroSplitPct: { protein: 25, carbs: 50, fat: 25 },
      varietyScore: 0,
    };
  }

  const recent = records.slice(0, 4);
  const count = recent.length;
  const avg = emptyNutritionTotals();

  for (const r of recent) {
    avg.kcal += r.dailyAverage.kcal;
    avg.protein += r.dailyAverage.protein;
    avg.carbs += r.dailyAverage.carbs;
    avg.fat += r.dailyAverage.fat;
    avg.fiber += r.dailyAverage.fiber;
    avg.ironMg += r.dailyAverage.ironMg;
    avg.vegServings += r.dailyAverage.vegServings;
    avg.healthyFatServings += r.dailyAverage.healthyFatServings;
    avg.uniqueWholeFoods += r.dailyAverage.uniqueWholeFoods;
  }

  const rollingAverage: NutritionTotals = {
    kcal: Math.round(avg.kcal / count),
    protein: Math.round((avg.protein / count) * 10) / 10,
    carbs: Math.round((avg.carbs / count) * 10) / 10,
    fat: Math.round((avg.fat / count) * 10) / 10,
    fiber: Math.round((avg.fiber / count) * 10) / 10,
    ironMg: Math.round((avg.ironMg / count) * 10) / 10,
    vegServings: Math.round((avg.vegServings / count) * 10) / 10,
    healthyFatServings: Math.round((avg.healthyFatServings / count) * 10) / 10,
    uniqueWholeFoods: Math.round(avg.uniqueWholeFoods / count),
  };

  const pCal = rollingAverage.protein * 4;
  const cCal = rollingAverage.carbs * 4;
  const fCal = rollingAverage.fat * 9;
  const totalMacroCal = Math.max(1, pCal + cCal + fCal);

  const proteinPct = Math.round((pCal / totalMacroCal) * 100);
  const carbsPct = Math.round((cCal / totalMacroCal) * 100);
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct);

  const vegRatio = Math.min(1, rollingAverage.vegServings / 3.5);
  const fiberRatio = Math.min(1, rollingAverage.fiber / 28);
  const proteinRatio = Math.min(1, rollingAverage.protein / 70);
  const ironRatio = Math.min(1, rollingAverage.ironMg / 12);
  const fatRatio = Math.min(1, rollingAverage.healthyFatServings / 1.5);
  const diversityRatio = Math.min(1, rollingAverage.uniqueWholeFoods / 16);

  const varietyScore = Math.round(
    (vegRatio * 0.25 +
      fiberRatio * 0.2 +
      proteinRatio * 0.2 +
      ironRatio * 0.15 +
      fatRatio * 0.1 +
      diversityRatio * 0.1) *
      100,
  );

  return {
    rollingAverage,
    weeksIncluded: count,
    macroSplitPct: { protein: proteinPct, carbs: carbsPct, fat: fatPct },
    varietyScore,
  };
}

/**
 * Flags nutritional gaps across this week and the rolling multi-week view,
 * recommending cheap Maastricht supermarket staples from the local JSON DB.
 */
export function generateNutritionRecommendations(
  current: WeeklyNutritionRecord,
  rollingAvg: NutritionTotals,
  selectedStores: SupermarketId[],
  remainingBudgetEur: number,
): NutritionRecommendation[] {
  const recs: NutritionRecommendation[] = [];

  const addRec = (
    id: string,
    metric: NutritionRecommendation['metric'],
    severity: 'info' | 'warning',
    title: string,
    detail: string,
    ingredientId: string,
  ) => {
    const ing = INGREDIENT_MAP[ingredientId];
    if (!ing) return;
    const best = getBestStoreOption(ing, selectedStores, ing.stores.lidl.packSize);
    recs.push({
      id,
      severity,
      metric,
      title,
      detail,
      suggestedIngredientId: ingredientId,
      storeId: best.storeId,
      packLabel: best.pricing.packLabel,
      priceEur: best.pricing.priceEur,
      productNameNl: best.pricing.productNameNl,
      fitsRemainingBudget: best.pricing.priceEur <= Math.max(0, remainingBudgetEur),
    });
  };

  if (current.dailyAverage.vegServings < 2.8 || rollingAvg.vegServings < 2.8) {
    addRec(
      'low-veg-spinach',
      'vegetables',
      'warning',
      'Vegetables running low this week',
      `Averaging ${current.dailyAverage.vegServings} veg servings/day (target 3+). Toss a handful of frozen spinach into pasta, omelets, or curry.`,
      'frozen_spinach',
    );
    addRec(
      'low-veg-carrots',
      'vegetables',
      'info',
      'Cheap crunch for snacks & stir-fries',
      '1kg of winterpeen lasts 2 weeks in the fridge and boosts daily veg variety for ~€1.',
      'carrots',
    );
  }

  if (current.dailyAverage.protein < 62 || rollingAvg.protein < 62) {
    addRec(
      'low-protein-kwark',
      'protein',
      'warning',
      'Protein intake could use a boost',
      `Averaging ${current.dailyAverage.protein}g/day (target 65g+). Dutch magere kwark delivers 46g protein per 500g tub.`,
      'kwark',
    );
    addRec(
      'low-protein-eggs',
      'protein',
      'info',
      'Easy protein topper: Scharreleieren',
      'Add a boiled or fried egg to noodles, rice, or toast for +7g complete protein.',
      'eggs',
    );
  }

  if (current.dailyAverage.fiber < 24 || rollingAvg.fiber < 24) {
    addRec(
      'low-fiber-lentils',
      'fiber',
      'warning',
      'Fiber is slightly below student target',
      `Averaging ${current.dailyAverage.fiber}g/day (target 25–30g). Red lentils cook in 15 min and double the fiber in sauces or soups.`,
      'red_lentils',
    );
  }

  if (current.dailyAverage.ironMg < 10.5 || rollingAvg.ironMg < 10.5) {
    addRec(
      'low-iron-beans',
      'iron',
      'info',
      'Support study focus with more iron',
      `Averaging ${current.dailyAverage.ironMg}mg iron/day (target 11–14mg). Canned black beans are cheap, ready in 1 minute, and iron-rich.`,
      'canned_black_beans',
    );
  }

  if (
    current.dailyAverage.healthyFatServings < 1.2 ||
    rollingAvg.healthyFatServings < 1.2
  ) {
    addRec(
      'low-fats-pb',
      'healthy_fats',
      'info',
      'Add budget-friendly healthy fats',
      '100% peanut butter or walnuts add brain-friendly unsaturated fats to oats, snacks, and noodle sauces.',
      'peanut_butter',
    );
  }

  return recs;
}

/**
 * Starter historical weeks so the Multi-Week Nutritional Balance tab is immediately
 * meaningful on first launch while the user builds up their own archived weeks.
 */
export function createSeedNutritionHistory(): WeeklyNutritionRecord[] {
  const now = new Date();
  const weeksAgo = (w: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - w * 7);
    return d.toISOString();
  };

  return [
    {
      id: 'seed-week-minus-1',
      weekLabel: 'Last Week',
      recordedAt: weeksAgo(1),
      daysCovered: 7,
      estimatedSpendEur: 33.4,
      dailyAverage: {
        kcal: 1920,
        protein: 74,
        carbs: 238,
        fat: 66,
        fiber: 29,
        ironMg: 12.8,
        vegServings: 3.1,
        healthyFatServings: 1.7,
        uniqueWholeFoods: 15,
      },
    },
    {
      id: 'seed-week-minus-2',
      weekLabel: '2 Weeks Ago',
      recordedAt: weeksAgo(2),
      daysCovered: 7,
      estimatedSpendEur: 29.8,
      dailyAverage: {
        kcal: 1840,
        protein: 61,
        carbs: 245,
        fat: 59,
        fiber: 23,
        ironMg: 10.4,
        vegServings: 2.3,
        healthyFatServings: 1.3,
        uniqueWholeFoods: 12,
      },
    },
    {
      id: 'seed-week-minus-3',
      weekLabel: '3 Weeks Ago',
      recordedAt: weeksAgo(3),
      daysCovered: 7,
      estimatedSpendEur: 36.2,
      dailyAverage: {
        kcal: 2010,
        protein: 81,
        carbs: 229,
        fat: 72,
        fiber: 31,
        ironMg: 13.6,
        vegServings: 3.4,
        healthyFatServings: 2.0,
        uniqueWholeFoods: 17,
      },
    },
  ];
}
