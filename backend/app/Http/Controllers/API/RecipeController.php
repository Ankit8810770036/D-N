<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;

use App\Models\Recipe;
use App\Models\RecipeIngredient;
use App\Models\Food;
use Illuminate\Support\Facades\DB;

class RecipeController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        $hasFilters = $request->filled('category') || $request->filled('search');
        $userId = $request->user()->id;

        $query = Recipe::query()->with('ingredients.food');

        // Global recipes + user's own recipes
        $query->where(function ($q) use ($userId) {
            $q->whereNull('user_id')
              ->orWhere('user_id', $userId);
        });

        // Filter by exact category column
        if ($request->filled('category')) {
            $query->where('category', $request->category);
        }

        // Optional name search
        if ($request->filled('search')) {
            $query->where('name', 'like', '%' . $request->search . '%');
        }

        return response()->json($query->latest()->limit(100)->get());
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name'         => 'required|string|max:255',
            'description'  => 'nullable|string',
            'category'     => 'nullable|string|in:breakfast,lunch,dinner,snack,dessert,drink,general',
            'instructions' => 'nullable|string',
            'image_url'    => 'nullable|url',
            'ingredients'  => 'required|array|min:1',
            'ingredients.*.food_id'  => 'required|exists:foods,id',
            'ingredients.*.quantity' => 'required|numeric|min:0.1',
            'ingredients.*.unit'     => 'required|string',
            'is_premium'   => 'boolean'
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $recipe = Recipe::create([
                'user_id'      => $request->user()->id,
                'name'         => $validated['name'],
                'description'  => $validated['description'] ?? null,
                'category'     => $validated['category'] ?? 'general',
                'instructions' => $validated['instructions'] ?? null,
                'image_url'    => $validated['image_url'] ?? null,
                'is_premium'   => $validated['is_premium'] ?? false,
            ]);

            foreach ($validated['ingredients'] as $ing) {
                $recipe->ingredients()->create($ing);
            }

            $this->recalculateNutrition($recipe);
            \Illuminate\Support\Facades\Cache::flush();

            return response()->json($recipe->load('ingredients.food'), 201);
        });
    }

    /**
     * Display the specified resource.
     * Premium recipes are restricted to premium users and admins only.
     */
    public function show(Recipe $recipe, Request $request)
    {
        $user = $request->user();

        // Multi-tenant isolation: prevent viewing other users' custom recipes
        if ($recipe->user_id !== null && (!$user || ($user->id !== $recipe->user_id && !$user->isAdmin()))) {
            return response()->json(['message' => 'Recipe not found or access denied.'], 404);
        }

        if ($recipe->is_premium && (!$user || !$user->isPremium())) {
            return response()->json([
                'message'          => 'This is a Premium recipe. Upgrade to Premium to unlock it.',
                'premium_required' => true,
            ], 403);
        }

        return response()->json($recipe->load('ingredients.food'));
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, Recipe $recipe)
    {
        if ($recipe->user_id !== $request->user()->id && !$request->user()->isAdmin()) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $validated = $request->validate([
            'name'         => 'sometimes|required|string|max:255',
            'description'  => 'nullable|string',
            'category'     => 'nullable|string|in:breakfast,lunch,dinner,snack,dessert,drink,general',
            'instructions' => 'nullable|string',
            'image_url'    => 'nullable|url',
            'ingredients'  => 'sometimes|required|array|min:1',
            'ingredients.*.food_id'  => 'required|exists:foods,id',
            'ingredients.*.quantity' => 'required|numeric|min:0.1',
            'ingredients.*.unit'     => 'required|string',
            'is_premium'   => 'boolean'
        ]);

        return DB::transaction(function () use ($validated, $recipe, $request) {
            $recipe->update($validated);

            if (isset($validated['ingredients'])) {
                $recipe->ingredients()->delete();
                foreach ($validated['ingredients'] as $ing) {
                    $recipe->ingredients()->create($ing);
                }
            }

            $this->recalculateNutrition($recipe);
            \Illuminate\Support\Facades\Cache::flush();

            return response()->json($recipe->load('ingredients.food'));
        });
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Recipe $recipe, Request $request)
    {
        if ($recipe->user_id !== $request->user()->id && !$request->user()->isAdmin()) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $recipe->delete();
        \Illuminate\Support\Facades\Cache::flush();
        return response()->json(['message' => 'Recipe deleted']);
    }

    /**
     * "What's in My Kitchen?" — Suggest calorie-matched meals from user's available ingredients.
     */
    public function kitchenFinder(Request $request)
    {
        $validated = $request->validate([
            'ingredients'   => 'required|array|min:1|max:10',
            'ingredients.*' => 'required|string|min:2|max:40',
            'meal_slot'     => 'nullable|string|in:any,breakfast,lunch,snack,dinner',
        ]);

        $ingredients = array_values(array_unique(array_filter(array_map(
            fn ($item) => trim(strip_tags((string) $item)),
            $validated['ingredients']
        ))));

        if (empty($ingredients)) {
            return response()->json(['message' => 'Please select at least one ingredient.'], 422);
        }

        $user = $request->user()->load('profile');
        $profile = $user->profile;
        $dailyTarget = (int) ($profile?->calories_target ?: 2000);
        $slot = $validated['meal_slot'] ?? 'any';

        $slotRatio = match ($slot) {
            'breakfast' => 0.25,
            'lunch'     => 0.35,
            'snack'     => 0.15,
            'dinner'    => 0.30,
            default     => 0.28,
        };
        $targetCalories = max(180, (int) round($dailyTarget * $slotRatio));

        $dietPref = $profile?->food_preference ?? 'veg';
        $allergies = is_array($profile?->allergies) ? implode(', ', $profile->allergies) : 'None';
        $diseases = is_array($profile?->diseases) ? implode(', ', $profile->diseases) : 'None';

        // 1. Search matching Cookbook recipes from DB (must match >=2 ingredients when 2+ are selected)
        $minMatchRequired = count($ingredients) >= 2 ? 2 : 1;
        $isVegUser = in_array(strtolower($dietPref), ['veg', 'vegan', 'jain'], true);
        $nonVegKeywords = ['chicken', 'fish', 'mutton', 'prawn', 'egg', 'meat', 'keema', 'salmon', 'tuna'];

        $dbRecipes = Recipe::with('ingredients.food')
            ->where(function ($q) use ($user) {
                $q->whereNull('user_id')->orWhere('user_id', $user->id);
            })
            ->where(function ($q) use ($ingredients) {
                foreach ($ingredients as $ing) {
                    $like = '%' . $ing . '%';
                    $q->orWhere('name', 'like', $like)
                      ->orWhere('description', 'like', $like)
                      ->orWhereHas('ingredients.food', fn ($fq) => $fq->where('name', 'like', $like));
                }
            })
            ->limit(25)
            ->get()
            ->map(function ($recipe) use ($ingredients, $isVegUser, $nonVegKeywords) {
                $haystack = strtolower($recipe->name . ' ' . ($recipe->description ?? '') . ' ' . $recipe->ingredients->pluck('food.name')->implode(' '));

                // Skip non-veg recipes for veg/vegan/jain users unless they explicitly picked that ingredient
                if ($isVegUser) {
                    foreach ($nonVegKeywords as $nv) {
                        $userPickedIt = collect($ingredients)->contains(fn ($i) => str_contains(strtolower($i), $nv));
                        if (!$userPickedIt && str_contains($haystack, $nv)) {
                            return null;
                        }
                    }
                }

                $matched = array_values(array_filter($ingredients, fn ($ing) => str_contains($haystack, strtolower($ing))));
                return [
                    'id'            => $recipe->id,
                    'name'          => $recipe->name,
                    'calories'      => (int) round($recipe->calories),
                    'protein'       => round($recipe->protein, 1),
                    'carbs'         => round($recipe->carbs, 1),
                    'fat'           => round($recipe->fat, 1),
                    'category'      => $recipe->category,
                    'matched_count' => count($matched),
                    'matched_items' => $matched,
                    'is_premium'    => (bool) $recipe->is_premium,
                ];
            })
            ->filter(fn ($r) => $r !== null && $r['matched_count'] >= $minMatchRequired)
            ->sortByDesc('matched_count')
            ->take(4)
            ->values();

        // 2. Generate 3 NEW calorie-matched Indian meal ideas via fast LLM (Groq -> NVIDIA fallback)
        $aiMeals = [];
        try {
            $ingList = implode(', ', $ingredients);
            $prompt = "Available kitchen ingredients: {$ingList}.\n" .
                "Target calories per meal: ~{$targetCalories} kcal (Meal slot: {$slot}).\n" .
                "User diet preference: {$dietPref}. Allergies: {$allergies}. Health conditions: {$diseases}.\n\n" .
                "Invent 3 NEW, distinct, practical Indian home-cooked meal ideas built specifically around ONLY these ingredients: {$ingList} (plus basic spices/water/1 tsp oil). Do NOT include random major ingredients the user didn't list.\n" .
                "Return ONLY a valid JSON array with 3 objects using these exact keys:\n" .
                '[{"name":"Dish Name","calories":380,"protein":18,"carbs":42,"fat":12,"prep_time":"15 mins","portion":"2 pieces / 1 bowl","ingredients_used":["besan","onion"],"steps":["Step 1","Step 2","Step 3"]}]';

            $system = 'You are an Indian clinical nutritionist. Output ONLY a valid JSON array of 3 realistic meal objects. No markdown fences, no commentary. Never include meat or eggs unless listed in available ingredients.';

            $raw = null;
            $groq = app(\App\Services\GroqService::class);
            if ($groq->isConfigured()) {
                $raw = $groq->generateContent([['text' => $prompt]], $system, 1000);
            }
            if (!$raw) {
                $nvidia = app(\App\Services\NvidiaNimService::class);
                if ($nvidia->isConfigured()) {
                    $raw = $nvidia->generateContent([['text' => $prompt]], $system, 1000);
                }
            }

            if ($raw && preg_match('/\[[\s\S]*\]/', $raw, $jsonMatch)) {
                $decoded = json_decode($jsonMatch[0], true);
                if (is_array($decoded)) {
                    foreach (array_slice($decoded, 0, 3) as $item) {
                        if (!empty($item['name'])) {
                            $aiMeals[] = [
                                'name'             => (string) $item['name'],
                                'calories'         => max(80, (int) ($item['calories'] ?? $targetCalories)),
                                'protein'          => round((float) ($item['protein'] ?? 12), 1),
                                'carbs'            => round((float) ($item['carbs'] ?? 35), 1),
                                'fat'              => round((float) ($item['fat'] ?? 10), 1),
                                'prep_time'        => (string) ($item['prep_time'] ?? '15 mins'),
                                'portion'          => (string) ($item['portion'] ?? '1 serving'),
                                'ingredients_used' => is_array($item['ingredients_used'] ?? null) ? $item['ingredients_used'] : $ingredients,
                                'steps'            => is_array($item['steps'] ?? null) ? array_slice($item['steps'], 0, 4) : [],
                            ];
                        }
                    }
                }
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Kitchen finder AI fallback: ' . $e->getMessage());
        }

        // 3. Deterministic fallback if AI returned empty so user ALWAYS gets new meals matching their exact items
        if (empty($aiMeals)) {
            $aiMeals = $this->buildFallbackKitchenMeals($ingredients, $targetCalories);
        }

        return response()->json([
            'target_calories' => $targetCalories,
            'meal_slot'       => $slot,
            'diet_preference' => $dietPref,
            'ai_meals'        => $aiMeals,
            'db_recipes'      => $dbRecipes,
        ]);
    }

    /**
     * Build deterministic Indian home-cooked meal ideas strictly from the user's selected ingredients.
     */
    private function buildFallbackKitchenMeals(array $ingredients, int $targetCalories): array
    {
        $lower = array_map('strtolower', $ingredients);
        $has = fn (string $kw) => collect($lower)->contains(fn ($i) => str_contains($i, $kw));
        $primary = ucfirst($ingredients[0] ?? 'Mixed');
        $secondary = ucfirst($ingredients[1] ?? $primary);
        $ingLabel = implode(', ', $ingredients);

        $cal1 = $targetCalories;
        $cal2 = max(180, (int) round($targetCalories * 0.92));
        $cal3 = max(180, (int) round($targetCalories * 1.05));

        $meals = [];

        if ($has('besan')) {
            $meals[] = [
                'name'             => "Crispy {$primary} {$secondary} Chilla",
                'calories'         => $cal1,
                'protein'          => round($cal1 * 0.22 / 4, 1),
                'carbs'            => round($cal1 * 0.50 / 4, 1),
                'fat'              => round($cal1 * 0.28 / 9, 1),
                'prep_time'        => '15 mins',
                'portion'          => '2 medium chillas',
                'ingredients_used' => $ingredients,
                'steps'            => [
                    "Whisk besan with water, pinch of turmeric, cumin, and salt into a smooth batter.",
                    "Fold in finely chopped {$ingLabel} evenly.",
                    "Cook on a non-stick tawa with 1 tsp oil for 2–3 minutes per side until golden.",
                ],
            ];
        }

        if ($has('egg')) {
            $meals[] = [
                'name'             => "High-Protein Masala {$secondary} Egg Bhurji",
                'calories'         => $cal2,
                'protein'          => round($cal2 * 0.30 / 4, 1),
                'carbs'            => round($cal2 * 0.25 / 4, 1),
                'fat'              => round($cal2 * 0.45 / 9, 1),
                'prep_time'        => '10 mins',
                'portion'          => '1 bowl (2–3 eggs)',
                'ingredients_used' => $ingredients,
                'steps'            => [
                    "Sauté chopped {$secondary} and spices in 1 tsp oil for 2 minutes.",
                    "Whisk eggs with salt and turmeric, pour in, and scramble gently on medium heat.",
                    "Finish with fresh coriander or black pepper and serve warm.",
                ],
            ];
        }

        if ($has('paneer') || $has('tofu')) {
            $base = $has('paneer') ? 'Paneer' : 'Tofu';
            $meals[] = [
                'name'             => "Tawa Spiced {$base} & {$secondary} Stir-Fry",
                'calories'         => $cal1,
                'protein'          => round($cal1 * 0.28 / 4, 1),
                'carbs'            => round($cal1 * 0.32 / 4, 1),
                'fat'              => round($cal1 * 0.40 / 9, 1),
                'prep_time'        => '12 mins',
                'portion'          => '1 bowl (150g)',
                'ingredients_used' => $ingredients,
                'steps'            => [
                    "Cube {$base} and toss with turmeric, red chilli, and cumin.",
                    "Sear with chopped {$ingLabel} on a hot pan using 1 tsp oil for 5–6 minutes.",
                    "Squeeze fresh lemon on top and serve hot.",
                ],
            ];
        }

        if ($has('oats') || $has('poha')) {
            $grain = $has('oats') ? 'Oats' : 'Poha';
            $meals[] = [
                'name'             => "Savory Masala {$grain} Bowl with {$secondary}",
                'calories'         => $cal2,
                'protein'          => round($cal2 * 0.18 / 4, 1),
                'carbs'            => round($cal2 * 0.60 / 4, 1),
                'fat'              => round($cal2 * 0.22 / 9, 1),
                'prep_time'        => '12 mins',
                'portion'          => '1 large bowl',
                'ingredients_used' => $ingredients,
                'steps'            => [
                    "Temper mustard seeds and cumin in 1 tsp oil, then sauté {$secondary}.",
                    "Add {$grain}, water as needed, salt, and turmeric; simmer for 4–5 minutes.",
                    "Mix in remaining fresh items and serve warm.",
                ],
            ];
        }

        while (count($meals) < 3) {
            $idx = count($meals);
            if ($idx === 0) {
                $meals[] = [
                    'name'             => "Home-Style {$primary} & {$secondary} Skillet Bowl",
                    'calories'         => $cal1,
                    'protein'          => round($cal1 * 0.22 / 4, 1),
                    'carbs'            => round($cal1 * 0.50 / 4, 1),
                    'fat'              => round($cal1 * 0.28 / 9, 1),
                    'prep_time'        => '15 mins',
                    'portion'          => '1 balanced bowl',
                    'ingredients_used' => $ingredients,
                    'steps'            => [
                        "Prep and chop {$ingLabel} into even bite-sized pieces.",
                        "Temper jeera and haldi in 1 tsp oil, then sauté all ingredients for 6–8 minutes.",
                        "Season to taste and portion to match your ~{$cal1} kcal meal target.",
                    ],
                ];
            } elseif ($idx === 1) {
                $meals[] = [
                    'name'             => "Spiced {$primary} {$secondary} Tawa Wrap / Bowl",
                    'calories'         => $cal2,
                    'protein'          => round($cal2 * 0.24 / 4, 1),
                    'carbs'            => round($cal2 * 0.48 / 4, 1),
                    'fat'              => round($cal2 * 0.28 / 9, 1),
                    'prep_time'        => '12 mins',
                    'portion'          => '1 serving',
                    'ingredients_used' => $ingredients,
                    'steps'            => [
                        "Lightly roast {$primary} with cumin, black pepper, and salt.",
                        "Combine with {$secondary} and remaining selected ingredients in a warm pan.",
                        "Serve hot as a light, macro-balanced meal.",
                    ],
                ];
            } else {
                $meals[] = [
                    'name'             => "Quick {$primary} {$secondary} Protein Salad / Sabzi",
                    'calories'         => $cal3,
                    'protein'          => round($cal3 * 0.25 / 4, 1),
                    'carbs'            => round($cal3 * 0.45 / 4, 1),
                    'fat'              => round($cal3 * 0.30 / 9, 1),
                    'prep_time'        => '10 mins',
                    'portion'          => '1 bowl',
                    'ingredients_used' => $ingredients,
                    'steps'            => [
                        "Steam or lightly sauté {$ingLabel} with minimal oil and Indian spices.",
                        "Adjust seasoning with roasted jeera powder and lemon.",
                        "Serve fresh for a clean, calorie-controlled meal.",
                    ],
                ];
            }
        }

        return array_slice($meals, 0, 3);
    }

    private function recalculateNutrition(Recipe $recipe)
    {
        $totals = [
            'calories' => 0,
            'protein' => 0,
            'carbs' => 0,
            'fat' => 0
        ];

        foreach ($recipe->ingredients()->with('food')->get() as $ingredient) {
            $food = $ingredient->food;
            $servingSize = max(1, $food->serving_size ?? 100);
            $ratio = $ingredient->quantity / $servingSize;

            $totals['calories'] += $food->calories * $ratio;
            $totals['protein'] += $food->protein * $ratio;
            $totals['carbs'] += $food->carbs * $ratio;
            $totals['fat'] += $food->fat * $ratio;
        }

        $recipe->update($totals);
    }
}
