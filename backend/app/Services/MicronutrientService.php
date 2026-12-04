<?php

namespace App\Services;

use App\Models\Food;
use App\Models\MealPlan;
use App\Models\User;
use Carbon\Carbon;

class MicronutrientService
{
    /**
     * ICMR-NIN daily targets (adjusted by gender where relevant).
     */
    public function getTargets(User $user): array
    {
        $profile = $user->profile;
        $gender = strtolower((string) ($profile?->gender ?? 'male'));
        $proteinTarget = (float) ($profile?->protein_target ?? 60);
        if ($proteinTarget < 40) {
            $proteinTarget = 60;
        }

        return [
            'protein' => ['label' => 'Protein',     'target' => round($proteinTarget, 0), 'unit' => 'g'],
            'fiber'   => ['label' => 'Fiber',       'target' => 30,                         'unit' => 'g'],
            'iron'    => ['label' => 'Iron',        'target' => $gender === 'female' ? 21 : 17, 'unit' => 'mg'],
            'calcium' => ['label' => 'Calcium',     'target' => 1000,                       'unit' => 'mg'],
            'b12'     => ['label' => 'Vitamin B12', 'target' => 2.2,                        'unit' => 'mcg'],
        ];
    }

    /**
     * Estimate per-serving Iron (mg), Calcium (mg), Vitamin B12 (mcg), and Fiber (g) for a Food model.
     */
    public function estimateFoodMicros(Food $food, float $factor = 1.0): array
    {
        $vit = is_array($food->vitamins) ? $food->vitamins : [];
        $name = strtolower($food->name ?? '');
        $cat = strtolower($food->category ?? '');

        $fiber = (float) ($food->fiber ?? 0);
        $iron = isset($vit['iron_mg']) ? (float) $vit['iron_mg'] : null;
        $calcium = isset($vit['calcium_mg']) ? (float) $vit['calcium_mg'] : null;
        $b12 = isset($vit['b12_mcg']) ? (float) $vit['b12_mcg'] : null;

        if ($iron === null) {
            $iron = match (true) {
                str_contains($name, 'palak') || str_contains($name, 'spinach') => 2.9,
                str_contains($name, 'ragi') || str_contains($name, 'bajra') || str_contains($name, 'sattu') => 2.6,
                str_contains($name, 'rajma') || str_contains($name, 'chana') || str_contains($name, 'chhole') || str_contains($name, 'soya') => 2.8,
                str_contains($name, 'dal') || str_contains($name, 'moong') || str_contains($name, 'masoor') || str_contains($name, 'sambhar') => 2.2,
                str_contains($name, 'poha') || str_contains($name, 'dalia') || str_contains($name, 'oats') => 1.8,
                str_contains($name, 'roti') || str_contains($name, 'chapati') || str_contains($name, 'phulka') => 1.3,
                str_contains($name, 'egg') || str_contains($name, 'chicken') || str_contains($name, 'fish') => 1.2,
                str_contains($name, 'almond') || str_contains($name, 'walnut') || str_contains($name, 'seed') || str_contains($name, 'peanut') => 1.6,
                $cat === 'vegetables' => 1.1,
                $cat === 'fruits' => 0.5,
                default => 0.7,
            };
        }

        if ($calcium === null) {
            $calcium = match (true) {
                str_contains($name, 'ragi') => 155.0,
                str_contains($name, 'paneer') => 240.0,
                str_contains($name, 'milk') || str_contains($name, 'curd') || str_contains($name, 'dahi') || str_contains($name, 'chaas') || str_contains($name, 'lassi') || str_contains($name, 'yogurt') => 180.0,
                str_contains($name, 'tofu') || str_contains($name, 'soya') => 140.0,
                str_contains($name, 'palak') || str_contains($name, 'spinach') || str_contains($name, 'methi') => 110.0,
                str_contains($name, 'almond') || str_contains($name, 'chia') || str_contains($name, 'flax') || str_contains($name, 'sesame') => 85.0,
                str_contains($name, 'dal') || str_contains($name, 'rajma') || str_contains($name, 'chana') => 45.0,
                $cat === 'dairy' => 170.0,
                $cat === 'vegetables' => 40.0,
                default => 22.0,
            };
        }

        if ($b12 === null) {
            $b12 = match (true) {
                str_contains($name, 'fish') || str_contains($name, 'salmon') || str_contains($name, 'tuna') => 1.8,
                str_contains($name, 'egg') => 0.95,
                str_contains($name, 'chicken') || str_contains($name, 'mutton') => 0.55,
                str_contains($name, 'paneer') => 0.65,
                str_contains($name, 'milk') || str_contains($name, 'curd') || str_contains($name, 'dahi') || str_contains($name, 'chaas') || str_contains($name, 'lassi') => 0.60,
                str_contains($name, 'idli') || str_contains($name, 'dosa') => 0.15,
                $cat === 'dairy' => 0.55,
                default => 0.0,
            };
        }

        return [
            'protein' => round((float) ($food->protein ?? 0) * $factor, 1),
            'fiber'   => round($fiber * $factor, 1),
            'iron'    => round($iron * $factor, 1),
            'calcium' => round($calcium * $factor, 0),
            'b12'     => round($b12 * $factor, 2),
        ];
    }

    /**
     * Analyze a single MealPlan's micronutrients + 7-day deficiency trends & clinical nudges.
     */
    public function analyzePlanAndWeek(User $user, ?MealPlan $plan = null): array
    {
        $targets = $this->getTargets($user);
        $todayTotals = ['protein' => 0.0, 'fiber' => 0.0, 'iron' => 0.0, 'calcium' => 0.0, 'b12' => 0.0];

        if ($plan) {
            $plan->loadMissing('mealItems.food');
            foreach ($plan->mealItems as $item) {
                if (!$item->food) {
                    $todayTotals['protein'] += (float) $item->protein;
                    continue;
                }
                $factor = ((float) $item->quantity) / max(1.0, (float) ($item->food->serving_size ?: 100));
                $m = $this->estimateFoodMicros($item->food, $factor);
                foreach ($todayTotals as $k => $_) {
                    $todayTotals[$k] += $m[$k];
                }
            }
        }

        // Compute 7-day average ratios to detect recurring weekly deficiencies
        $weekPlans = MealPlan::where('user_id', $user->id)
            ->where('date', '>=', Carbon::today()->subDays(6)->toDateString())
            ->with('mealItems.food')
            ->get();

        $weekAvg = ['protein' => 0.0, 'fiber' => 0.0, 'iron' => 0.0, 'calcium' => 0.0, 'b12' => 0.0];
        if ($weekPlans->isNotEmpty()) {
            foreach ($weekPlans as $wp) {
                foreach ($wp->mealItems as $item) {
                    if (!$item->food) {
                        $weekAvg['protein'] += (float) $item->protein;
                        continue;
                    }
                    $factor = ((float) $item->quantity) / max(1.0, (float) ($item->food->serving_size ?: 100));
                    $m = $this->estimateFoodMicros($item->food, $factor);
                    foreach ($weekAvg as $k => $_) {
                        $weekAvg[$k] += $m[$k];
                    }
                }
            }
            $dayCount = max(1, $weekPlans->count());
            foreach ($weekAvg as $k => $v) {
                $weekAvg[$k] = $v / $dayCount;
            }
        } else {
            $weekAvg = $todayTotals;
        }

        $nutrients = [];
        $deficientKeys = [];

        foreach ($targets as $key => $meta) {
            $target = max(1, (float) $meta['target']);
            $current = round($todayTotals[$key], $key === 'b12' ? 2 : 1);
            $pct = min(150, (int) round(($current / $target) * 100));
            $weekPct = (int) round(($weekAvg[$key] / $target) * 100);

            $status = $pct >= 80 ? 'optimal' : ($pct >= 50 ? 'low' : 'critical');
            if ($weekPct < 75 || ($plan && $pct < 65)) {
                $deficientKeys[] = $key;
            }

            $nutrients[$key] = [
                'key'     => $key,
                'label'   => $meta['label'],
                'unit'    => $meta['unit'],
                'current' => $current,
                'target'  => $meta['target'],
                'pct'     => $pct,
                'status'  => $status,
            ];
        }

        $alerts = $this->buildAlerts($deficientKeys, $user);

        return [
            'nutrients'           => array_values($nutrients),
            'deficient_nutrients' => array_values(array_unique($deficientKeys)),
            'alerts'              => $alerts,
        ];
    }

    /**
     * Get list of deficient nutrient keys for a user based on recent 7-day plans.
     */
    public function getDeficientNutrients(User $user): array
    {
        $latestPlan = MealPlan::where('user_id', $user->id)->latest('date')->first();
        $analysis = $this->analyzePlanAndWeek($user, $latestPlan);
        return $analysis['deficient_nutrients'];
    }

    /**
     * Score a Food item higher when it helps close the user's deficient nutrients.
     */
    public function scoreFoodForDeficiencies(Food $food, array $deficientNutrients): float
    {
        if (empty($deficientNutrients)) {
            return 0.0;
        }

        $m = $this->estimateFoodMicros($food, 1.0);
        $score = 0.0;

        if (in_array('iron', $deficientNutrients, true)) {
            $score += ($m['iron'] / 3.0) * 3.0;
        }
        if (in_array('calcium', $deficientNutrients, true)) {
            $score += ($m['calcium'] / 200.0) * 3.0;
        }
        if (in_array('b12', $deficientNutrients, true)) {
            $score += ($m['b12'] / 1.0) * 4.0;
        }
        if (in_array('fiber', $deficientNutrients, true)) {
            $score += ($m['fiber'] / 5.0) * 2.5;
        }
        if (in_array('protein', $deficientNutrients, true)) {
            $score += ($m['protein'] / 12.0) * 2.5;
        }

        return $score;
    }

    private function buildAlerts(array $deficientKeys, User $user): array
    {
        $pref = strtolower((string) ($user->profile?->food_preference ?? 'veg'));
        $isVeg = in_array($pref, ['veg', 'vegan', 'jain'], true);

        $nudgeMap = [
            'iron' => [
                'nutrient' => 'Iron',
                'severity' => 'amber',
                'message'  => 'Low Iron this week — try pairing palak, chana, or poha with lemon juice (Vitamin C) for better absorption.',
            ],
            'b12' => [
                'nutrient' => 'Vitamin B12',
                'severity' => 'rose',
                'message'  => $isVeg
                    ? 'Low Vitamin B12 — vegetarian diets often miss B12; include curd, paneer, chaas, or B12-fortified foods.'
                    : 'Low Vitamin B12 — include eggs, fish, curd, or paneer to hit your daily 2.2 mcg target.',
            ],
            'calcium' => [
                'nutrient' => 'Calcium',
                'severity' => 'amber',
                'message'  => 'Low Calcium — add ragi roti, dahi/chaas, paneer, or soaked almonds to strengthen bone health.',
            ],
            'fiber' => [
                'nutrient' => 'Fiber',
                'severity' => 'emerald',
                'message'  => 'Low Fiber — swap refined grains for multigrain roti, dalia, sprouted moong, or leafy sabzi.',
            ],
            'protein' => [
                'nutrient' => 'Protein',
                'severity' => 'sky',
                'message'  => 'Protein is below target — boost meals with moong dal chilla, paneer, soya chunks, or sprouts.',
            ],
        ];

        $alerts = [];
        foreach ($deficientKeys as $key) {
            if (isset($nudgeMap[$key])) {
                $alerts[] = $nudgeMap[$key];
            }
        }

        return array_slice($alerts, 0, 3);
    }
}
