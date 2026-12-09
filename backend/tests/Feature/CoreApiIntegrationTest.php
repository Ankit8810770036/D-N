<?php

namespace Tests\Feature;

use App\Models\Food;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CoreApiIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function seedMinimalFoods(): void
    {
        $slots = [
            ['name' => 'Oats Upma', 'category' => 'grains', 'calories' => 280, 'protein' => 9, 'carbs' => 45, 'fat' => 6, 'fiber' => 5],
            ['name' => 'Moong Dal Chilla', 'category' => 'legumes', 'calories' => 240, 'protein' => 14, 'carbs' => 30, 'fat' => 6, 'fiber' => 6],
            ['name' => 'Paneer Bhurji', 'category' => 'dairy', 'calories' => 320, 'protein' => 18, 'carbs' => 10, 'fat' => 22, 'fiber' => 2],
            ['name' => 'Dal Tadka', 'category' => 'legumes', 'calories' => 260, 'protein' => 13, 'carbs' => 36, 'fat' => 7, 'fiber' => 7],
            ['name' => 'Jowar Roti', 'category' => 'grains', 'calories' => 160, 'protein' => 5, 'carbs' => 32, 'fat' => 2, 'fiber' => 4],
            ['name' => 'Roasted Makhana', 'category' => 'nuts', 'calories' => 140, 'protein' => 4, 'carbs' => 24, 'fat' => 3, 'fiber' => 3],
            ['name' => 'Palak Paneer', 'category' => 'vegetables', 'calories' => 310, 'protein' => 16, 'carbs' => 12, 'fat' => 22, 'fiber' => 5],
            ['name' => 'Brown Rice Khichdi', 'category' => 'grains', 'calories' => 290, 'protein' => 11, 'carbs' => 48, 'fat' => 5, 'fiber' => 6],
        ];

        foreach ($slots as $item) {
            Food::create(array_merge($item, [
                'serving_size' => 150,
                'serving_unit' => 'g',
                'vitamins' => ['iron_mg' => 2.5, 'calcium_mg' => 120, 'vitamin_b12_mcg' => 0.5],
                'is_veg' => true,
                'is_vegan' => false,
                'is_jain' => true,
            ]));
        }
    }

    public function test_health_check_endpoint_returns_ok(): void
    {
        $response = $this->getJson('/api/health-check');
        $response->assertStatus(200)
            ->assertJsonStructure(['status']);
    }

    public function test_user_can_register_login_and_fetch_me(): void
    {
        $register = $this->postJson('/api/register', [
            'name' => 'Test User',
            'email' => 'testuser@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ]);

        $register->assertStatus(201)
            ->assertJsonStructure(['token', 'user' => ['id', 'name', 'email']]);

        $login = $this->postJson('/api/login', [
            'email' => 'testuser@example.com',
            'password' => 'Password123!',
        ]);

        $login->assertStatus(200)
            ->assertJsonStructure(['token']);

        $token = $login->json('token');

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/me')
            ->assertStatus(200)
            ->assertJsonPath('email', 'testuser@example.com');
    }

    public function test_authenticated_user_can_update_profile_generate_plan_and_log_progress(): void
    {
        $this->seedMinimalFoods();

        $user = User::factory()->create([
            'email' => 'planner@example.com',
            'password' => bcrypt('Password123!'),
        ]);

        $this->actingAs($user, 'sanctum');

        $profileRes = $this->putJson('/api/profile/update', [
            'age' => 26,
            'gender' => 'male',
            'height_cm' => 175,
            'weight_kg' => 70,
            'waist_cm' => 82,
            'sleep_hours' => 7.5,
            'goal' => 'maintain',
            'food_preference' => 'veg',
            'activity_level' => 'moderate',
            'diseases' => [],
            'allergies' => [],
        ]);
        $profileRes->assertStatus(200);
        $user->refresh();

        $today = now()->toDateString();

        $planRes = $this->postJson('/api/generate-plan', ['date' => $today]);
        $planRes->assertStatus(200);

        $getPlanRes = $this->getJson("/api/meal-plan?date={$today}");
        $getPlanRes->assertStatus(200);

        $firstItemId = $getPlanRes->json('items.0.id');
        if ($firstItemId) {
            $this->putJson("/api/meal-item/{$firstItemId}/consume")->assertStatus(200);
        }

        $groceryRes = $this->getJson("/api/grocery-list?date={$today}");
        $groceryRes->assertStatus(200);

        $this->getJson('/api/foods')->assertStatus(200);
        $this->getJson('/api/recipes')->assertStatus(200);

        $progressRes = $this->postJson('/api/log-progress', [
            'date' => $today,
            'weight' => 70.0,
            'calories_consumed' => 1900,
            'water_intake_liters' => 2.5,
            'steps' => 8000,
            'sleep_hours' => 7.5,
            'workout_done' => true,
        ]);
        $progressRes->assertStatus(201);

        $this->getJson('/api/analytics')->assertStatus(200);
        $this->getJson('/api/tokens')->assertStatus(200);

        $this->postJson('/api/change-password', [
            'current_password' => 'WrongPass123!',
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertStatus(422);

        $this->postJson('/api/change-password', [
            'current_password' => 'Password123!',
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertStatus(200);
    }

    public function test_kitchen_finder_and_feedback_endpoints(): void
    {
        $this->seedMinimalFoods();

        $user = User::factory()->create();
        $this->actingAs($user, 'sanctum');

        $kitchenRes = $this->postJson('/api/kitchen-finder', [
            'ingredients' => ['paneer', 'palak', 'dal'],
            'meal_type' => 'any',
        ]);
        $kitchenRes->assertStatus(200);

        $feedbackRes = $this->postJson('/api/feedback', [
            'category' => 'general',
            'rating' => 5,
            'title' => 'Great meal planner',
            'message' => 'Everything works smoothly.',
        ]);
        $feedbackRes->assertStatus(201);
    }

    public function test_forgot_password_sends_reset_link_via_emailjs_and_resets_password(): void
    {
        config([
            'services.emailjs.service_id'  => 'service_test123',
            'services.emailjs.template_id' => 'template_test123',
            'services.emailjs.public_key'  => 'public_test123',
            'services.emailjs.private_key' => 'private_test123',
            'app.frontend_url'             => 'https://metrivita.example.com',
        ]);

        $user = User::factory()->create([
            'email' => 'reset@example.com',
            'password' => \Illuminate\Support\Facades\Hash::make('OldPassword123!'),
        ]);

        $capturedResetLink = null;
        \Illuminate\Support\Facades\Http::fake([
            'https://api.emailjs.com/api/v1.0/email/send' => function ($request) use (&$capturedResetLink) {
                $data = $request->data();
                $capturedResetLink = $data['template_params']['reset_link'] ?? null;
                return \Illuminate\Support\Facades\Http::response('OK', 200);
            },
        ]);

        // Unknown email returns generic 200 without calling EmailJS
        $this->postJson('/api/forgot-password', ['email' => 'missing@example.com'])
            ->assertStatus(200);
        \Illuminate\Support\Facades\Http::assertNothingSent();

        // Known user triggers EmailJS with reset_link
        $this->postJson('/api/forgot-password', ['email' => 'reset@example.com'])
            ->assertStatus(200);

        $this->assertNotNull($capturedResetLink);
        $this->assertStringStartsWith('https://metrivita.example.com/reset-password?', $capturedResetLink);

        parse_str((string) parse_url($capturedResetLink, PHP_URL_QUERY), $query);
        $this->assertArrayHasKey('token', $query);
        $this->assertSame('reset@example.com', $query['email']);

        // Reset password using the token from EmailJS link
        $this->postJson('/api/reset-password', [
            'token'                 => $query['token'],
            'email'                 => 'reset@example.com',
            'password'              => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertStatus(200);

        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('NewPassword123!', $user->fresh()->password));
    }
}
