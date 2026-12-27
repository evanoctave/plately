import { estimateToFood, componentScale, totalNutrition, AI_FOOD_CATEGORY } from '../estimate';
import { ZERO_NUTRITION } from '../../data/nutrients';
import { nutritionForGrams } from '../../utils/nutrition';
import type { AiComponent, AiEstimate } from '../types';

function makeEstimate(over: Partial<AiEstimate> = {}): AiEstimate {
  return {
    foodName: 'Grilled chicken salad',
    grams: 200,
    confidence: 0.8,
    provider: 'openai',
    model: 'gpt-4o-mini',
    nutrition: { ...ZERO_NUTRITION, calories: 400, protein: 30, sodium: 600 },
    components: [],
    ...over,
  };
}

describe('estimateToFood', () => {
  it('derives per-100g values from the estimated portion', () => {
    const food = estimateToFood(makeEstimate());
    expect(food.per100g.calories).toBe(200);
    expect(food.per100g.protein).toBe(15);
    expect(food.per100g.sodium).toBe(300);
  });

  it('round-trips back to the original portion nutrition', () => {
    const e = makeEstimate();
    const n = nutritionForGrams(estimateToFood(e), e.grams);
    expect(n.calories).toBeCloseTo(400, 1);
    expect(n.protein).toBeCloseTo(30, 1);
  });

  it('round-trips a portion that does not divide evenly', () => {
    const e = makeEstimate({ grams: 333 });
    const n = nutritionForGrams(estimateToFood(e), e.grams);
    expect(n.calories).toBeCloseTo(400, 1);
    expect(n.protein).toBeCloseTo(30, 1);
  });

  it('uses the estimated grams as the serving size', () => {
    const food = estimateToFood(makeEstimate({ grams: 340 }));
    expect(food.servingGrams).toBe(340);
    expect(food.servingLabel).toBe('AI estimate (340 g)');
  });

  it('carries the food name and marks the category', () => {
    const food = estimateToFood(makeEstimate());
    expect(food.name).toBe('Grilled chicken salad');
    expect(food.category).toBe(AI_FOOD_CATEGORY);
  });

  it('has an empty id so callers cannot mistake it for a catalog food', () => {
    expect(estimateToFood(makeEstimate()).id).toBe('');
  });

  it('falls back to 100 g rather than dividing by zero', () => {
    const food = estimateToFood(makeEstimate({ grams: 0 }));
    expect(food.servingGrams).toBe(100);
    expect(Number.isFinite(food.per100g.calories)).toBe(true);
    expect(food.per100g.calories).toBe(400);
  });
});

describe('componentScale', () => {
  it('derives grams per unit from the model\'s own amount/grams pairing', () => {
    const s = componentScale({
      name: 'Rice', grams: 150, unit: 'cup', amount: 1, nutrition: { ...ZERO_NUTRITION, calories: 200 },
    });
    expect(s.unit).toBe('cup');
    expect(s.gramsPerUnit).toBe(150);
  });

  it('falls back to grams when the model gave no usable amount', () => {
    const s = componentScale({
      name: 'Rice', grams: 150, unit: 'cup', amount: 0, nutrition: { ...ZERO_NUTRITION, calories: 200 },
    });
    expect(s.unit).toBe('g');
    expect(s.gramsPerUnit).toBe(1);
    expect(s.stepGrams).toBe(10);
  });

  it('steps in quarters of a small portion and whole units of a large one', () => {
    const cup = componentScale({
      name: 'Rice', grams: 150, unit: 'cup', amount: 1, nutrition: { ...ZERO_NUTRITION, calories: 200 },
    });
    expect(cup.stepGrams).toBeCloseTo(37.5);
    const oz = componentScale({
      name: 'Chicken', grams: 240, unit: 'oz', amount: 8, nutrition: { ...ZERO_NUTRITION, calories: 400 },
    });
    expect(oz.stepGrams).toBeCloseTo(30);
  });
});

describe('totalNutrition', () => {
  const rice: AiComponent = {
    name: 'Rice', grams: 150, unit: 'cup', amount: 1,
    nutrition: { ...ZERO_NUTRITION, calories: 200, protein: 4 },
  };
  const chicken: AiComponent = {
    name: 'Chicken', grams: 120, unit: 'oz', amount: 4,
    nutrition: { ...ZERO_NUTRITION, calories: 190, protein: 36 },
  };
  const components = [rice, chicken];

  it('sums the components at their estimated portions', () => {
    const n = totalNutrition(components, [150, 120]);
    expect(n.calories).toBeCloseTo(390);
    expect(n.protein).toBeCloseTo(40);
  });

  it('scales each component independently when a portion is edited', () => {
    const n = totalNutrition(components, [75, 240]);
    expect(n.calories).toBeCloseTo(100 + 380);
    expect(n.protein).toBeCloseTo(2 + 72);
  });

  it('contributes nothing for a component whose estimate had no weight', () => {
    const n = totalNutrition([{ ...rice, grams: 0 }], [100]);
    expect(n.calories).toBe(0);
  });
});
