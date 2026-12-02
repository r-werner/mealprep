import supermarketsRaw from './supermarkets.json';
import ingredientsRaw from './ingredients.json';
import recipesRaw from './recipes.json';
import type {
  AisleId,
  AisleMeta,
  EquipmentId,
  Ingredient,
  IngredientDatabaseFile,
  MealSlot,
  OccasionType,
  Recipe,
  RecipeDatabaseFile,
  SupermarketId,
  SupermarketInfo,
} from '../types';

export const SUPERMARKETS: SupermarketInfo[] =
  supermarketsRaw.supermarkets as SupermarketInfo[];

export const AISLES: AisleMeta[] = (supermarketsRaw.aisles as AisleMeta[]).sort(
  (a, b) => a.order - b.order,
);

export const INGREDIENT_DB: IngredientDatabaseFile =
  ingredientsRaw as IngredientDatabaseFile;

export const SEED_RECIPE_DB: RecipeDatabaseFile =
  recipesRaw as RecipeDatabaseFile;

export const INGREDIENTS: Ingredient[] = INGREDIENT_DB.ingredients;
export const SEED_RECIPES: Recipe[] = SEED_RECIPE_DB.recipes;

export const INGREDIENT_MAP: Record<string, Ingredient> = Object.fromEntries(
  INGREDIENTS.map((item) => [item.id, item]),
);

export const SUPERMARKET_MAP: Record<SupermarketId, SupermarketInfo> =
  Object.fromEntries(
    SUPERMARKETS.map((store) => [store.id, store]),
  ) as Record<SupermarketId, SupermarketInfo>;

export const AISLE_MAP: Record<AisleId, AisleMeta> = Object.fromEntries(
  AISLES.map((aisle) => [aisle.id, aisle]),
) as Record<AisleId, AisleMeta>;

export interface EquipmentMeta {
  id: EquipmentId;
  label: string;
  shortLabel: string;
  icon: string;
}

export const EQUIPMENT_LIST: EquipmentMeta[] = [
  { id: 'stove', label: 'Stove / Hob', shortLabel: 'Stove', icon: 'flame-outline' },
  { id: 'oven', label: 'Oven', shortLabel: 'Oven', icon: 'grid-outline' },
  { id: 'air_fryer', label: 'Air Fryer', shortLabel: 'Air Fryer', icon: 'sunny-outline' },
  { id: 'microwave', label: 'Microwave', shortLabel: 'Microwave', icon: 'radio-outline' },
  { id: 'blender', label: 'Blender', shortLabel: 'Blender', icon: 'color-wand-outline' },
  { id: 'rice_cooker', label: 'Rice Cooker', shortLabel: 'Rice Cooker', icon: 'bowl-outline' },
  { id: 'freezer', label: 'Freezer Space', shortLabel: 'Freezer', icon: 'snow-outline' },
];

export const EQUIPMENT_MAP: Record<EquipmentId, EquipmentMeta> = Object.fromEntries(
  EQUIPMENT_LIST.map((e) => [e.id, e]),
) as Record<EquipmentId, EquipmentMeta>;

export interface OccasionMeta {
  id: OccasionType;
  label: string;
  subtitle: string;
  suggestedPeople: number;
  icon: string;
}

export const OCCASIONS: OccasionMeta[] = [
  {
    id: 'exam_week',
    label: 'Solo Exam Week Prep',
    subtitle: 'Low friction, batch-cooked lunches & brain fuel',
    suggestedPeople: 1,
    icon: 'book-outline',
  },
  {
    id: 'roommate_dinner',
    label: 'Casual Roommate Dinner',
    subtitle: 'Shared pots, split grocery cost & zero waste',
    suggestedPeople: 2,
    icon: 'people-outline',
  },
  {
    id: 'hosting_friends',
    label: 'Hosting Friends',
    subtitle: 'Crowd-pleasing dinners while keeping weekday meals frugal',
    suggestedPeople: 4,
    icon: 'wine-outline',
  },
];

export const MEAL_SLOT_META: Record<
  MealSlot,
  { id: MealSlot; label: string; shortLabel: string; order: number }
> = {
  breakfast: { id: 'breakfast', label: 'Breakfast', shortLabel: 'Breakfast', order: 1 },
  lunch: { id: 'lunch', label: 'Lunch', shortLabel: 'Lunch', order: 2 },
  dinner: { id: 'dinner', label: 'Dinner', shortLabel: 'Dinner', order: 3 },
  snack: { id: 'snack', label: 'Fast Snacks', shortLabel: 'Snack', order: 4 },
};

export const DAYS_OF_WEEK: Array<{ index: 0 | 1 | 2 | 3 | 4 | 5 | 6; short: string; full: string; tag?: string }> = [
  { index: 0, short: 'Sun', full: 'Sunday', tag: 'Prep' },
  { index: 1, short: 'Mon', full: 'Monday' },
  { index: 2, short: 'Tue', full: 'Tuesday' },
  { index: 3, short: 'Wed', full: 'Wednesday', tag: 'Mid-Prep' },
  { index: 4, short: 'Thu', full: 'Thursday' },
  { index: 5, short: 'Fri', full: 'Friday' },
  { index: 6, short: 'Sat', full: 'Saturday' },
];
