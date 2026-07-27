import { ZERO_NUTRITION } from '../../data/nutrients';
import { parseEstimate, SYSTEM_PROMPT } from '../prompt';
import { AiError } from '../types';

const FULL = JSON.stringify({
  food_name: 'Grilled chicken salad',
  grams: 340,
  confidence: 0.82,
  nutrition: {
    calories: 450, protein: 35, carbs: 12, fat: 20, fiber: 4, sugar: 6,
    sodium: 780, potassium: 620, calcium: 90, iron: 2.1, magnesium: 55,
    vitaminA: 210, vitaminC: 18, vitaminD: 0.3, water: 210,
  },
});

describe('SYSTEM_PROMPT', () => {
  it('names every nutrient key the app stores', () => {
    for (const key of Object.keys(ZERO_NUTRITION)) {
      expect(SYSTEM_PROMPT).toContain(key);
    }
  });
});

describe('parseEstimate', () => {
  it('parses a well-formed response', () => {
    const e = parseEstimate(FULL);
    expect(e.foodName).toBe('Grilled chicken salad');
    expect(e.grams).toBe(340);
    expect(e.confidence).toBeCloseTo(0.82);
    expect(e.nutrition.calories).toBe(450);
    expect(e.nutrition.vitaminD).toBeCloseTo(0.3);
  });

  it('strips markdown fences', () => {
    expect(parseEstimate('```json\n' + FULL + '\n```').foodName).toBe('Grilled chicken salad');
  });

  it('ignores prose around the JSON object', () => {
    expect(parseEstimate(`Sure, here you go:\n${FULL}\nHope that helps!`).grams).toBe(340);
  });

  it('coerces numeric strings', () => {
    const raw = JSON.stringify({ food_name: 'Rice', grams: '150', nutrition: { calories: '200', protein: '4' } });
    const e = parseEstimate(raw);
    expect(e.grams).toBe(150);
    expect(e.nutrition.calories).toBe(200);
    expect(e.nutrition.protein).toBe(4);
  });

  it('fills missing nutrients with zero', () => {
    const e = parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 150, nutrition: { calories: 200 } }));
    expect(e.nutrition.magnesium).toBe(0);
    expect(e.nutrition.water).toBe(0);
  });

  it('clamps negative values to zero', () => {
    const e = parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 150, nutrition: { calories: 200, fat: -5 } }));
    expect(e.nutrition.fat).toBe(0);
  });

  it('defaults grams to 100 when missing or unusable', () => {
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', nutrition: { calories: 200 } })).grams).toBe(100);
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 0, nutrition: { calories: 200 } })).grams).toBe(100);
  });

  it('defaults and clamps confidence', () => {
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', nutrition: { calories: 200 } })).confidence).toBe(0.5);
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', confidence: 9, nutrition: { calories: 200 } })).confidence).toBe(1);
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', confidence: 0, nutrition: { calories: 200 } })).confidence).toBe(0);
  });

  it('accepts flat macro keys as an alias for nested nutrition', () => {
    const e = parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 150, calories: 200, protein_g: 4, carbs_g: 44, fat_g: 1 }));
    expect(e.nutrition.calories).toBe(200);
    expect(e.nutrition.protein).toBe(4);
    expect(e.nutrition.carbs).toBe(44);
    expect(e.nutrition.fat).toBe(1);
  });

  it('throws bad_response when there is no JSON at all', () => {
    expect(() => parseEstimate('I cannot help with that.')).toThrow(AiError);
    expect(() => parseEstimate('I cannot help with that.')).toThrow(
      expect.objectContaining({ code: 'bad_response' }),
    );
  });

  it('throws bad_response when food_name is missing', () => {
    expect(() => parseEstimate(JSON.stringify({ grams: 100, nutrition: { calories: 200 } }))).toThrow(AiError);
  });

  it('throws bad_response when calories is missing', () => {
    expect(() => parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 100, nutrition: {} }))).toThrow(AiError);
  });
});
