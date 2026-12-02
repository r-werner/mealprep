import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ManualShoppingExtra,
  PantryItem,
  PlannerConfig,
  Recipe,
  WeeklyNutritionRecord,
  WeeklyPlan,
} from '../types';

const KEYS = {
  CONFIG: '@maasprep/v1/config',
  PANTRY: '@maasprep/v1/pantry',
  CUSTOM_RECIPES: '@maasprep/v1/custom_recipes',
  ACTIVE_PLAN: '@maasprep/v1/active_plan',
  MANUAL_EXTRAS: '@maasprep/v1/manual_extras',
  NUTRITION_HISTORY: '@maasprep/v1/nutrition_history',
} as const;

export interface PersistedAppState {
  config?: PlannerConfig;
  pantry?: PantryItem[];
  customRecipes?: Recipe[];
  activePlan?: WeeklyPlan | null;
  manualExtras?: ManualShoppingExtra[];
  nutritionHistory?: WeeklyNutritionRecord[];
}

async function readJson<T>(key: string): Promise<T | undefined> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Offline storage errors shouldn't crash UI interactions
  }
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  const [
    config,
    pantry,
    customRecipes,
    activePlan,
    manualExtras,
    nutritionHistory,
  ] = await Promise.all([
    readJson<PlannerConfig>(KEYS.CONFIG),
    readJson<PantryItem[]>(KEYS.PANTRY),
    readJson<Recipe[]>(KEYS.CUSTOM_RECIPES),
    readJson<WeeklyPlan | null>(KEYS.ACTIVE_PLAN),
    readJson<ManualShoppingExtra[]>(KEYS.MANUAL_EXTRAS),
    readJson<WeeklyNutritionRecord[]>(KEYS.NUTRITION_HISTORY),
  ]);

  return {
    config,
    pantry,
    customRecipes,
    activePlan,
    manualExtras,
    nutritionHistory,
  };
}

export const storage = {
  saveConfig: (config: PlannerConfig) => writeJson(KEYS.CONFIG, config),
  savePantry: (pantry: PantryItem[]) => writeJson(KEYS.PANTRY, pantry),
  saveCustomRecipes: (recipes: Recipe[]) =>
    writeJson(KEYS.CUSTOM_RECIPES, recipes),
  saveActivePlan: (plan: WeeklyPlan | null) => writeJson(KEYS.ACTIVE_PLAN, plan),
  saveManualExtras: (extras: ManualShoppingExtra[]) =>
    writeJson(KEYS.MANUAL_EXTRAS, extras),
  saveNutritionHistory: (history: WeeklyNutritionRecord[]) =>
    writeJson(KEYS.NUTRITION_HISTORY, history),
};
