import { describe, expect, it } from 'vitest';
import {
  INGREDIENT_MAP,
  INGREDIENTS,
  SEED_RECIPES,
} from '../../data/database';
import {
  computeMultiWeekSummary,
  computeRecipeNutritionPerServing,
  computeWeeklyNutrition,
  createSeedNutritionHistory,
  generateNutritionRecommendations,
} from '../nutrition';
import { parsePantryQuickAdd } from '../pantryParser';
import {
  generateWeeklyPlan,
  recipeFitsEquipment,
  swapMealInPlan,
} from '../planner';
import { buildShoppingList, formatMetricQuantity } from '../pricing';
import {
  extractRecipeFromHtml,
  finalizeImportedRecipe,
  parseRecipeText,
} from '../recipeImporter';
import type { PantryItem, PlannerConfig } from '../../types';

const BASE_CONFIG: PlannerConfig = {
  weeklyBudgetEur: 35,
  selectedSupermarkets: ['lidl', 'ah'],
  peopleCount: 1,
  occasion: 'exam_week',
  enabledSlots: {
    breakfast: true,
    lunch: true,
    dinner: true,
    snack: true,
  },
  availableEquipment: ['stove', 'microwave', 'freezer'],
  effortPreference: 'mixed',
};

describe('Modular Maastricht JSON databases', () => {
  it('seeds 25–30 realistic student-friendly Dutch recipes', () => {
    expect(SEED_RECIPES.length).toBeGreaterThanOrEqual(25);
    expect(SEED_RECIPES.length).toBeLessThanOrEqual(30);
  });

  it('maps every recipe ingredient to a valid Dutch supermarket JSON ingredient with all 4 store tiers', () => {
    for (const recipe of SEED_RECIPES) {
      expect(recipe.ingredients.length).toBeGreaterThan(0);
      expect(recipe.steps.length).toBeGreaterThan(0);
      for (const ing of recipe.ingredients) {
        const db = INGREDIENT_MAP[ing.ingredientId];
        expect(db, `Missing DB ingredient ${ing.ingredientId} in ${recipe.id}`).toBeDefined();
        expect(ing.unit).toBe(db.unit);
        expect(db.stores.ah.priceEur).toBeGreaterThan(0);
        expect(db.stores.lidl.priceEur).toBeGreaterThan(0);
        expect(db.stores.jumbo.priceEur).toBeGreaterThan(0);
        expect(db.stores.aldi.priceEur).toBeGreaterThan(0);
      }
    }
  });

  it('formats quantities exclusively in metric units', () => {
    expect(formatMetricQuantity(450, 'g')).toBe('450g');
    expect(formatMetricQuantity(1250, 'g')).toBe('1.25kg');
    expect(formatMetricQuantity(1000, 'ml')).toBe('1L');
    expect(formatMetricQuantity(0.5, 'pcs')).toBe('½ pc');
    expect(INGREDIENTS.every((i) => ['g', 'ml', 'pcs'].includes(i.unit))).toBe(true);
  });
});

describe('Pantry quick-add parser & subtraction', () => {
  it('parses natural student pantry phrases including fractions and Dutch names', () => {
    const res = parsePantryQuickAdd(
      '300g rice, 4 eggs, olive oil, half a jar of pesto, 250ml melk',
    );
    expect(res.unmatched).toHaveLength(0);

    const byId = Object.fromEntries(res.matched.map((m) => [m.ingredient.id, m]));
    expect(byId.basmati_rice.quantity).toBe(300);
    expect(byId.eggs.quantity).toBe(4);
    expect(byId.olive_oil.quantity).toBeGreaterThan(100);
    expect(byId.green_pesto.quantity).toBe(95); // half of 190g jar
    expect(byId.milk.quantity).toBe(250);
  });

  it('subtracts pantry items from the shopping list and tracks savings', () => {
    const emptyPlan = generateWeeklyPlan(BASE_CONFIG, SEED_RECIPES, [], 101);
    const stockedPantry: PantryItem[] = emptyPlan.shoppingItems
      .slice(0, 4)
      .map((item) => ({
        id: `p-${item.ingredientId}`,
        ingredientId: item.ingredientId,
        quantity: item.totalNeeded,
        unit: item.unit,
        updatedAt: new Date().toISOString(),
      }));

    const recipesById = Object.fromEntries(SEED_RECIPES.map((r) => [r.id, r]));
    const withPantry = buildShoppingList(
      emptyPlan.meals,
      recipesById,
      BASE_CONFIG.selectedSupermarkets,
      stockedPantry,
    );

    expect(withPantry.totalEstimatedCostEur).toBeLessThan(
      emptyPlan.totalEstimatedCostEur,
    );
    expect(withPantry.totalPantrySavingsEur).toBeGreaterThan(0);
    expect(withPantry.pantryCoveredItems.length).toBeGreaterThanOrEqual(4);
    // Fully covered items are skipped from the active buy list
    for (const p of stockedPantry) {
      expect(
        withPantry.shoppingItems.find((i) => i.ingredientId === p.ingredientId),
      ).toBeUndefined();
    }
  });
});

describe('Budget-capped meal planner, equipment filter & batch leftovers', () => {
  it('strictly respects kitchen equipment constraints (microwave-only dorm test)', () => {
    const dormConfig: PlannerConfig = {
      ...BASE_CONFIG,
      availableEquipment: ['microwave'],
      weeklyBudgetEur: 45,
    };
    const plan = generateWeeklyPlan(dormConfig, SEED_RECIPES, [], 202);
    const recipesById = Object.fromEntries(SEED_RECIPES.map((r) => [r.id, r]));

    expect(plan.meals.length).toBeGreaterThan(0);
    for (const meal of plan.meals) {
      const recipe = recipesById[meal.recipeId];
      expect(recipeFitsEquipment(recipe, ['microwave'])).toBe(true);
    }
  });

  it('enforces the weekly euro budget cap and schedules batch-cooked leftovers', () => {
    const plan = generateWeeklyPlan(
      { ...BASE_CONFIG, weeklyBudgetEur: 35 },
      SEED_RECIPES,
      [],
      303,
    );
    expect(plan.withinBudget).toBe(true);
    expect(plan.totalEstimatedCostEur).toBeLessThanOrEqual(35);

    const batchCooks = plan.meals.filter((m) => m.isBatchCook);
    const leftovers = plan.meals.filter((m) => m.isLeftover);
    expect(batchCooks.length).toBeGreaterThanOrEqual(1);
    expect(leftovers.length).toBeGreaterThanOrEqual(1);
    expect(batchCooks[0].batchLabel).toContain('Cook');
    expect(leftovers[0].leftoverLabel).toContain('Leftover from');
    expect(leftovers[0].cookServings).toBe(0);
  });

  it('flags an impossible budget clearly instead of silently failing', () => {
    const impossible = generateWeeklyPlan(
      { ...BASE_CONFIG, weeklyBudgetEur: 8, peopleCount: 3 },
      SEED_RECIPES,
      [],
      404,
    );
    expect(impossible.withinBudget).toBe(false);
    expect(impossible.budgetWarning).toBeTruthy();
  });

  it('swaps a single meal and recalculates the shopping list cleanly', () => {
    const plan = generateWeeklyPlan(BASE_CONFIG, SEED_RECIPES, [], 505);
    const dinner = plan.meals.find((m) => m.slot === 'dinner' && !m.isLeftover)!;
    const altRecipe = SEED_RECIPES.find(
      (r) =>
        r.slots.includes('dinner') &&
        r.id !== dinner.recipeId &&
        r.batchFriendly,
    )!;

    const swapped = swapMealInPlan(plan, dinner.id, altRecipe.id, SEED_RECIPES, []);
    const updatedDinner = swapped.meals.find((m) => m.id === dinner.id)!;
    expect(updatedDinner.recipeId).toBe(altRecipe.id);
    expect(swapped.shoppingItems.length).toBeGreaterThan(0);
  });
});

describe('Daily Bite-style custom recipe importer', () => {
  it('parses raw text, converts imperial units & °F to strict metric, detects timers, and maps Dutch DB ingredients', () => {
    const draft = parseRecipeText(`Garlic Spinach Pasta Bake
Servings: 3
Time: 25 min
Ingredients:
- 1 lb pasta
- 2 cups fresh spinach
- 1 cup milk
- 2 cloves garlic
Steps:
1. Preheat oven to 400°F and boil pasta for 10 minutes.
2. Bake dish for 15 minutes until bubbling.`);

    expect(draft.title).toBe('Garlic Spinach Pasta Bake');
    expect(draft.baseServings).toBe(3);
    expect(draft.equipment).toContain('oven');
    expect(draft.equipment).toContain('stove');

    const pasta = draft.ingredients.find((i) => i.ingredientId === 'pasta_penne');
    expect(pasta).toBeDefined();
    expect(pasta!.unit).toBe('g');
    expect(pasta!.amount).toBeGreaterThan(400);

    expect(draft.steps[0].instruction).toContain('205°C');
    expect(draft.steps[0].timerSeconds).toBe(600);
    expect(draft.steps[1].timerSeconds).toBe(900);

    const finalized = finalizeImportedRecipe(draft);
    expect(finalized.isCustom).toBe(true);
    expect(computeRecipeNutritionPerServing(finalized).kcal).toBeGreaterThan(200);
  });

  it('extracts Schema.org JSON-LD Recipe blocks from Dutch supermarket/blog HTML', () => {
    const mockHtml = `<html><head><script type="application/ld+json">{
      "@context": "https://schema.org",
      "@type": "Recipe",
      "name": "Snelle Spinazie Curry",
      "recipeYield": "4 personen",
      "totalTime": "PT25M",
      "recipeIngredient": ["250g rode linzen", "450g diepvries spinazie", "400ml kokosmelk"],
      "recipeInstructions": [{"@type": "HowToStep", "text": "Simmer lentils for 15 minutes."}]
    }</script></head></html>`;

    const draft = extractRecipeFromHtml(mockHtml, 'https://www.ah.nl/allerhande/test');
    expect(draft).not.toBeNull();
    expect(draft!.title).toBe('Snelle Spinazie Curry');
    expect(draft!.baseServings).toBe(4);
    expect(draft!.ingredients.map((i) => i.ingredientId)).toEqual(
      expect.arrayContaining(['red_lentils', 'frozen_spinach', 'coconut_milk']),
    );
    expect(draft!.steps[0].timerSeconds).toBe(900);
  });
});

describe('Multi-week nutrition engine & supermarket boosters', () => {
  it('computes rolling multi-week averages and suggests cheap Maastricht additions when veg/protein are low', () => {
    const plan = generateWeeklyPlan(BASE_CONFIG, SEED_RECIPES, [], 606);
    const recipesById = Object.fromEntries(SEED_RECIPES.map((r) => [r.id, r]));
    const current = computeWeeklyNutrition(plan, recipesById);
    const history = createSeedNutritionHistory();
    const summary = computeMultiWeekSummary([current, ...history]);

    expect(summary.weeksIncluded).toBe(4);
    expect(summary.varietyScore).toBeGreaterThan(0);
    expect(
      summary.macroSplitPct.protein +
        summary.macroSplitPct.carbs +
        summary.macroSplitPct.fat,
    ).toBe(100);

    const lowWeek = {
      ...current,
      dailyAverage: {
        ...current.dailyAverage,
        vegServings: 1.2,
        protein: 42,
        fiber: 15,
      },
    };
    const recs = generateNutritionRecommendations(
      lowWeek,
      lowWeek.dailyAverage,
      ['lidl', 'aldi'],
      5.0,
    );
    expect(recs.some((r) => r.suggestedIngredientId === 'frozen_spinach')).toBe(true);
    expect(recs.some((r) => r.suggestedIngredientId === 'kwark')).toBe(true);
    expect(recs.some((r) => r.suggestedIngredientId === 'red_lentils')).toBe(true);
    expect(recs.every((r) => r.priceEur < 3.5)).toBe(true);
  });
});
