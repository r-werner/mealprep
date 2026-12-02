import { DAYS_OF_WEEK, INGREDIENT_MAP, MEAL_SLOT_META } from '../data/database';
import { buildShoppingList, getBestStoreOption, roundEur } from './pricing';
import type {
  DayIndex,
  EquipmentId,
  MealSlot,
  PantryItem,
  PlannedMeal,
  PlannerConfig,
  Recipe,
  WeeklyPlan,
} from '../types';

/**
 * Deterministic PRNG so regenerating with a new seed produces varied, reproducible plans.
 */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Strict equipment compatibility check:
 * - Every tool listed in `recipe.equipment` MUST be in `availableEquipment`.
 * - If `recipe.equipmentAnyOf` is provided, AT LEAST ONE must be in `availableEquipment`.
 */
export function recipeFitsEquipment(
  recipe: Recipe,
  availableEquipment: EquipmentId[],
): boolean {
  const owned = new Set<EquipmentId>(availableEquipment);
  for (const req of recipe.equipment) {
    if (!owned.has(req)) return false;
  }
  if (recipe.equipmentAnyOf && recipe.equipmentAnyOf.length > 0) {
    const hasAny = recipe.equipmentAnyOf.some((tool) => owned.has(tool));
    if (!hasAny) return false;
  }
  return true;
}

export function getEligibleRecipesForSlot(
  allRecipes: Recipe[],
  slot: MealSlot,
  config: PlannerConfig,
  allowEffortFallback = true,
): Recipe[] {
  const bySlotAndEquip = allRecipes.filter(
    (r) =>
      r.slots.includes(slot) &&
      recipeFitsEquipment(r, config.availableEquipment),
  );

  if (bySlotAndEquip.length === 0) return [];

  if (config.effortPreference === 'low') {
    const lowOnly = bySlotAndEquip.filter((r) => r.effort === 'low');
    if (lowOnly.length > 0 || !allowEffortFallback) return lowOnly;
  }

  return bySlotAndEquip;
}

function makeMealId(dayIndex: DayIndex, slot: MealSlot): string {
  return `meal-d${dayIndex}-${slot}`;
}

function formatDayShort(dayIndex: DayIndex): string {
  return DAYS_OF_WEEK[dayIndex]?.short ?? `D${dayIndex}`;
}

function updateBatchLineageLabels(meals: PlannedMeal[]): PlannedMeal[] {
  const byId = new Map<string, PlannedMeal>();
  const childrenBySource = new Map<string, PlannedMeal[]>();

  for (const m of meals) {
    byId.set(m.id, m);
    if (m.isLeftover && m.sourceMealId) {
      const list = childrenBySource.get(m.sourceMealId) ?? [];
      list.push(m);
      childrenBySource.set(m.sourceMealId, list);
    }
  }

  return meals.map((meal) => {
    if (meal.isLeftover && meal.sourceMealId) {
      const source = byId.get(meal.sourceMealId);
      const sourceText = source
        ? `${formatDayShort(source.dayIndex)} ${MEAL_SLOT_META[source.slot].shortLabel}`
        : 'earlier batch';
      return {
        ...meal,
        leftoverLabel: `Leftover from ${sourceText}`,
        batchLabel: undefined,
      };
    }

    const leftovers = (childrenBySource.get(meal.id) ?? []).sort(
      (a, b) => a.dayIndex - b.dayIndex,
    );
    if (leftovers.length > 0) {
      const targetStr = leftovers
        .map(
          (l) =>
            `${formatDayShort(l.dayIndex)} ${MEAL_SLOT_META[l.slot].shortLabel}`,
        )
        .join(' & ');
      return {
        ...meal,
        isBatchCook: true,
        cookServings:
          meal.eatServings +
          leftovers.reduce((sum, l) => sum + l.eatServings, 0),
        batchLabel: `Cook ${formatDayShort(meal.dayIndex)} → Eat ${targetStr}`,
        leftoverLabel: undefined,
      };
    }

    return {
      ...meal,
      isBatchCook: false,
      cookServings: meal.eatServings,
      batchLabel: undefined,
      leftoverLabel: undefined,
    };
  });
}

function countPantryMatches(recipe: Recipe, pantryIds: Set<string>): number {
  let count = 0;
  for (const ing of recipe.ingredients) {
    if (pantryIds.has(ing.ingredientId)) count += 1;
  }
  return count;
}

/**
 * Computes candidate score balancing:
 * 1. Pantry inventory utilization (strongest priority so existing fridge/pantry food is used first)
 * 2. Perishable ingredient overlap (pairs recipes that finish partial perishable packs!)
 * 3. Effort & occasion alignment
 * 4. Cost efficiency for the user's selected Maastricht supermarkets
 * 5. Weekly variety
 */
function scoreCandidate(
  recipe: Recipe,
  slot: MealSlot,
  dayIndex: DayIndex,
  config: PlannerConfig,
  pantryMap: Map<string, number>,
  plannedIngredientUsage: Map<string, number>,
  recipeUseCounts: Map<string, number>,
  rand: () => number,
  preferBatch: boolean,
): number {
  let score = 0;

  // 1. Pantry usage bonus
  let pantryHits = 0;
  for (const ing of recipe.ingredients) {
    const have = pantryMap.get(ing.ingredientId) ?? 0;
    if (have > 0) {
      const db = INGREDIENT_MAP[ing.ingredientId];
      pantryHits += 1;
      score += db?.isPerishable ? 24 : 11;
    }
  }
  if (pantryHits >= 2) score += 10;

  // 2. Perishable overlap optimization: reward consuming already-opened partial packs
  for (const ing of recipe.ingredients) {
    const db = INGREDIENT_MAP[ing.ingredientId];
    if (!db) continue;
    const alreadyUsed = plannedIngredientUsage.get(ing.ingredientId) ?? 0;
    if (alreadyUsed > 0) {
      const best = getBestStoreOption(db, config.selectedSupermarkets, alreadyUsed);
      const packSize = best.pricing.packSize;
      const remainderInOpenPack =
        packSize - (alreadyUsed % packSize || packSize);
      if (db.isPerishable) {
        // Huge bonus if this recipe uses up part of an already-opened perishable pack!
        score += remainderInOpenPack > 0 ? 28 : 14;
      } else {
        score += remainderInOpenPack > 0 ? 10 : 4;
      }
    }
  }

  // 3. Effort & batch-prep preference
  if (preferBatch && recipe.batchFriendly) {
    score += 22;
  }
  if (config.effortPreference === 'low') {
    score += recipe.effort === 'low' ? 20 : -35;
    if (recipe.activePrepMinutes <= 10) score += 6;
  } else if (config.effortPreference === 'high') {
    if (slot === 'dinner') {
      score += recipe.effort === 'high' ? 20 : -4;
    }
  } else {
    // mixed: encourage batch/high on Sun & Wed dinners, low-effort on busy weekdays
    if (slot === 'dinner' && (dayIndex === 0 || dayIndex === 3)) {
      if (recipe.batchFriendly) score += 16;
      if (recipe.effort === 'high') score += 10;
    } else if (recipe.effort === 'low') {
      score += 12;
    }
  }

  // 4. Occasion fit
  if (recipe.occasions?.includes(config.occasion)) {
    score += 12;
  }
  if (
    config.occasion === 'hosting_friends' &&
    slot === 'dinner' &&
    dayIndex === 5 &&
    recipe.tags.includes('hosting')
  ) {
    score += 32;
  }
  if (config.occasion === 'exam_week' && recipe.tags.includes('exam-fuel')) {
    score += 10;
  }

  // 5. Custom imported recipe mild boost so users see their imported recipes enter plans
  if (recipe.isCustom) {
    score += 14;
  }

  // 6. Cost efficiency per serving
  let estPerServing = 0;
  for (const ing of recipe.ingredients) {
    const db = INGREDIENT_MAP[ing.ingredientId];
    if (!db) continue;
    const best = getBestStoreOption(db, config.selectedSupermarkets, ing.amount);
    estPerServing += (best.pricing.priceEur / best.pricing.packSize) * ing.amount;
  }
  estPerServing /= Math.max(1, recipe.baseServings);
  const targetPerMealBudget =
    config.weeklyBudgetEur / Math.max(7, config.peopleCount * 14);
  if (estPerServing <= targetPerMealBudget) {
    score += 12;
  } else {
    score -= (estPerServing - targetPerMealBudget) * 14;
  }

  // 7. Variety penalty (more forgiving for breakfasts/snacks, stronger for dinners)
  const timesUsed = recipeUseCounts.get(recipe.id) ?? 0;
  if (timesUsed > 0) {
    const penaltyPerRepeat =
      slot === 'dinner' ? 32 : slot === 'lunch' ? 22 : 11;
    score -= timesUsed * penaltyPerRepeat;
  }

  // Small deterministic jitter for regeneration freshness
  score += rand() * 8;

  return score;
}

function recordIngredientUsage(
  usage: Map<string, number>,
  recipe: Recipe,
  cookServings: number,
): void {
  const scale = cookServings / Math.max(1, recipe.baseServings);
  for (const ing of recipe.ingredients) {
    usage.set(
      ing.ingredientId,
      (usage.get(ing.ingredientId) ?? 0) + ing.amount * scale,
    );
  }
}

export function generateWeeklyPlan(
  config: PlannerConfig,
  allRecipes: Recipe[],
  pantryItems: PantryItem[],
  seed: number = Date.now(),
): WeeklyPlan {
  const rand = mulberry32(seed);
  const recipesById: Record<string, Recipe> = Object.fromEntries(
    allRecipes.map((r) => [r.id, r]),
  );

  const pantryMap = new Map<string, number>();
  const pantryIds = new Set<string>();
  for (const p of pantryItems) {
    if (p.quantity > 0) {
      pantryMap.set(p.ingredientId, (pantryMap.get(p.ingredientId) ?? 0) + p.quantity);
      pantryIds.add(p.ingredientId);
    }
  }

  const enabledSlots = (['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).filter(
    (s) => config.enabledSlots[s],
  );
  const activeSlots: MealSlot[] =
    enabledSlots.length > 0 ? enabledSlots : ['dinner'];

  const mealsByKey = new Map<string, PlannedMeal>();
  const plannedIngredientUsage = new Map<string, number>();
  const recipeUseCounts = new Map<string, number>();

  const pickBestRecipe = (
    slot: MealSlot,
    dayIndex: DayIndex,
    preferBatch: boolean,
    requireBatchFriendly = false,
  ): Recipe | null => {
    let candidates = getEligibleRecipesForSlot(allRecipes, slot, config, true);
    if (requireBatchFriendly) {
      const batchOnly = candidates.filter((r) => r.batchFriendly);
      if (batchOnly.length > 0) candidates = batchOnly;
    }
    if (candidates.length === 0) return null;

    let best = candidates[0];
    let bestScore = -Infinity;
    for (const c of candidates) {
      const s = scoreCandidate(
        c,
        slot,
        dayIndex,
        config,
        pantryMap,
        plannedIngredientUsage,
        recipeUseCounts,
        rand,
        preferBatch,
      );
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return best;
  };

  // Phase 1: Schedule batch-cook anchor dinners on Sunday (0) and Wednesday (3)
  // and link leftovers to Mon/Tue Lunch (or Dinner if Lunch disabled) and Thu/Fri Lunch.
  if (activeSlots.includes('dinner')) {
    const batchAnchors: Array<{
      cookDay: DayIndex;
      leftoverTargets: Array<{ day: DayIndex; slot: MealSlot }>;
    }> = [
      {
        cookDay: 0,
        leftoverTargets: activeSlots.includes('lunch')
          ? [
              { day: 1, slot: 'lunch' },
              { day: 2, slot: 'lunch' },
            ]
          : [{ day: 1, slot: 'dinner' }],
      },
      {
        cookDay: 3,
        leftoverTargets: activeSlots.includes('lunch')
          ? [
              { day: 4, slot: 'lunch' },
              { day: 5, slot: 'lunch' },
            ]
          : [{ day: 4, slot: 'dinner' }],
      },
    ];

    for (const anchor of batchAnchors) {
      const recipe = pickBestRecipe('dinner', anchor.cookDay, true, true);
      if (!recipe) continue;

      const maxLeftoverCount = Math.min(
        anchor.leftoverTargets.length,
        Math.max(1, recipe.leftoverDays - 1),
      );
      const chosenLeftovers = recipe.batchFriendly
        ? anchor.leftoverTargets.slice(0, maxLeftoverCount)
        : [];

      const cookMealId = makeMealId(anchor.cookDay, 'dinner');
      const totalServings = config.peopleCount * (1 + chosenLeftovers.length);

      mealsByKey.set(cookMealId, {
        id: cookMealId,
        dayIndex: anchor.cookDay,
        slot: 'dinner',
        recipeId: recipe.id,
        eatServings: config.peopleCount,
        cookServings: totalServings,
        isBatchCook: chosenLeftovers.length > 0,
        isLeftover: false,
        pantryMatchesCount: countPantryMatches(recipe, pantryIds),
      });

      recordIngredientUsage(plannedIngredientUsage, recipe, totalServings);
      recipeUseCounts.set(recipe.id, (recipeUseCounts.get(recipe.id) ?? 0) + 1);

      for (const target of chosenLeftovers) {
        const leftoverId = makeMealId(target.day, target.slot);
        mealsByKey.set(leftoverId, {
          id: leftoverId,
          dayIndex: target.day,
          slot: target.slot,
          recipeId: recipe.id,
          eatServings: config.peopleCount,
          cookServings: 0,
          isBatchCook: false,
          isLeftover: true,
          sourceMealId: cookMealId,
          pantryMatchesCount: countPantryMatches(recipe, pantryIds),
        });
      }
    }
  }

  // Optional Phase 1b: Sunday Overnight Oats batch breakfast covering Mon & Tue Breakfast
  if (activeSlots.includes('breakfast')) {
    const overnight = allRecipes.find(
      (r) =>
        r.id === 'overnight-apple-oats' &&
        recipeFitsEquipment(r, config.availableEquipment),
    );
    if (overnight && rand() > 0.35) {
      const cookId = makeMealId(0, 'breakfast');
      const monId = makeMealId(1, 'breakfast');
      const totalServings = config.peopleCount * 2;
      mealsByKey.set(cookId, {
        id: cookId,
        dayIndex: 0,
        slot: 'breakfast',
        recipeId: overnight.id,
        eatServings: config.peopleCount,
        cookServings: totalServings,
        isBatchCook: true,
        isLeftover: false,
        pantryMatchesCount: countPantryMatches(overnight, pantryIds),
      });
      mealsByKey.set(monId, {
        id: monId,
        dayIndex: 1,
        slot: 'breakfast',
        recipeId: overnight.id,
        eatServings: config.peopleCount,
        cookServings: 0,
        isBatchCook: false,
        isLeftover: true,
        sourceMealId: cookId,
        pantryMatchesCount: countPantryMatches(overnight, pantryIds),
      });
      recordIngredientUsage(plannedIngredientUsage, overnight, totalServings);
      recipeUseCounts.set(
        overnight.id,
        (recipeUseCounts.get(overnight.id) ?? 0) + 1,
      );
    }
  }

  // Phase 2: Fill every remaining day & enabled slot with overlap-optimized recipes
  // Process dinners first (they anchor perishables), then lunches, breakfasts, snacks!
  const slotFillOrder: MealSlot[] = ['dinner', 'lunch', 'breakfast', 'snack'].filter(
    (s) => activeSlots.includes(s as MealSlot),
  ) as MealSlot[];

  for (const slot of slotFillOrder) {
    for (let d = 0 as DayIndex; d <= 6; d = (d + 1) as DayIndex) {
      const key = makeMealId(d, slot);
      if (mealsByKey.has(key)) continue;

      // For Fri dinner (d=5) on non-hosting weeks, also batch-cook Sat lunch if lunch enabled
      const recipe = pickBestRecipe(slot, d, slot === 'dinner' && d === 5, false);
      if (!recipe) continue;

      const shouldBatchSatLunch =
        slot === 'dinner' &&
        d === 5 &&
        recipe.batchFriendly &&
        activeSlots.includes('lunch') &&
        !mealsByKey.has(makeMealId(6, 'lunch'));

      const cookServings = shouldBatchSatLunch
        ? config.peopleCount * 2
        : config.peopleCount;

      mealsByKey.set(key, {
        id: key,
        dayIndex: d,
        slot,
        recipeId: recipe.id,
        eatServings: config.peopleCount,
        cookServings,
        isBatchCook: shouldBatchSatLunch,
        isLeftover: false,
        pantryMatchesCount: countPantryMatches(recipe, pantryIds),
      });

      recordIngredientUsage(plannedIngredientUsage, recipe, cookServings);
      recipeUseCounts.set(recipe.id, (recipeUseCounts.get(recipe.id) ?? 0) + 1);

      if (shouldBatchSatLunch) {
        const satLunchId = makeMealId(6, 'lunch');
        mealsByKey.set(satLunchId, {
          id: satLunchId,
          dayIndex: 6,
          slot: 'lunch',
          recipeId: recipe.id,
          eatServings: config.peopleCount,
          cookServings: 0,
          isBatchCook: false,
          isLeftover: true,
          sourceMealId: key,
          pantryMatchesCount: countPantryMatches(recipe, pantryIds),
        });
      }
    }
  }

  let meals = Array.from(mealsByKey.values());
  meals = updateBatchLineageLabels(meals);

  // Phase 3: Strict Weekly Budget Cap Optimizer (Whole-Pack Aware!)
  // Because supermarket items are purchased in whole packages, eliminating a single
  // occurrence of an expensive ingredient may not reduce total basket cost if another
  // meal still uses it. We combine:
  //   (a) Single-meal greedy swaps
  //   (b) Multi-meal expensive-pack eliminations (swap all meals using a pricey pack)
  //   (c) Slot consolidation (reuse the cheapest recipe already in that slot)
  let shopResult = buildShoppingList(
    meals,
    recipesById,
    config.selectedSupermarkets,
    pantryItems,
  );

  const MAX_OPTIMIZATION_PASSES = 40;
  for (
    let pass = 0;
    pass < MAX_OPTIMIZATION_PASSES &&
    shopResult.totalEstimatedCostEur > config.weeklyBudgetEur;
    pass += 1
  ) {
    const cookMeals = meals.filter((m) => !m.isLeftover);
    const bestBox: {
      value: { nextMeals: PlannedMeal[]; nextCost: number } | null;
    } = { value: null };

    const considerTrial = (trialMeals: PlannedMeal[]) => {
      const trialShop = buildShoppingList(
        trialMeals,
        recipesById,
        config.selectedSupermarkets,
        pantryItems,
      );
      if (
        trialShop.totalEstimatedCostEur < shopResult.totalEstimatedCostEur &&
        (!bestBox.value ||
          trialShop.totalEstimatedCostEur < bestBox.value.nextCost)
      ) {
        bestBox.value = {
          nextMeals: trialMeals,
          nextCost: trialShop.totalEstimatedCostEur,
        };
      }
    };

    // (a) Single-meal swaps
    for (const cookMeal of cookMeals) {
      const candidates = getEligibleRecipesForSlot(
        allRecipes,
        cookMeal.slot,
        config,
        true,
      ).filter((c) => c.id !== cookMeal.recipeId);

      for (const candidate of candidates) {
        if (cookMeal.isBatchCook && !candidate.batchFriendly) continue;

        const trialMeals = meals.map((m) => {
          if (m.id === cookMeal.id || m.sourceMealId === cookMeal.id) {
            return {
              ...m,
              recipeId: candidate.id,
              pantryMatchesCount: countPantryMatches(candidate, pantryIds),
            };
          }
          return m;
        });
        considerTrial(trialMeals);
      }
    }

    // (b) Multi-meal expensive-pack elimination (handles non-convex whole-pack costs!)
    const priceyItems = [...shopResult.shoppingItems]
      .sort((a, b) => b.estimatedCostEur - a.estimatedCostEur)
      .slice(0, 8);

    const activeIngSet = new Set(
      shopResult.shoppingItems.map((i) => i.ingredientId),
    );

    for (const pricey of priceyItems) {
      const affectedCookIds = new Set(
        cookMeals
          .filter((cm) =>
            recipesById[cm.recipeId]?.ingredients.some(
              (ing) => ing.ingredientId === pricey.ingredientId,
            ),
          )
          .map((cm) => cm.id),
      );
      if (affectedCookIds.size === 0) continue;

      const replacementByCookId = new Map<string, Recipe>();
      let allReplaced = true;

      for (const cookMeal of cookMeals) {
        if (!affectedCookIds.has(cookMeal.id)) continue;
        const alts = getEligibleRecipesForSlot(
          allRecipes,
          cookMeal.slot,
          config,
          true,
        ).filter((c) => {
          if (cookMeal.isBatchCook && !c.batchFriendly) return false;
          return !c.ingredients.some(
            (ing) => ing.ingredientId === pricey.ingredientId,
          );
        });
        if (alts.length === 0) {
          allReplaced = false;
          break;
        }
        // Pick the alternative that adds the fewest new supermarket packs
        alts.sort((a, b) => {
          const newCost = (r: Recipe) =>
            r.ingredients.reduce((acc, ing) => {
              if (pantryIds.has(ing.ingredientId) || activeIngSet.has(ing.ingredientId)) {
                return acc;
              }
              const db = INGREDIENT_MAP[ing.ingredientId];
              if (!db) return acc + 2;
              return (
                acc +
                getBestStoreOption(db, config.selectedSupermarkets, ing.amount)
                  .totalCostEur
              );
            }, 0);
          return newCost(a) - newCost(b);
        });
        replacementByCookId.set(cookMeal.id, alts[0]);
      }

      if (allReplaced && replacementByCookId.size > 0) {
        const trialMeals = meals.map((m) => {
          const targetId = m.isLeftover ? m.sourceMealId : m.id;
          const rep = targetId ? replacementByCookId.get(targetId) : undefined;
          if (!rep) return m;
          return {
            ...m,
            recipeId: rep.id,
            pantryMatchesCount: countPantryMatches(rep, pantryIds),
          };
        });
        considerTrial(trialMeals);
      }
    }

    // (c) Slot consolidation: test unifying all breakfasts/snacks/lunches to one low-cost staple
    for (const slot of ['snack', 'breakfast', 'lunch', 'dinner'] as MealSlot[]) {
      const slotCookMeals = cookMeals.filter((m) => m.slot === slot);
      if (slotCookMeals.length <= 1) continue;
      const eligible = getEligibleRecipesForSlot(allRecipes, slot, config, true);
      const hasBatchInSlot = slotCookMeals.some((m) => m.isBatchCook);
      for (const candidate of eligible) {
        if (hasBatchInSlot && !candidate.batchFriendly) continue;
        const trialMeals = meals.map((m) => {
          if (
            (m.slot === slot && !m.isLeftover) ||
            (m.isLeftover &&
              slotCookMeals.some((cm) => cm.id === m.sourceMealId))
          ) {
            return {
              ...m,
              recipeId: candidate.id,
              pantryMatchesCount: countPantryMatches(candidate, pantryIds),
            };
          }
          return m;
        });
        considerTrial(trialMeals);
      }
    }

    if (!bestBox.value) break;

    meals = updateBatchLineageLabels(bestBox.value.nextMeals);
    shopResult = buildShoppingList(
      meals,
      recipesById,
      config.selectedSupermarkets,
      pantryItems,
    );
  }

  // Sort meals chronologically by dayIndex, then slot order
  meals.sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return MEAL_SLOT_META[a.slot].order - MEAL_SLOT_META[b.slot].order;
  });

  const withinBudget =
    shopResult.totalEstimatedCostEur <= roundEur(config.weeklyBudgetEur);

  let budgetWarning: string | undefined;
  if (!withinBudget) {
    const diff = roundEur(
      shopResult.totalEstimatedCostEur - config.weeklyBudgetEur,
    );
    const hasBudgetStore =
      config.selectedSupermarkets.includes('lidl') ||
      config.selectedSupermarkets.includes('aldi');
    const tip = !hasBudgetStore
      ? 'Try adding Lidl or Aldi to lower pack prices, or log items you already own in Pantry.'
      : 'Try logging items you already have in Pantry, toggling off Snacks, or raising the cap slightly.';
    budgetWarning = `Minimum full-pack basket for ${config.peopleCount} ${
      config.peopleCount === 1 ? 'person' : 'people'
    } is €${shopResult.totalEstimatedCostEur.toFixed(
      2,
    )} (€${diff.toFixed(2)} over €${config.weeklyBudgetEur.toFixed(0)}). ${tip}`;
  }

  return {
    id: `plan-${seed}`,
    weekLabel: 'This Week',
    createdAt: new Date().toISOString(),
    configSnapshot: {
      ...config,
      selectedSupermarkets: [...config.selectedSupermarkets],
      availableEquipment: [...config.availableEquipment],
      enabledSlots: { ...config.enabledSlots },
    },
    meals,
    shoppingItems: shopResult.shoppingItems,
    pantryCoveredItems: shopResult.pantryCoveredItems,
    totalEstimatedCostEur: shopResult.totalEstimatedCostEur,
    totalPantrySavingsEur: shopResult.totalPantrySavingsEur,
    withinBudget,
    budgetWarning,
    sharedPerishableCount: shopResult.sharedPerishableCount,
    estimatedWasteReductionPct: shopResult.estimatedWasteReductionPct,
    seed,
  };
}

/**
 * Swaps a single meal (or batch-cook group) to another recipe and recalculates
 * the consolidated shopping list and budget status immediately.
 */
export function swapMealInPlan(
  plan: WeeklyPlan,
  mealId: string,
  newRecipeId: string,
  allRecipes: Recipe[],
  pantryItems: PantryItem[],
): WeeklyPlan {
  const recipesById: Record<string, Recipe> = Object.fromEntries(
    allRecipes.map((r) => [r.id, r]),
  );
  const newRecipe = recipesById[newRecipeId];
  if (!newRecipe) return plan;

  const pantryIds = new Set(
    pantryItems.filter((p) => p.quantity > 0).map((p) => p.ingredientId),
  );

  const target = plan.meals.find((m) => m.id === mealId);
  if (!target) return plan;

  // If swapping a leftover slot, decouple it into its own fresh single meal
  const updatedMeals = plan.meals.map((m) => {
    if (m.id === mealId) {
      return {
        ...m,
        recipeId: newRecipeId,
        isLeftover: false,
        sourceMealId: undefined,
        cookServings: m.eatServings,
        pantryMatchesCount: countPantryMatches(newRecipe, pantryIds),
      };
    }
    // If swapping a batch source, update linked leftovers if new recipe is batch-friendly, else decouple them
    if (m.sourceMealId === mealId) {
      if (newRecipe.batchFriendly) {
        return {
          ...m,
          recipeId: newRecipeId,
          pantryMatchesCount: countPantryMatches(newRecipe, pantryIds),
        };
      }
      return {
        ...m,
        isLeftover: false,
        sourceMealId: undefined,
        cookServings: m.eatServings,
      };
    }
    return m;
  });

  const relabeled = updateBatchLineageLabels(updatedMeals);
  const previousChecked: Record<string, boolean> = Object.fromEntries(
    plan.shoppingItems.map((i) => [i.ingredientId, i.checked]),
  );

  const shop = buildShoppingList(
    relabeled,
    recipesById,
    plan.configSnapshot.selectedSupermarkets,
    pantryItems,
    previousChecked,
  );

  const withinBudget =
    shop.totalEstimatedCostEur <= roundEur(plan.configSnapshot.weeklyBudgetEur);

  return {
    ...plan,
    meals: relabeled,
    shoppingItems: shop.shoppingItems,
    pantryCoveredItems: shop.pantryCoveredItems,
    totalEstimatedCostEur: shop.totalEstimatedCostEur,
    totalPantrySavingsEur: shop.totalPantrySavingsEur,
    withinBudget,
    budgetWarning: withinBudget
      ? undefined
      : `Swap pushed basket to €${shop.totalEstimatedCostEur.toFixed(
          2,
        )} (€${roundEur(
          shop.totalEstimatedCostEur - plan.configSnapshot.weeklyBudgetEur,
        ).toFixed(2)} over budget).`,
    sharedPerishableCount: shop.sharedPerishableCount,
    estimatedWasteReductionPct: shop.estimatedWasteReductionPct,
  };
}

/**
 * Rebuilds the shopping list for an existing plan when Pantry items or supermarkets change.
 */
export function recalculatePlanShoppingList(
  plan: WeeklyPlan,
  allRecipes: Recipe[],
  pantryItems: PantryItem[],
  selectedSupermarkets?: PlannerConfig['selectedSupermarkets'],
  weeklyBudgetEur?: number,
): WeeklyPlan {
  const recipesById: Record<string, Recipe> = Object.fromEntries(
    allRecipes.map((r) => [r.id, r]),
  );
  const stores = selectedSupermarkets ?? plan.configSnapshot.selectedSupermarkets;
  const budget = weeklyBudgetEur ?? plan.configSnapshot.weeklyBudgetEur;
  const previousChecked: Record<string, boolean> = Object.fromEntries(
    plan.shoppingItems.map((i) => [i.ingredientId, i.checked]),
  );

  const pantryIds = new Set(
    pantryItems.filter((p) => p.quantity > 0).map((p) => p.ingredientId),
  );
  const updatedMeals = plan.meals.map((m) => {
    const r = recipesById[m.recipeId];
    return r
      ? { ...m, pantryMatchesCount: countPantryMatches(r, pantryIds) }
      : m;
  });

  const shop = buildShoppingList(
    updatedMeals,
    recipesById,
    stores,
    pantryItems,
    previousChecked,
  );
  const withinBudget = shop.totalEstimatedCostEur <= roundEur(budget);

  return {
    ...plan,
    configSnapshot: {
      ...plan.configSnapshot,
      selectedSupermarkets: [...stores],
      weeklyBudgetEur: budget,
    },
    meals: updatedMeals,
    shoppingItems: shop.shoppingItems,
    pantryCoveredItems: shop.pantryCoveredItems,
    totalEstimatedCostEur: shop.totalEstimatedCostEur,
    totalPantrySavingsEur: shop.totalPantrySavingsEur,
    withinBudget,
    budgetWarning: withinBudget
      ? undefined
      : `Current basket €${shop.totalEstimatedCostEur.toFixed(
          2,
        )} exceeds €${budget.toFixed(0)} budget. Regenerate plan to auto-optimize.`,
    sharedPerishableCount: shop.sharedPerishableCount,
    estimatedWasteReductionPct: shop.estimatedWasteReductionPct,
  };
}
