<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use App\Models\User;
use Illuminate\Support\Facades\Log;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
|--------------------------------------------------------------------------
| Subscription Expiry — runs daily at midnight
|--------------------------------------------------------------------------
| Finds all premium users whose subscription_expires_at has passed and
| downgrades them back to the basic plan automatically.
|
| To activate this on the server, add to crontab:
|   * * * * * php /path-to-project/artisan schedule:run >> /dev/null 2>&1
*/
Artisan::command('subscriptions:expire', function () {
    $expired = User::where('plan_type', 'premium')
        ->whereNotNull('subscription_expires_at')
        ->where('subscription_expires_at', '<', now())
        ->get();

    $count = $expired->count();

    foreach ($expired as $user) {
        $user->update([
            'plan_type'               => 'basic',
            'subscription_expires_at' => null,
        ]);

        Log::info('Subscription expired — user downgraded to basic', [
            'user_id' => $user->id,
            'email'   => $user->email,
        ]);
    }

    $this->info("Done. {$count} subscription(s) expired and downgraded to basic.");
})->purpose('Downgrade users with expired premium subscriptions');

Schedule::command('subscriptions:expire')->dailyAt('00:00');

/*
|--------------------------------------------------------------------------
| Prune Old Meal Plans (Past 30 Days Retention)
|--------------------------------------------------------------------------
| Automatically purges meal plan logs older than 30 days to free database
| disk space and maintain optimal query performance.
*/
Artisan::command('meals:prune-old {--days=30 : Number of days of meal plans to keep}', function () {
    $days = (int) $this->option('days');
    $count = \App\Models\MealPlan::pruneOlderThan($days);

    $this->info("Done. Pruned {$count} historical meal plan(s) older than {$days} days.");
    \Illuminate\Support\Facades\Log::info("Automatic database prune: deleted {$count} meal plans older than {$days} days.");
})->purpose('Delete historical meal plans older than 30 days to free database storage');

Schedule::command('meals:prune-old')->dailyAt('01:00');
Schedule::command('reminders:send')->everyFifteenMinutes()->withoutOverlapping();

