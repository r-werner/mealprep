export type SupermarketId = 'ah' | 'lidl' | 'jumbo' | 'aldi';

export type AisleId =
  | 'produce'
  | 'bakery'
  | 'dairy_eggs'
  | 'protein'
  | 'frozen'
  | 'canned_jars'
  | 'grains_pantry'
  | 'spices_oils';

export type EquipmentId =
  | 'stove'
  | 'oven'
  | 'air_fryer'
  | 'microwave'
  | 'blender'
  | 'rice_cooker'
  | 'freezer';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type EffortLevel = 'low' | 'high';
export type EffortPreference = 'low' | 'mixed' | 'high';
export type OccasionType = 'exam_week' | 'roommate_dinner' | 'hosting_friends';
export type MetricUnit = 'g' | 'ml' | 'pcs';

/** 0 = Sun (Prep), 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface SupermarketInfo {
  id: SupermarketId;
  name: string;
  shortName: string;
  color: string;
  accentBg: string;
  priceTier: 'budget' | 'mid' | 'standard';
  maastrichtLocations: string[];
  notes: string;
}

export interface AisleMeta {
  id: AisleId;
  label: string;
  dutchLabel: string;
  order: number;
  icon: string;
}

export interface StorePackPricing {
  packSize: number;
  packLabel: string;
  priceEur: number;
  productNameNl: string;
}

export interface NutritionPer100g {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  ironMg: number;
}

export interface Ingredient {
  id: string;
  name: string;
  dutchName: string;
  aliases: string[];
  unit: MetricUnit;
  gramsPerPiece?: number;
  aisle: AisleId;
  storage: 'fridge' | 'freezer' | 'pantry';
  isPerishable: boolean;
  shelfLifeDays: number;
  pantryStaple: boolean;
  nutritionPer100g: NutritionPer100g;
  isVegetable?: boolean;
  isHealthyFat?: boolean;
  stores: Record<SupermarketId, StorePackPricing>;
}

export interface IngredientDatabaseFile {
  schemaVersion: string;
  region: string;
  currency: 'EUR';
  lastUpdated: string;
  notes: string;
  ingredients: Ingredient[];
}

export interface RecipeIngredient {
  ingredientId: string;
  customName?: string;
  amount: number;
  unit: MetricUnit;
  prepNote?: string;
  optional?: boolean;
}

export interface RecipeStep {
  order: number;
  instruction: string;
  timerSeconds?: number;
  timerLabel?: string;
  tempC?: number;
}

export interface Recipe {
  id: string;
  title: string;
  dutchSubtitle: string;
  description: string;
  slots: MealSlot[];
  effort: EffortLevel;
  activePrepMinutes: number;
  totalMinutes: number;
  baseServings: number;
  batchFriendly: boolean;
  leftoverDays: number;
  equipment: EquipmentId[];
  /** If non-empty, user must have AT LEAST ONE of these tools (e.g. stove OR microwave). */
  equipmentAnyOf?: EquipmentId[];
  tags: string[];
  occasions?: OccasionType[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  isCustom?: boolean;
  sourceUrl?: string;
  sourceImageUri?: string;
  createdAt?: string;
}

export interface RecipeDatabaseFile {
  schemaVersion: string;
  region: string;
  lastUpdated: string;
  recipes: Recipe[];
}

export interface PantryItem {
  id: string;
  ingredientId: string;
  quantity: number;
  unit: MetricUnit;
  updatedAt: string;
  note?: string;
}

export interface PlannerConfig {
  weeklyBudgetEur: number;
  selectedSupermarkets: SupermarketId[];
  peopleCount: number;
  occasion: OccasionType;
  enabledSlots: Record<MealSlot, boolean>;
  availableEquipment: EquipmentId[];
  effortPreference: EffortPreference;
}

export interface PlannedMeal {
  id: string;
  dayIndex: DayIndex;
  slot: MealSlot;
  recipeId: string;
  /** Number of servings eaten at this specific meal slot (usually = peopleCount) */
  eatServings: number;
  /** Total servings cooked when isLeftover is false (may cover this slot + future leftovers) */
  cookServings: number;
  isBatchCook: boolean;
  isLeftover: boolean;
  /** References the cook meal id when isLeftover === true */
  sourceMealId?: string;
  /** Human-readable batch badge e.g. "Cook Sun → Eat Mon & Tue Lunch" */
  batchLabel?: string;
  /** Short lineage badge for leftovers e.g. "Leftover from Sun Dinner" */
  leftoverLabel?: string;
  completed?: boolean;
  pantryMatchesCount: number;
}

export interface ShoppingListItem {
  ingredientId: string;
  ingredientName: string;
  dutchName: string;
  aisle: AisleId;
  unit: MetricUnit;
  totalNeeded: number;
  coveredByPantry: number;
  netToBuy: number;
  storeId: SupermarketId;
  storeProductName: string;
  packSize: number;
  packLabel: string;
  packsToBuy: number;
  totalBoughtQty: number;
  leftoverQtyAfterWeek: number;
  unitPackPriceEur: number;
  estimatedCostEur: number;
  pantrySavedEur: number;
  usedInRecipes: string[];
  isPerishable: boolean;
  utilizationRatio: number; // 0..1
  checked: boolean;
  manualExtra?: boolean;
}

export interface ManualShoppingExtra {
  id: string;
  name: string;
  aisle: AisleId;
  quantityLabel: string;
  estimatedCostEur: number;
  storeId: SupermarketId;
  checked: boolean;
}

export interface WeeklyPlan {
  id: string;
  weekLabel: string;
  createdAt: string;
  configSnapshot: PlannerConfig;
  meals: PlannedMeal[];
  shoppingItems: ShoppingListItem[];
  pantryCoveredItems: ShoppingListItem[];
  totalEstimatedCostEur: number;
  totalPantrySavingsEur: number;
  withinBudget: boolean;
  budgetWarning?: string;
  sharedPerishableCount: number;
  estimatedWasteReductionPct: number;
  seed: number;
}

export interface NutritionTotals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  ironMg: number;
  vegServings: number;
  healthyFatServings: number;
  uniqueWholeFoods: number;
}

export interface WeeklyNutritionRecord {
  id: string;
  weekLabel: string;
  recordedAt: string;
  dailyAverage: NutritionTotals;
  daysCovered: number;
  estimatedSpendEur: number;
  isCurrent?: boolean;
}

export interface NutritionRecommendation {
  id: string;
  severity: 'info' | 'warning';
  metric: 'protein' | 'vegetables' | 'fiber' | 'iron' | 'healthy_fats';
  title: string;
  detail: string;
  suggestedIngredientId: string;
  storeId: SupermarketId;
  packLabel: string;
  priceEur: number;
  productNameNl: string;
  fitsRemainingBudget: boolean;
}

export interface ImportedRecipeDraft {
  title: string;
  dutchSubtitle: string;
  description: string;
  slots: MealSlot[];
  effort: EffortLevel;
  activePrepMinutes: number;
  totalMinutes: number;
  baseServings: number;
  batchFriendly: boolean;
  leftoverDays: number;
  equipment: EquipmentId[];
  equipmentAnyOf?: EquipmentId[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  sourceUrl?: string;
  sourceImageUri?: string;
  rawInput?: string;
  unmatchedLines: string[];
}
