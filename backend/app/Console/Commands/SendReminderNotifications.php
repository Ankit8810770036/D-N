<?php

namespace App\Console\Commands;

use App\Jobs\SendPushNotificationJob;
use App\Models\MealPlan;
use App\Models\ProgressLog;
use App\Models\User;
use App\Services\WebPushService;
use Carbon\Carbon;
use Illuminate\Console\Command;

class SendReminderNotifications extends Command
{
    protected $signature = 'reminders:send';
    protected $description = 'Send scheduled Meal, Hydration, and Workout Web Push reminders';

    public function handle(WebPushService $webPush): int
    {
        if (!$webPush->isConfigured()) {
            $this->warn('VAPID keys are not configured; skipping reminders.');
            return self::SUCCESS;
        }

        $now = Carbon::now('Asia/Kolkata');
        $today = $now->toDateString();
        $hhmm = $now->format('H:i');
        $nowMinutes = ($now->hour * 60) + $now->minute;

        $totalQueued = 0;

        User::with('profile')
            ->whereHas('pushSubscriptions')
            ->whereHas('profile', function ($q) {
                $q->whereNotNull('reminder_preferences');
            })
            ->chunkById(100, function ($users) use ($now, $today, $hhmm, $nowMinutes, &$totalQueued) {
                $userIds = $users->pluck('id')->all();

                $todayLogs = ProgressLog::whereIn('user_id', $userIds)
                    ->whereDate('date', $today)
                    ->get()
                    ->keyBy('user_id');

                $todayPlans = MealPlan::whereIn('user_id', $userIds)
                    ->whereDate('date', $today)
                    ->with(['mealItems' => function ($q) {
                        $q->where('is_consumed', true)->select('id', 'meal_plan_id', 'meal_type', 'is_consumed');
                    }])
                    ->get()
                    ->keyBy('user_id');

                foreach ($users as $user) {
                    $profile = $user->profile;
                    $prefs = $profile->reminder_preferences ?? [];
                    $schedule = $prefs['schedule'] ?? [];
                    $state = $profile->reminder_state ?? [];
                    $stateChanged = false;

                    $todayLog = $todayLogs->get($user->id);

                    // 1. Meal Reminders (45-min window from user's configured time)
                    if (!empty($prefs['meal'])) {
                        $slot = $this->resolveMealSlot($nowMinutes, $schedule);
                        $slotKey = $slot ? "{$today}_{$slot}" : null;

                        if ($slot && ($state['last_meal_slot'] ?? null) !== $slotKey) {
                            $plan = $todayPlans->get($user->id);
                            $alreadyConsumed = $plan
                                ? $plan->mealItems->contains('meal_type', $slot)
                                : false;

                            if (!$alreadyConsumed) {
                                $label = ucfirst($slot);
                                $slotEmoji = match ($slot) {
                                    'breakfast' => '🌅',
                                    'lunch'     => '☀️',
                                    'dinner'    => '🌙',
                                    default     => '🍽️',
                                };
                                SendPushNotificationJob::dispatch($user->id, [
                                    'title' => "{$slotEmoji} {$label} Reminder",
                                    'body' => "Time for your {$slot} window! Check your meal plan and log your meal.",
                                    'icon' => "/icons/notif-{$slot}.svg",
                                    'url' => '/planner',
                                    'tag' => "metrivita-meal-{$slot}",
                                ]);
                                $totalQueued++;
                            }

                            $state['last_meal_slot'] = $slotKey;
                            $stateChanged = true;
                        }
                    }

                    // 2. Hydration Nudges: user's interval (default 120 mins) between 09:00 and 21:00 if water < 2.5L
                    if (!empty($prefs['hydration']) && $hhmm >= '09:00' && $hhmm <= '21:00') {
                        $intervalMins = max(60, (int) ($schedule['hydration_interval_mins'] ?? 120));
                        $lastHydrationAt = !empty($state['last_hydration_at'])
                            ? Carbon::parse($state['last_hydration_at'], 'Asia/Kolkata')
                            : null;

                        $enoughTimePassed = !$lastHydrationAt || $lastHydrationAt->diffInMinutes($now) >= $intervalMins;
                        $waterToday = (float) ($todayLog->water_intake_liters ?? 0);

                        if ($enoughTimePassed && $waterToday < 2.5) {
                            SendPushNotificationJob::dispatch($user->id, [
                                'title' => '💧 Hydration Nudge',
                                'body' => sprintf('You have logged %.1fL today. Drink a glass of water to stay on track!', $waterToday),
                                'icon' => '/icons/notif-hydration.svg',
                                'url' => '/progress',
                                'tag' => 'metrivita-hydration',
                            ]);
                            $totalQueued++;
                            $state['last_hydration_at'] = $now->toIso8601String();
                            $stateChanged = true;
                        }
                    }

                    // 3. Workout Reminders: 60-min window from user's configured time (default 18:00)
                    $workoutTarget = $this->toMinutes($schedule['workout_time'] ?? '18:00', 18 * 60);
                    if (!empty($prefs['workout']) && $this->isWithinWindow($nowMinutes, $workoutTarget, 60)) {
                        if (($state['last_workout_date'] ?? null) !== $today) {
                            $workoutDone = (bool) ($todayLog->workout_done ?? false);
                            if (!$workoutDone) {
                                SendPushNotificationJob::dispatch($user->id, [
                                    'title' => '🏋️ Workout Check-In',
                                    'body' => 'Ready for your daily movement? Complete a quick routine and earn +15 HealthCoins!',
                                    'icon' => '/icons/notif-workout.svg',
                                    'url' => '/workouts',
                                    'tag' => 'metrivita-workout',
                                ]);
                                $totalQueued++;
                            }
                            $state['last_workout_date'] = $today;
                            $stateChanged = true;
                        }
                    }

                    if ($stateChanged) {
                        $profile->update(['reminder_state' => $state]);
                    }
                }
            });

        $this->info("Reminders processed. Queued {$totalQueued} notification(s).");
        return self::SUCCESS;
    }

    private function resolveMealSlot(int $nowMinutes, array $schedule): ?string
    {
        $slots = [
            'breakfast' => $this->toMinutes($schedule['breakfast_time'] ?? '08:30', 8 * 60 + 30),
            'lunch' => $this->toMinutes($schedule['lunch_time'] ?? '13:00', 13 * 60),
            'dinner' => $this->toMinutes($schedule['dinner_time'] ?? '20:00', 20 * 60),
        ];

        foreach ($slots as $slot => $targetMinutes) {
            if ($this->isWithinWindow($nowMinutes, $targetMinutes, 45)) {
                return $slot;
            }
        }

        return null;
    }

    private function toMinutes(string $hhmm, int $fallback): int
    {
        if (!preg_match('/^(\d{2}):(\d{2})$/', $hhmm, $m)) {
            return $fallback;
        }
        return ((int) $m[1] * 60) + (int) $m[2];
    }

    private function isWithinWindow(int $nowMinutes, int $startMinutes, int $windowMinutes): bool
    {
        $diff = ($nowMinutes - $startMinutes + 1440) % 1440;
        return $diff >= 0 && $diff <= $windowMinutes;
    }
}
