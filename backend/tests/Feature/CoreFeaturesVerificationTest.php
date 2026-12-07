<?php

namespace Tests\Feature;

use App\Models\Food;
use App\Models\MealItem;
use App\Models\MealPlan;
use App\Models\User;
use App\Models\UserBadge;
use App\Services\TokenService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CoreFeaturesVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_daily_login_is_idempotent_and_increments_streak(): void
    {
        $user = User::factory()->create();

        $res1 = $this->actingAs($user, 'sanctum')->getJson('/api/me');
        $res1->assertOk();
        $this->assertSame(5, $res1->json('token_balance'));
        $this->assertGreaterThanOrEqual(1, $res1->json('current_streak'));

        // Calling /me and /tokens/daily-login again on same day must NOT double-award
        $res2 = $this->actingAs($user, 'sanctum')->getJson('/api/me');
        $res2->assertOk();
        $this->assertSame(5, $res2->json('token_balance'));

        $res3 = $this->actingAs($user, 'sanctum')->postJson('/api/tokens/daily-login');
        $res3->assertOk()->assertJson([
            'awarded' => false,
            'coins'   => 0,
            'balance' => 5,
        ]);
    }

    public function test_profile_photo_upload_and_delete(): void
    {
        Storage::fake('public');
        config(['services.media.driver' => 'local']);

        $user = User::factory()->create();
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $file = UploadedFile::fake()->createWithContent('avatar.png', $pngBytes);

        $uploadRes = $this->actingAs($user, 'sanctum')->post('/api/profile/photo', [
            'photo' => $file,
        ], ['Accept' => 'application/json']);

        $uploadRes->assertOk()
            ->assertJsonStructure(['message', 'profile_photo_url', 'user']);

        $user->refresh();
        $this->assertNotNull($user->profile_photo_path);

        $deleteRes = $this->actingAs($user, 'sanctum')->deleteJson('/api/profile/photo');
        $deleteRes->assertOk();

        $user->refresh();
        $this->assertNull($user->profile_photo_path);
    }

    public function test_meal_item_consume_toggle(): void
    {
        $user = User::factory()->create();
        $food = Food::create([
            'name'         => 'Oats Bowl',
            'category'     => 'breakfast',
            'calories'     => 300,
            'protein'      => 10,
            'carbs'        => 50,
            'fat'          => 6,
            'serving_unit' => 'bowl',
        ]);

        $plan = MealPlan::create([
            'user_id'        => $user->id,
            'date'           => now('Asia/Kolkata')->toDateString(),
            'total_calories' => 300,
        ]);

        $item = MealItem::create([
            'meal_plan_id' => $plan->id,
            'food_id'      => $food->id,
            'meal_type'    => 'breakfast',
            'quantity'     => 1,
            'calories'     => 300,
            'protein'      => 10,
            'carbs'        => 50,
            'fat'          => 6,
            'is_consumed'  => false,
        ]);

        $nowIst = now('Asia/Kolkata');
        \Carbon\Carbon::setTestNow($nowIst->copy()->setTime(8, 30));
        try {
            $mark = $this->actingAs($user, 'sanctum')->putJson("/api/meal-item/{$item->id}/consume");
            $mark->assertOk()->assertJson(['is_consumed' => true]);

            $unmark = $this->actingAs($user, 'sanctum')->putJson("/api/meal-item/{$item->id}/consume");
            $unmark->assertOk()->assertJson(['is_consumed' => false]);

            // Outside breakfast window (e.g. 12:00 PM IST) must be locked
            \Carbon\Carbon::setTestNow($nowIst->copy()->setTime(12, 0));
            $locked = $this->actingAs($user, 'sanctum')->putJson("/api/meal-item/{$item->id}/consume");
            $locked->assertStatus(422)->assertJson(['is_consumed' => false]);
        } finally {
            \Carbon\Carbon::setTestNow();
        }
    }

    public function test_achievements_awarded_and_celebrated_only_once_per_user(): void
    {
        $userA = User::factory()->create();
        $userB = User::factory()->create();

        // Log progress to earn 'starter' badge
        $this->actingAs($userA, 'sanctum')->postJson('/api/log-progress', [
            'date'   => now()->toDateString(),
            'weight' => 65,
        ])->assertCreated();

        $summary1 = $this->actingAs($userA, 'sanctum')->getJson('/api/report/summary');
        $summary1->assertOk();
        $badges1 = $summary1->json('badges');
        $this->assertCount(1, $badges1);
        $this->assertNull($badges1[0]['celebrated_at']);

        // User B cannot mark User A's badge as seen
        $this->actingAs($userB, 'sanctum')->postJson('/api/badges/seen', [
            'badge_ids' => [$badges1[0]['id']],
        ])->assertOk()->assertJson(['marked' => 0]);

        // User A marks badge as seen
        $this->actingAs($userA, 'sanctum')->postJson('/api/badges/seen', [
            'badge_ids' => [$badges1[0]['id']],
        ])->assertOk()->assertJson(['marked' => 1]);

        // Subsequent summary calls return celebrated_at populated (never re-celebrates)
        $summary2 = $this->actingAs($userA, 'sanctum')->getJson('/api/report/summary');
        $summary2->assertOk();
        $this->assertCount(1, $summary2->json('badges'));
        $this->assertNotNull($summary2->json('badges.0.celebrated_at'));
    }

    public function test_report_and_progress_data_are_isolated_per_user(): void
    {
        $userA = User::factory()->create();
        $userB = User::factory()->create();

        $this->actingAs($userA, 'sanctum')->postJson('/api/log-progress', [
            'date'              => now()->toDateString(),
            'weight'            => 72,
            'calories_consumed' => 1900,
            'workout_done'      => true,
        ])->assertCreated();

        $summaryB = $this->actingAs($userB, 'sanctum')->getJson('/api/report/summary');
        $summaryB->assertOk()->assertJsonPath('stats.total_logs', 0)
            ->assertJsonPath('stats.workout_days', 0)
            ->assertJsonPath('stats.latest_weight', null);

        $analyticsB = $this->actingAs($userB, 'sanctum')->getJson('/api/analytics?days=30');
        $analyticsB->assertOk()->assertJsonCount(0, 'logs');
    }

    public function test_feedback_coin_reward_once_per_day_and_subscription_flows(): void
    {
        $user = User::factory()->create(['plan_type' => 'basic']);

        // First feedback awards +10 coins
        $fb1 = $this->actingAs($user, 'sanctum')->postJson('/api/feedback', [
            'category' => 'feature',
            'rating'   => 5,
            'message'  => 'Great nutrition planner app!',
        ]);
        $fb1->assertCreated()->assertJson(['coins_awarded' => 10]);

        // Second feedback same day awards 0 coins
        $fb2 = $this->actingAs($user, 'sanctum')->postJson('/api/feedback', [
            'category' => 'ui',
            'rating'   => 4,
            'message'  => 'Another suggestion on the same day.',
        ]);
        $fb2->assertCreated()->assertJson(['coins_awarded' => 0]);

        // Redeem 2000 coins for free month of Premium
        app(TokenService::class)->award($user, 'bonus_test', 2000);
        $redeem = $this->actingAs($user, 'sanctum')->postJson('/api/tokens/redeem', [
            'type' => 'free',
        ]);
        $redeem->assertOk()->assertJson(['success' => true]);
        $this->assertSame('premium', $user->fresh()->plan_type);

        // Downgrade back to Basic
        $downgrade = $this->actingAs($user, 'sanctum')->postJson('/api/unsubscribe');
        $downgrade->assertOk();
        $this->assertSame('basic', $user->fresh()->plan_type);

        // Payment verify with valid HMAC signature
        config(['services.razorpay.key_secret' => 'test_secret_key']);
        $orderId   = 'order_test_123';
        $paymentId = 'pay_test_456';
        $sig       = hash_hmac('sha256', "{$orderId}|{$paymentId}", 'test_secret_key');

        $this->actingAs($user, 'sanctum')->postJson('/api/payment/verify', [
            'razorpay_order_id'   => $orderId,
            'razorpay_payment_id' => $paymentId,
            'razorpay_signature'  => 'invalid_sig',
        ])->assertStatus(422);

        $this->actingAs($user, 'sanctum')->postJson('/api/payment/verify', [
            'razorpay_order_id'   => $orderId,
            'razorpay_payment_id' => $paymentId,
            'razorpay_signature'  => $sig,
        ])->assertOk();
        $this->assertSame('premium', $user->fresh()->plan_type);
    }

    public function test_log_progress_accepts_ist_today_when_utc_is_previous_day(): void
    {
        $user = User::factory()->create();

        // 19:00 UTC on Dec 4 = 00:30 IST on Dec 5
        \Carbon\Carbon::setTestNow(\Carbon\Carbon::create(2026, 12, 4, 19, 0, 0, 'UTC'));
        try {
            $res = $this->actingAs($user, 'sanctum')->postJson('/api/log-progress', [
                'date' => '2026-12-05',
                'workout_done' => true,
                'notes' => 'Completed: Bodyweight Squats',
            ]);
            $res->assertCreated();

            $tooFuture = $this->actingAs($user, 'sanctum')->postJson('/api/log-progress', [
                'date' => '2026-12-06',
                'workout_done' => true,
            ]);
            $tooFuture->assertStatus(422);
        } finally {
            \Carbon\Carbon::setTestNow();
        }
    }

    public function test_reminder_preferences_and_push_subscription_lifecycle(): void
    {
        $user = User::factory()->create(['plan_type' => 'basic']);

        $prefRes = $this->actingAs($user, 'sanctum')->putJson('/api/reminders/preferences', [
            'meal' => true,
            'hydration' => false,
            'workout' => true,
            'schedule' => [
                'breakfast_time' => '09:00',
                'lunch_time' => '13:30',
                'dinner_time' => '20:30',
                'workout_time' => '17:45',
                'hydration_interval_mins' => 180,
            ],
        ]);
        $prefRes->assertOk()->assertJsonPath('reminder_preferences.meal', true)
            ->assertJsonPath('reminder_preferences.hydration', false)
            ->assertJsonPath('reminder_preferences.workout', true)
            ->assertJsonPath('reminder_preferences.schedule.breakfast_time', '09:00')
            ->assertJsonPath('reminder_preferences.schedule.hydration_interval_mins', 180);

        $subRes = $this->actingAs($user, 'sanctum')->postJson('/api/push/subscribe', [
            'endpoint' => 'https://fcm.googleapis.com/fcm/send/test-endpoint-123',
            'keys' => [
                'p256dh' => 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
                'auth' => 'tBHItJI5svbpez7KI4CCXg',
            ],
        ]);
        $subRes->assertCreated();
        $this->assertDatabaseHas('push_subscriptions', [
            'user_id' => $user->id,
            'endpoint_hash' => hash('sha256', 'https://fcm.googleapis.com/fcm/send/test-endpoint-123'),
        ]);

        $unsubRes = $this->actingAs($user, 'sanctum')->postJson('/api/push/unsubscribe', [
            'endpoint' => 'https://fcm.googleapis.com/fcm/send/test-endpoint-123',
        ]);
        $unsubRes->assertOk();
        $this->assertDatabaseMissing('push_subscriptions', [
            'user_id' => $user->id,
        ]);
    }

    public function test_chatbot_endpoint_responds_with_reply_and_detected_food(): void
    {
        $user = User::factory()->create();

        $mock = \Mockery::mock(\App\Services\NvidiaNimService::class);
        $mock->shouldReceive('generateContent')
            ->once()
            ->andReturn("Great choice! 2 rotis with dal is balanced.\n[FOOD_METRICS: name=2 Roti and Dal, calories=320, protein=11, carbs=52, fat=6, portion=2 rotis + 1 bowl]");
        $this->app->instance(\App\Services\NvidiaNimService::class, $mock);

        $res = $this->actingAs($user, 'sanctum')->postJson('/api/chat', [
            'message' => 'I ate 2 roti and dal',
        ]);

        $res->assertOk()
            ->assertJsonPath('detected_food.name', '2 Roti and Dal')
            ->assertJsonPath('detected_food.calories', 320)
            ->assertJsonPath('remaining_chats', 4);
    }
}
