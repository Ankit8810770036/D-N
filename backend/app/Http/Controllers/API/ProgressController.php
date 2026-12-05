<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\ProgressLog;
use App\Services\TokenService;
use Illuminate\Http\Request;
use Carbon\Carbon;

class ProgressController extends Controller
{
    public function logProgress(Request $request)
    {
        $validated = $request->validate([
            'date'                 => 'nullable|date',
            'weight'               => 'nullable|numeric|min:0',
            'calories_consumed'    => 'nullable|numeric|min:0',
            'protein'              => 'nullable|numeric|min:0',
            'carbs'                => 'nullable|numeric|min:0',
            'fat'                  => 'nullable|numeric|min:0',
            'water_intake_liters'  => 'nullable|numeric|min:0',
            'steps'                => 'nullable|integer|min:0',
            'sleep_hours'          => 'nullable|numeric|min:0|max:24',
            'workout_done'         => 'nullable|boolean',
            'notes'                => 'nullable|string|max:500',
        ]);

        $appToday = Carbon::now('Asia/Kolkata')->toDateString();
        $utcToday = Carbon::today('UTC')->toDateString();
        $maxAllowedDate = max($appToday, Carbon::now('UTC')->addHours(14)->toDateString());
        $date = $validated['date'] ?? $appToday;
        $minDate = Carbon::parse($utcToday)->subDays(30)->toDateString();

        if ($date < $minDate || $date > $maxAllowedDate) {
            return response()->json([
                'message' => 'Progress can only be logged for today or within the past 30 days.'
            ], 422);
        }

        $user = $request->user();

        $log = ProgressLog::updateOrCreate(
            ['user_id' => $user->id, 'date' => $date],
            array_merge($validated, ['date' => $date])
        );

        // ── Award HealthCoins ──────────────────────────────────────────────────
        $tokens = app(TokenService::class);

        // +10 for logging progress today
        $tokens->award($user, 'progress_logged', null, ['date' => $date]);

        // +15 if workout done
        if (!empty($validated['workout_done'])) {
            $tokens->award($user, 'workout_logged', null, ['date' => $date]);
        }

        // +10 if calories consumed within 10% of target
        $caloriesConsumed = $validated['calories_consumed'] ?? null;
        $caloriesTarget   = $user->profile?->calories_target;
        if ($caloriesConsumed && $caloriesTarget && $caloriesTarget > 0) {
            $pct = abs($caloriesConsumed - $caloriesTarget) / $caloriesTarget;
            if ($pct <= 0.10) {
                $tokens->award($user, 'calorie_hit', null, [
                    'date'             => $date,
                    'consumed'         => $caloriesConsumed,
                    'target'           => $caloriesTarget,
                ]);
            }
        }
        // ─────────────────────────────────────────────────────────────────────

        $newBadges = app(\App\Services\AchievementService::class)->checkAchievements($user);

        // ── Dynamic Calorie Recalibration Check (±2 kg difference) ─────────
        $recalibration = null;
        $profile = $user->profile;
        if (!empty($validated['weight']) && $profile && $profile->weight_kg) {
            $currentProfileWeight = (float) $profile->weight_kg;
            $newWeight            = (float) $validated['weight'];
            $diff                 = round($newWeight - $currentProfileWeight, 2);

            if (abs($diff) >= 2.0) {
                $calculator = app(\App\Services\HealthCalculatorService::class);
                $newBmr    = $calculator->calculateBMR($newWeight, (float) $profile->height_cm, (int) $profile->age, $profile->gender);
                $newTdee   = $calculator->calculateTDEE($newBmr, $profile->activity_level);
                $newTarget = $calculator->calculateCaloriesTarget($newTdee, $profile->goal, $profile->gender, $profile->weekly_pace ?? '0.5');

                $direction = $diff < 0 ? 'lost' : 'gained';
                $absDiff   = abs($diff);
                $message   = $diff < 0
                    ? "Great job! You've lost {$absDiff} kg. Would you like to recalibrate your TDEE and calorie targets for optimal progress?"
                    : "Notice: Your weight has changed by +{$absDiff} kg. Would you like to recalibrate your TDEE and calorie targets?";

                $recalibration = [
                    'needed'      => true,
                    'direction'   => $direction,
                    'diff_kg'     => $diff,
                    'abs_diff_kg' => $absDiff,
                    'old_weight'  => $currentProfileWeight,
                    'new_weight'  => $newWeight,
                    'old_bmr'     => (float) $profile->bmr,
                    'new_bmr'     => $newBmr,
                    'old_tdee'    => (float) $profile->tdee,
                    'new_tdee'    => $newTdee,
                    'old_target'  => (float) $profile->calories_target,
                    'new_target'  => $newTarget,
                    'message'     => $message,
                ];
            }
        }
        // ───────────────────────────────────────────────────────────────────

        ReportController::clearSummaryCache($user->id);

        return response()->json([
            'message'              => 'Progress logged successfully',
            'log'                  => $log,
            'new_badges'           => $newBadges,
            'token_balance'        => $tokens->getBalance($user),
            'recalibration_prompt' => $recalibration,
        ], 201);
    }

    public function analytics(Request $request)
    {
        $user = $request->user();
        $days = $request->input('days', 30);

        $logsQuery = ProgressLog::where('user_id', $user->id)
            ->where('date', '>=', Carbon::today()->subDays($days))
            ->orderBy('date', 'asc');

        $columns = ['date', 'weight', 'calories_consumed', 'water_intake_liters', 'steps', 'sleep_hours', 'workout_done'];

        if ($user->isPremium()) {
            $columns = array_merge($columns, ['protein', 'carbs', 'fat']);
        }

        $logs = $logsQuery->get($columns);

        // Calculate summary stats
        $weights  = $logs->whereNotNull('weight')->pluck('weight');
        $calories = $logs->whereNotNull('calories_consumed')->pluck('calories_consumed');

        // Fall back to health profile weight if no weight logs exist yet
        $profile       = $user->profile;
        $profileWeight = $profile?->weight_kg ? (float) $profile->weight_kg : null;

        $weightStart  = $weights->first()  ?? $profileWeight;
        $weightLatest = $weights->last()   ?? $profileWeight;
        $weightChange = $weights->count() >= 2
            ? round($weights->last() - $weights->first(), 2)
            : null;

        // All-time workout day count (more useful than just 30-day window)
        $totalWorkoutDays = ProgressLog::where('user_id', $user->id)
            ->where('workout_done', true)
            ->count();

        // Check if latest weight triggers recalibration prompt (±2kg vs profile calibrated weight)
        $recalibrationPrompt = null;
        if ($weightLatest && $profileWeight && $profile) {
            $diff = round($weightLatest - $profileWeight, 2);
            if (abs($diff) >= 2.0) {
                $calculator = app(\App\Services\HealthCalculatorService::class);
                $newBmr    = $calculator->calculateBMR((float) $weightLatest, (float) $profile->height_cm, (int) $profile->age, $profile->gender);
                $newTdee   = $calculator->calculateTDEE($newBmr, $profile->activity_level);
                $newTarget = $calculator->calculateCaloriesTarget($newTdee, $profile->goal, $profile->gender, $profile->weekly_pace ?? '0.5');

                $direction = $diff < 0 ? 'lost' : 'gained';
                $absDiff   = abs($diff);
                $message   = $diff < 0
                    ? "Great job! You've lost {$absDiff} kg. Would you like to recalibrate your TDEE and calorie targets for optimal progress?"
                    : "Notice: Your weight has changed by +{$absDiff} kg. Would you like to recalibrate your TDEE and calorie targets?";

                $recalibrationPrompt = [
                    'needed'      => true,
                    'direction'   => $direction,
                    'diff_kg'     => $diff,
                    'abs_diff_kg' => $absDiff,
                    'old_weight'  => $profileWeight,
                    'new_weight'  => $weightLatest,
                    'old_bmr'     => (float) $profile->bmr,
                    'new_bmr'     => $newBmr,
                    'old_tdee'    => (float) $profile->tdee,
                    'new_tdee'    => $newTdee,
                    'old_target'  => (float) $profile->calories_target,
                    'new_target'  => $newTarget,
                    'message'     => $message,
                ];
            }
        }

        $summary = [
            'weight_start'         => $weightStart,
            'weight_latest'        => $weightLatest,
            'weight_change'        => $weightChange,
            'avg_calories'         => $calories->count() > 0 ? round($calories->avg(), 1) : null,
            'avg_steps'            => round($logs->whereNotNull('steps')->avg('steps') ?? 0),
            'workout_days'         => $logs->where('workout_done', true)->count(),   // last N days
            'total_workout_days'   => $totalWorkoutDays,                             // all-time
            'has_weight_logs'      => $weights->count() > 0,                        // so frontend knows if it's a profile fallback
            'profile_weight'       => $profileWeight,
            'recalibration_prompt' => $recalibrationPrompt,
            'goal_forecast'        => $this->buildGoalForecast($user, $weightLatest),
        ];

        return response()->json([
            'logs'    => $logs,
            'summary' => $summary,
            'period'  => "{$days} days",
        ]);
    }

    /**
     * Calculate a realistic predictive goal date using the user's last 14 days of weight logs & calorie adherence.
     */
    private function buildGoalForecast($user, ?float $currentWeight): ?array
    {
        $profile = $user->profile;
        if (!$profile || !$currentWeight) {
            return null;
        }

        $goal = strtolower((string) ($profile->goal ?? 'maintain'));
        $idealWeight = $profile->ideal_weight_kg ? (float) $profile->ideal_weight_kg : null;

        $targetWeight = match ($goal) {
            'lose' => $idealWeight && $idealWeight < $currentWeight
                ? round($idealWeight, 1)
                : round(max(42.0, $currentWeight - 4.0), 1),
            'gain' => $idealWeight && $idealWeight > $currentWeight
                ? round($idealWeight, 1)
                : round($currentWeight + 4.0, 1),
            default => round($currentWeight, 1),
        };

        $recentLogs = ProgressLog::where('user_id', $user->id)
            ->where('date', '>=', Carbon::today()->subDays(13)->toDateString())
            ->orderBy('date', 'asc')
            ->get(['date', 'weight', 'calories_consumed']);

        // Compute calorie adherence (% of logged days within ±15% of daily calorie target)
        $adherencePct = null;
        $calTarget = (float) ($profile->calories_target ?? 0);
        $calLogs = $recentLogs->whereNotNull('calories_consumed')->where('calories_consumed', '>', 0);
        if ($calTarget > 0 && $calLogs->isNotEmpty()) {
            $onTrack = $calLogs->filter(fn ($l) => abs((float) $l->calories_consumed - $calTarget) <= ($calTarget * 0.15))->count();
            $adherencePct = (int) round(($onTrack / $calLogs->count()) * 100);
        }

        if ($goal === 'maintain') {
            return [
                'status'         => 'maintain',
                'target_weight'  => $targetWeight,
                'current_weight' => round($currentWeight, 1),
                'weekly_rate_kg' => 0.0,
                'estimated_date' => null,
                'days_remaining' => 0,
                'adherence_pct'  => $adherencePct,
                'headline'       => "Maintaining steady around {$currentWeight} kg",
                'subtext'        => $adherencePct !== null
                    ? "14-day calorie adherence is {$adherencePct}%. Keep logging to stay balanced."
                    : "Log your daily calories and weight to track maintenance consistency.",
            ];
        }

        if (($goal === 'lose' && $currentWeight <= $targetWeight) || ($goal === 'gain' && $currentWeight >= $targetWeight)) {
            return [
                'status'         => 'reached',
                'target_weight'  => $targetWeight,
                'current_weight' => round($currentWeight, 1),
                'weekly_rate_kg' => 0.0,
                'estimated_date' => Carbon::today()->format('M j, Y'),
                'days_remaining' => 0,
                'adherence_pct'  => $adherencePct,
                'headline'       => "You've reached your {$targetWeight} kg milestone!",
                'subtext'        => "Update your goal in Profile whenever you're ready for your next target.",
            ];
        }

        $weightLogs = $recentLogs->whereNotNull('weight')->values();
        if ($weightLogs->count() < 2) {
            return [
                'status'         => 'needs_logs',
                'target_weight'  => $targetWeight,
                'current_weight' => round($currentWeight, 1),
                'weekly_rate_kg' => null,
                'estimated_date' => null,
                'days_remaining' => null,
                'adherence_pct'  => $adherencePct,
                'headline'       => "Target: {$targetWeight} kg — log 2+ weigh-ins to unlock your forecast",
                'subtext'        => "We use your last 14 days of weight trend and calorie adherence to predict your goal date.",
            ];
        }

        $first = $weightLogs->first();
        $last = $weightLogs->last();
        $daysSpan = max(1, Carbon::parse($first->date)->diffInDays(Carbon::parse($last->date)));
        $deltaKg = (float) $last->weight - (float) $first->weight;
        $kgPerDay = $deltaKg / $daysSpan;
        $weeklyRate = round($kgPerDay * 7, 2);

        $movingTowardGoal = ($goal === 'lose' && $kgPerDay < -0.015) || ($goal === 'gain' && $kgPerDay > 0.015);
        if (!$movingTowardGoal) {
            return [
                'status'         => 'off_pace',
                'target_weight'  => $targetWeight,
                'current_weight' => round($currentWeight, 1),
                'weekly_rate_kg' => $weeklyRate,
                'estimated_date' => null,
                'days_remaining' => null,
                'adherence_pct'  => $adherencePct,
                'headline'       => "Weight has been steady over the last {$daysSpan} days",
                'subtext'        => $adherencePct !== null
                    ? "14-day calorie adherence: {$adherencePct}%. Stay consistent with your meal plan to build momentum toward {$targetWeight} kg."
                    : "Stay consistent with your daily calorie target to build momentum toward {$targetWeight} kg.",
            ];
        }

        $remainingKg = abs($targetWeight - $currentWeight);
        $daysRemaining = (int) min(365, max(1, ceil($remainingKg / abs($kgPerDay))));
        $estimatedDate = Carbon::today()->addDays($daysRemaining)->format('M j, Y');

        return [
            'status'         => 'forecast_ready',
            'target_weight'  => $targetWeight,
            'current_weight' => round($currentWeight, 1),
            'weekly_rate_kg' => $weeklyRate,
            'estimated_date' => $estimatedDate,
            'days_remaining' => $daysRemaining,
            'adherence_pct'  => $adherencePct,
            'headline'       => "At your current pace, you'll hit {$targetWeight} kg around {$estimatedDate}",
            'subtext'        => "Pace: " . ($weeklyRate > 0 ? '+' : '') . "{$weeklyRate} kg/week · ~{$daysRemaining} days remaining"
                . ($adherencePct !== null ? " · {$adherencePct}% calorie adherence" : ''),
        ];
    }
}
