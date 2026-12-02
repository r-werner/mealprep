import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { INGREDIENT_MAP, SEED_RECIPES } from '../data/database';
import {
  computeMultiWeekSummary,
  computeWeeklyNutrition,
  createSeedNutritionHistory,
  generateNutritionRecommendations,
  type MultiWeekNutritionSummary,
} from '../engine/nutrition';
import {
  generateWeeklyPlan,
  recalculatePlanShoppingList,
  swapMealInPlan,
} from '../engine/planner';
import { getBestStoreOption, roundEur } from '../engine/pricing';
import { loadPersistedState, storage } from './storage';
import type {
  AisleId,
  ManualShoppingExtra,
  NutritionRecommendation,
  PantryItem,
  PlannerConfig,
  Recipe,
  SupermarketId,
  WeeklyNutritionRecord,
  WeeklyPlan,
} from '../types';

export const DEFAULT_CONFIG: PlannerConfig = {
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

export const DEFAULT_PANTRY: PantryItem[] = [
  {
    id: 'pantry-seed-oil',
    ingredientId: 'olive_oil',
    quantity: 350,
    unit: 'ml',
    updatedAt: new Date().toISOString(),
    note: 'Half bottle on shelf',
  },
  {
    id: 'pantry-seed-rice',
    ingredientId: 'basmati_rice',
    quantity: 300,
    unit: 'g',
    updatedAt: new Date().toISOString(),
    note: 'Left from last week',
  },
  {
    id: 'pantry-seed-eggs',
    ingredientId: 'eggs',
    quantity: 4,
    unit: 'pcs',
    updatedAt: new Date().toISOString(),
    note: 'In fridge door',
  },
  {
    id: 'pantry-seed-soy',
    ingredientId: 'soy_sauce',
    quantity: 150,
    unit: 'ml',
    updatedAt: new Date().toISOString(),
  },
];

interface AppContextValue {
  hydrated: boolean;
  config: PlannerConfig;
  updateConfig: (patch: Partial<PlannerConfig>) => void;
  pantry: PantryItem[];
  upsertPantryItem: (
    ingredientId: string,
    quantity: number,
    mode?: 'add' | 'set',
    note?: string,
  ) => void;
  removePantryItem: (id: string) => void;
  clearPantry: () => void;
  allRecipes: Recipe[];
  customRecipes: Recipe[];
  recipesById: Record<string, Recipe>;
  addCustomRecipe: (recipe: Recipe) => void;
  deleteCustomRecipe: (recipeId: string) => void;
  activePlan: WeeklyPlan;
  regeneratePlan: (overrideConfig?: PlannerConfig) => WeeklyPlan;
  swapMeal: (mealId: string, newRecipeId: string) => void;
  toggleMealCompleted: (mealId: string) => void;
  toggleShoppingItem: (ingredientId: string) => void;
  markItemAlreadyInPantry: (ingredientId: string) => void;
  restockLeftoversToPantry: () => number;
  manualExtras: ManualShoppingExtra[];
  addManualExtra: (item: {
    name: string;
    aisle?: AisleId;
    quantityLabel: string;
    estimatedCostEur: number;
    storeId?: SupermarketId;
  }) => void;
  addSuggestedIngredientToShop: (ingredientId: string) => void;
  toggleManualExtra: (id: string) => void;
  removeManualExtra: (id: string) => void;
  clearCheckedShopItems: () => void;
  totalBasketCostEur: number;
  checkedBasketCostEur: number;
  currentWeekNutrition: WeeklyNutritionRecord;
  nutritionHistory: WeeklyNutritionRecord[];
  multiWeekSummary: MultiWeekNutritionSummary;
  nutritionRecommendations: NutritionRecommendation[];
  archiveCurrentWeekNutrition: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [config, setConfig] = useState<PlannerConfig>(DEFAULT_CONFIG);
  const [pantry, setPantry] = useState<PantryItem[]>(DEFAULT_PANTRY);
  const [customRecipes, setCustomRecipes] = useState<Recipe[]>([]);
  const [manualExtras, setManualExtras] = useState<ManualShoppingExtra[]>([]);
  const [nutritionHistory, setNutritionHistory] = useState<
    WeeklyNutritionRecord[]
  >(() => createSeedNutritionHistory());

  const [activePlan, setActivePlan] = useState<WeeklyPlan>(() =>
    generateWeeklyPlan(DEFAULT_CONFIG, SEED_RECIPES, DEFAULT_PANTRY, 20261202),
  );

  const allRecipes = useMemo(
    () => [...customRecipes, ...SEED_RECIPES],
    [customRecipes],
  );

  const recipesById = useMemo(
    () => Object.fromEntries(allRecipes.map((r) => [r.id, r])),
    [allRecipes],
  );

  // Hydrate offline persisted state from AsyncStorage on mount
  useEffect(() => {
    let alive = true;
    loadPersistedState().then((saved) => {
      if (!alive) return;
      const loadedConfig = saved.config ?? DEFAULT_CONFIG;
      const loadedPantry = saved.pantry ?? DEFAULT_PANTRY;
      const loadedCustom = saved.customRecipes ?? [];
      const combinedRecipes = [...loadedCustom, ...SEED_RECIPES];

      if (saved.config) setConfig(loadedConfig);
      if (saved.pantry) setPantry(loadedPantry);
      if (saved.customRecipes) setCustomRecipes(loadedCustom);
      if (saved.manualExtras) setManualExtras(saved.manualExtras);
      if (saved.nutritionHistory && saved.nutritionHistory.length > 0) {
        setNutritionHistory(saved.nutritionHistory);
      }
      if (saved.activePlan) {
        setActivePlan(saved.activePlan);
      } else {
        setActivePlan(
          generateWeeklyPlan(
            loadedConfig,
            combinedRecipes,
            loadedPantry,
            20261202,
          ),
        );
      }
      setHydrated(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const updateConfig = useCallback(
    (patch: Partial<PlannerConfig>) => {
      setConfig((prev) => {
        const next: PlannerConfig = {
          ...prev,
          ...patch,
          enabledSlots: patch.enabledSlots
            ? { ...prev.enabledSlots, ...patch.enabledSlots }
            : prev.enabledSlots,
        };
        void storage.saveConfig(next);

        // Live-update store pricing / budget bar on existing plan when supermarkets or budget change
        if (patch.selectedSupermarkets || patch.weeklyBudgetEur !== undefined) {
          setActivePlan((prevPlan) => {
            const updated = recalculatePlanShoppingList(
              prevPlan,
              allRecipes,
              pantry,
              next.selectedSupermarkets,
              next.weeklyBudgetEur,
            );
            void storage.saveActivePlan(updated);
            return updated;
          });
        }
        return next;
      });
    },
    [allRecipes, pantry],
  );

  const syncPlanWithPantry = useCallback(
    (nextPantry: PantryItem[]) => {
      setActivePlan((prevPlan) => {
        const updated = recalculatePlanShoppingList(
          prevPlan,
          allRecipes,
          nextPantry,
          config.selectedSupermarkets,
          config.weeklyBudgetEur,
        );
        void storage.saveActivePlan(updated);
        return updated;
      });
    },
    [allRecipes, config.selectedSupermarkets, config.weeklyBudgetEur],
  );

  const upsertPantryItem = useCallback(
    (
      ingredientId: string,
      quantity: number,
      mode: 'add' | 'set' = 'add',
      note?: string,
    ) => {
      const db = INGREDIENT_MAP[ingredientId];
      if (!db) return;
      const cleanQty = Math.max(0, Math.round(quantity * 10) / 10);

      setPantry((prev) => {
        const idx = prev.findIndex((p) => p.ingredientId === ingredientId);
        let next: PantryItem[];
        if (cleanQty <= 0) {
          next = prev.filter((p) => p.ingredientId !== ingredientId);
        } else if (idx >= 0) {
          next = prev.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  quantity:
                    mode === 'add'
                      ? Math.round((item.quantity + cleanQty) * 10) / 10
                      : cleanQty,
                  updatedAt: new Date().toISOString(),
                  note: note ?? item.note,
                }
              : item,
          );
        } else {
          next = [
            {
              id: `pantry-${ingredientId}-${Date.now()}`,
              ingredientId,
              quantity: cleanQty,
              unit: db.unit,
              updatedAt: new Date().toISOString(),
              note,
            },
            ...prev,
          ];
        }
        void storage.savePantry(next);
        syncPlanWithPantry(next);
        return next;
      });
    },
    [syncPlanWithPantry],
  );

  const removePantryItem = useCallback(
    (id: string) => {
      setPantry((prev) => {
        const next = prev.filter((item) => item.id !== id);
        void storage.savePantry(next);
        syncPlanWithPantry(next);
        return next;
      });
    },
    [syncPlanWithPantry],
  );

  const clearPantry = useCallback(() => {
    setPantry([]);
    void storage.savePantry([]);
    syncPlanWithPantry([]);
  }, [syncPlanWithPantry]);

  const addCustomRecipe = useCallback((recipe: Recipe) => {
    setCustomRecipes((prev) => {
      const next = [recipe, ...prev];
      void storage.saveCustomRecipes(next);
      return next;
    });
  }, []);

  const deleteCustomRecipe = useCallback((recipeId: string) => {
    setCustomRecipes((prev) => {
      const next = prev.filter((r) => r.id !== recipeId);
      void storage.saveCustomRecipes(next);
      return next;
    });
  }, []);

  const regeneratePlan = useCallback(
    (overrideConfig?: PlannerConfig): WeeklyPlan => {
      const cfg = overrideConfig ?? config;
      const seed = Math.floor(Date.now() % 2147483647);
      const nextPlan = generateWeeklyPlan(cfg, allRecipes, pantry, seed);
      setActivePlan(nextPlan);
      void storage.saveActivePlan(nextPlan);
      return nextPlan;
    },
    [config, allRecipes, pantry],
  );

  const swapMeal = useCallback(
    (mealId: string, newRecipeId: string) => {
      setActivePlan((prev) => {
        const next = swapMealInPlan(prev, mealId, newRecipeId, allRecipes, pantry);
        void storage.saveActivePlan(next);
        return next;
      });
    },
    [allRecipes, pantry],
  );

  const toggleMealCompleted = useCallback((mealId: string) => {
    setActivePlan((prev) => {
      const next: WeeklyPlan = {
        ...prev,
        meals: prev.meals.map((m) =>
          m.id === mealId ? { ...m, completed: !m.completed } : m,
        ),
      };
      void storage.saveActivePlan(next);
      return next;
    });
  }, []);

  const toggleShoppingItem = useCallback((ingredientId: string) => {
    setActivePlan((prev) => {
      const next: WeeklyPlan = {
        ...prev,
        shoppingItems: prev.shoppingItems.map((item) =>
          item.ingredientId === ingredientId
            ? { ...item, checked: !item.checked }
            : item,
        ),
      };
      void storage.saveActivePlan(next);
      return next;
    });
  }, []);

  const markItemAlreadyInPantry = useCallback(
    (ingredientId: string) => {
      const shopItem = activePlan.shoppingItems.find(
        (i) => i.ingredientId === ingredientId,
      );
      if (!shopItem) return;
      upsertPantryItem(ingredientId, shopItem.netToBuy, 'add', 'Marked owned while shopping');
    },
    [activePlan.shoppingItems, upsertPantryItem],
  );

  const restockLeftoversToPantry = useCallback((): number => {
    const itemsWithLeftovers = activePlan.shoppingItems.filter(
      (i) => i.checked && i.leftoverQtyAfterWeek > 0 && INGREDIENT_MAP[i.ingredientId],
    );
    if (itemsWithLeftovers.length === 0) return 0;

    setPantry((prev) => {
      const byIng = new Map(prev.map((p) => [p.ingredientId, { ...p }]));
      for (const item of itemsWithLeftovers) {
        const db = INGREDIENT_MAP[item.ingredientId];
        if (!db) continue;
        const existing = byIng.get(item.ingredientId);
        if (existing) {
          existing.quantity =
            Math.round((existing.quantity + item.leftoverQtyAfterWeek) * 10) / 10;
          existing.updatedAt = new Date().toISOString();
          existing.note = 'Pack leftover from shop';
        } else {
          byIng.set(item.ingredientId, {
            id: `pantry-leftover-${item.ingredientId}-${Date.now()}`,
            ingredientId: item.ingredientId,
            quantity: item.leftoverQtyAfterWeek,
            unit: db.unit,
            updatedAt: new Date().toISOString(),
            note: 'Pack leftover from shop',
          });
        }
      }
      const next = Array.from(byIng.values());
      void storage.savePantry(next);
      return next;
    });
    return itemsWithLeftovers.length;
  }, [activePlan.shoppingItems]);

  const addManualExtra = useCallback(
    (item: {
      name: string;
      aisle?: AisleId;
      quantityLabel: string;
      estimatedCostEur: number;
      storeId?: SupermarketId;
    }) => {
      const extra: ManualShoppingExtra = {
        id: `extra-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: item.name.trim(),
        aisle: item.aisle ?? 'grains_pantry',
        quantityLabel: item.quantityLabel.trim() || '1 pack',
        estimatedCostEur: Math.max(0, roundEur(item.estimatedCostEur)),
        storeId: item.storeId ?? config.selectedSupermarkets[0] ?? 'lidl',
        checked: false,
      };
      setManualExtras((prev) => {
        const next = [extra, ...prev];
        void storage.saveManualExtras(next);
        return next;
      });
    },
    [config.selectedSupermarkets],
  );

  const addSuggestedIngredientToShop = useCallback(
    (ingredientId: string) => {
      const ing = INGREDIENT_MAP[ingredientId];
      if (!ing) return;
      const best = getBestStoreOption(
        ing,
        config.selectedSupermarkets,
        ing.stores.lidl.packSize,
      );
      addManualExtra({
        name: `${ing.name} (${ing.dutchName})`,
        aisle: ing.aisle,
        quantityLabel: best.pricing.packLabel,
        estimatedCostEur: best.pricing.priceEur,
        storeId: best.storeId,
      });
    },
    [addManualExtra, config.selectedSupermarkets],
  );

  const toggleManualExtra = useCallback((id: string) => {
    setManualExtras((prev) => {
      const next = prev.map((e) =>
        e.id === id ? { ...e, checked: !e.checked } : e,
      );
      void storage.saveManualExtras(next);
      return next;
    });
  }, []);

  const removeManualExtra = useCallback((id: string) => {
    setManualExtras((prev) => {
      const next = prev.filter((e) => e.id !== id);
      void storage.saveManualExtras(next);
      return next;
    });
  }, []);

  const clearCheckedShopItems = useCallback(() => {
    setActivePlan((prev) => {
      const next: WeeklyPlan = {
        ...prev,
        shoppingItems: prev.shoppingItems.map((i) => ({ ...i, checked: false })),
      };
      void storage.saveActivePlan(next);
      return next;
    });
    setManualExtras((prev) => {
      const next = prev.filter((e) => !e.checked);
      void storage.saveManualExtras(next);
      return next;
    });
  }, []);

  const extrasTotalEur = useMemo(
    () =>
      roundEur(manualExtras.reduce((sum, item) => sum + item.estimatedCostEur, 0)),
    [manualExtras],
  );

  const totalBasketCostEur = useMemo(
    () => roundEur(activePlan.totalEstimatedCostEur + extrasTotalEur),
    [activePlan.totalEstimatedCostEur, extrasTotalEur],
  );

  const checkedBasketCostEur = useMemo(() => {
    const planChecked = activePlan.shoppingItems
      .filter((i) => i.checked)
      .reduce((sum, i) => sum + i.estimatedCostEur, 0);
    const extrasChecked = manualExtras
      .filter((e) => e.checked)
      .reduce((sum, e) => sum + e.estimatedCostEur, 0);
    return roundEur(planChecked + extrasChecked);
  }, [activePlan.shoppingItems, manualExtras]);

  const currentWeekNutrition = useMemo(
    () => computeWeeklyNutrition(activePlan, recipesById),
    [activePlan, recipesById],
  );

  const allNutritionRecords = useMemo(
    () => [currentWeekNutrition, ...nutritionHistory],
    [currentWeekNutrition, nutritionHistory],
  );

  const multiWeekSummary = useMemo(
    () => computeMultiWeekSummary(allNutritionRecords),
    [allNutritionRecords],
  );

  const remainingBudgetEur = roundEur(
    config.weeklyBudgetEur - totalBasketCostEur,
  );

  const nutritionRecommendations = useMemo(
    () =>
      generateNutritionRecommendations(
        currentWeekNutrition,
        multiWeekSummary.rollingAverage,
        config.selectedSupermarkets,
        remainingBudgetEur,
      ),
    [
      currentWeekNutrition,
      multiWeekSummary.rollingAverage,
      config.selectedSupermarkets,
      remainingBudgetEur,
    ],
  );

  const archiveCurrentWeekNutrition = useCallback(() => {
    const archived: WeeklyNutritionRecord = {
      ...currentWeekNutrition,
      id: `archived-${Date.now()}`,
      weekLabel: `Week of ${new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      })}`,
      recordedAt: new Date().toISOString(),
      isCurrent: false,
    };
    setNutritionHistory((prev) => {
      const next = [archived, ...prev].slice(0, 8);
      void storage.saveNutritionHistory(next);
      return next;
    });
  }, [currentWeekNutrition]);

  const value: AppContextValue = {
    hydrated,
    config,
    updateConfig,
    pantry,
    upsertPantryItem,
    removePantryItem,
    clearPantry,
    allRecipes,
    customRecipes,
    recipesById,
    addCustomRecipe,
    deleteCustomRecipe,
    activePlan,
    regeneratePlan,
    swapMeal,
    toggleMealCompleted,
    toggleShoppingItem,
    markItemAlreadyInPantry,
    restockLeftoversToPantry,
    manualExtras,
    addManualExtra,
    addSuggestedIngredientToShop,
    toggleManualExtra,
    removeManualExtra,
    clearCheckedShopItems,
    totalBasketCostEur,
    checkedBasketCostEur,
    currentWeekNutrition,
    nutritionHistory,
    multiWeekSummary,
    nutritionRecommendations,
    archiveCurrentWeekNutrition,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
