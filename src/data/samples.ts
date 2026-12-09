import type { Recipe } from '../lib/schema';

/** Three plain recipes so the app is not empty on first launch. Deletable like any other. */
export function sampleRecipes(now: number): Recipe[] {
  const base = { notes: [], isSample: true, createdAt: now, updatedAt: now };
  return [
    {
      ...base,
      id: 'sample-tomato-sauce',
      title: 'Plain tomato sauce',
      servings: 4,
      prepMin: 10,
      cookMin: 35,
      tags: ['sauce', 'vegetarian', 'freezes'],
      ingredients: [
        { id: 'oil', qty: 2, unit: 'tbsp', name: 'olive oil', scaling: 'linear' },
        { id: 'onion', qty: 1, name: 'onion', prep: 'finely chopped', scaling: 'linear' },
        {
          id: 'garlic',
          qty: 2,
          unit: 'clove',
          name: 'garlic',
          prep: 'thinly sliced',
          scaling: 'linear',
        },
        {
          id: 'tomatoes',
          qty: 800,
          unit: 'g',
          name: 'tinned chopped tomatoes',
          prep: 'two tins',
          scaling: 'linear',
        },
        { id: 'salt', qty: 1, unit: 'tsp', name: 'salt', scaling: 'sublinear' },
        { id: 'bay', qty: 1, name: 'bay leaf', scaling: 'fixed' },
        {
          id: 'sugar',
          qty: 0.5,
          unit: 'tsp',
          name: 'sugar',
          prep: 'only if needed',
          scaling: 'linear',
        },
        { id: 'pepper', name: 'black pepper', prep: 'to taste', scaling: 'linear' },
      ],
      steps: [
        {
          id: 's1',
          text: 'Warm the {ing:oil} in a wide pan over medium-low heat. Add the {ing:onion} and cook gently, stirring now and then, until soft and see-through but not brown.',
          timers: [{ label: 'Soften onion', seconds: 480 }],
        },
        {
          id: 's2',
          text: 'Add the {ing:garlic} and cook for a minute, until it smells sweet. Do not let it colour.',
          timers: [{ label: 'Garlic', seconds: 60 }],
        },
        {
          id: 's3',
          text: 'Tip in the {ing:tomatoes}, then add the {ing:salt} and the {ing:bay}. Bring to a bubble and turn the heat down low.',
          timers: [],
        },
        {
          id: 's4',
          text: 'Simmer uncovered, stirring every few minutes, until the sauce is thick enough that a spoon drawn across the pan leaves a clear trail.',
          timers: [{ label: 'Simmer', seconds: 1500 }],
        },
        {
          id: 's5',
          text: 'Take out the {ing:bay}. Taste. If the tomatoes are sharp, stir in the {ing:sugar}. Finish with {ing:pepper}.',
          timers: [],
        },
      ],
    },
    {
      ...base,
      id: 'sample-pancakes',
      title: 'Basic pancake batter',
      servings: 4,
      prepMin: 10,
      cookMin: 20,
      tags: ['breakfast', 'vegetarian'],
      ingredients: [
        { id: 'flour', qty: 125, unit: 'g', name: 'plain flour', scaling: 'linear' },
        { id: 'bp', qty: 1, unit: 'tsp', name: 'baking powder', scaling: 'sublinear' },
        { id: 'salt', qty: 1, unit: 'pinch', name: 'salt', scaling: 'fixed' },
        { id: 'sugar', qty: 1, unit: 'tbsp', name: 'caster sugar', scaling: 'linear' },
        { id: 'egg', qty: 1, name: 'egg', prep: 'large', scaling: 'linear' },
        { id: 'milk', qty: 225, unit: 'ml', name: 'milk', scaling: 'linear' },
        {
          id: 'butter',
          qty: 25,
          unit: 'g',
          name: 'butter',
          prep: 'melted, plus a little for the pan',
          scaling: 'linear',
        },
      ],
      steps: [
        {
          id: 's1',
          text: 'Whisk the {ing:flour}, {ing:bp}, {ing:salt} and {ing:sugar} together in a bowl.',
          timers: [],
        },
        {
          id: 's2',
          text: 'In a jug, beat the {ing:egg} with the {ing:milk} and the melted {ing:butter}.',
          timers: [],
        },
        {
          id: 's3',
          text: 'Pour the wet mixture into the dry and whisk only until there are no dry patches. A few small lumps are fine. Leave the batter to rest.',
          timers: [{ label: 'Rest batter', seconds: 600 }],
        },
        {
          id: 's4',
          text: 'Heat a non-stick pan over medium heat and brush it with a little butter. Pour in about 3 tablespoons of batter for each pancake.',
          timers: [],
        },
        {
          id: 's5',
          text: 'Cook until bubbles burst on the surface and the edges look dry, then flip and cook the second side until golden. Keep finished pancakes warm under a clean tea towel.',
          timers: [
            { label: 'First side', seconds: 120 },
            { label: 'Second side', seconds: 60 },
          ],
        },
      ],
    },
    {
      ...base,
      id: 'sample-steamed-rice',
      title: 'Steamed rice',
      servings: 3,
      prepMin: 5,
      cookMin: 25,
      tags: ['side', 'gluten-free'],
      ingredients: [
        {
          id: 'rice',
          qty: 300,
          unit: 'g',
          name: 'long-grain rice',
          prep: 'such as jasmine',
          scaling: 'linear',
        },
        { id: 'water', qty: 450, unit: 'ml', name: 'cold water', scaling: 'linear' },
        { id: 'salt', qty: 0.5, unit: 'tsp', name: 'salt', scaling: 'sublinear' },
      ],
      steps: [
        {
          id: 's1',
          text: 'Rinse the {ing:rice} in a sieve under cold running water, moving it with your fingers, until the water runs mostly clear. Drain well.',
          timers: [],
        },
        {
          id: 's2',
          text: 'Put the rice in a pan with a tight-fitting lid. Add the {ing:water} and {ing:salt} and bring to the boil.',
          timers: [],
        },
        {
          id: 's3',
          text: 'Cover, turn the heat to its lowest setting and cook without lifting the lid.',
          timers: [{ label: 'Rice', seconds: 720 }],
        },
        {
          id: 's4',
          text: 'Take the pan off the heat and leave it covered to steam. Fluff the rice with a fork before serving.',
          timers: [{ label: 'Rest rice', seconds: 600 }],
        },
      ],
    },
  ];
}
