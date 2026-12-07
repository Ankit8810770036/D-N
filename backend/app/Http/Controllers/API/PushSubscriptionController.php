<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\PushSubscription;
use App\Services\WebPushService;
use Illuminate\Http\Request;

class PushSubscriptionController extends Controller
{
    public function publicKey()
    {
        return response()->json([
            'public_key' => (string) config('services.webpush.public_key', ''),
            'configured' => app(WebPushService::class)->isConfigured(),
        ]);
    }

    public function updatePreferences(Request $request)
    {
        if (is_array($request->input('schedule'))) {
            $rawSchedule = $request->input('schedule');
            foreach (['breakfast_time', 'lunch_time', 'dinner_time', 'workout_time'] as $field) {
                if (!empty($rawSchedule[$field]) && is_string($rawSchedule[$field])) {
                    $rawSchedule[$field] = substr(trim($rawSchedule[$field]), 0, 5);
                }
            }
            $request->merge(['schedule' => $rawSchedule]);
        }

        $validated = $request->validate([
            'meal' => 'required|boolean',
            'hydration' => 'required|boolean',
            'workout' => 'required|boolean',
            'schedule' => 'nullable|array',
            'schedule.breakfast_time' => ['nullable', 'date_format:H:i'],
            'schedule.lunch_time' => ['nullable', 'date_format:H:i'],
            'schedule.dinner_time' => ['nullable', 'date_format:H:i'],
            'schedule.workout_time' => ['nullable', 'date_format:H:i'],
            'schedule.hydration_interval_mins' => 'nullable|integer|in:60,120,180,240',
        ]);

        $user = $request->user();
        $profile = $user->profile()->firstOrCreate(['user_id' => $user->id]);
        $existingSchedule = $profile->reminder_preferences['schedule'] ?? [];
        $incomingSchedule = $validated['schedule'] ?? [];

        $schedule = [
            'breakfast_time' => $incomingSchedule['breakfast_time'] ?? $existingSchedule['breakfast_time'] ?? '08:30',
            'lunch_time' => $incomingSchedule['lunch_time'] ?? $existingSchedule['lunch_time'] ?? '13:00',
            'dinner_time' => $incomingSchedule['dinner_time'] ?? $existingSchedule['dinner_time'] ?? '20:00',
            'workout_time' => $incomingSchedule['workout_time'] ?? $existingSchedule['workout_time'] ?? '18:00',
            'hydration_interval_mins' => (int) ($incomingSchedule['hydration_interval_mins'] ?? $existingSchedule['hydration_interval_mins'] ?? 120),
        ];

        $updateData = [
            'reminder_preferences' => [
                'meal' => (bool) $validated['meal'],
                'hydration' => (bool) $validated['hydration'],
                'workout' => (bool) $validated['workout'],
                'schedule' => $schedule,
            ],
        ];

        // Clear daily deduplication state when custom schedule times are updated so new times can fire today
        if (!empty($incomingSchedule)) {
            $updateData['reminder_state'] = null;
        }

        $profile->update($updateData);

        return response()->json([
            'message' => 'Reminder preferences saved.',
            'reminder_preferences' => $profile->reminder_preferences,
        ]);
    }

    public function subscribe(Request $request)
    {
        $validated = $request->validate([
            'endpoint' => 'required|url|max:2048',
            'keys.p256dh' => 'required|string|max:512',
            'keys.auth' => 'required|string|max:255',
            'contentEncoding' => 'nullable|string|in:aes128gcm,aesgcm',
        ]);

        $user = $request->user();
        $endpoint = $validated['endpoint'];
        $endpointHash = hash('sha256', $endpoint);

        // Cap stored device subscriptions per user at 10 (prune oldest if needed)
        $existingCount = PushSubscription::where('user_id', $user->id)
            ->where('endpoint_hash', '!=', $endpointHash)
            ->count();
        if ($existingCount >= 10) {
            PushSubscription::where('user_id', $user->id)
                ->orderBy('updated_at', 'asc')
                ->limit($existingCount - 9)
                ->delete();
        }

        $subscription = PushSubscription::updateOrCreate(
            ['endpoint_hash' => $endpointHash],
            [
                'user_id' => $user->id,
                'endpoint' => $endpoint,
                'p256dh' => $validated['keys']['p256dh'],
                'auth' => $validated['keys']['auth'],
                'content_encoding' => $validated['contentEncoding'] ?? 'aes128gcm',
                'user_agent' => substr((string) $request->userAgent(), 0, 255),
            ]
        );

        return response()->json([
            'message' => 'Push notifications enabled for this device.',
            'subscription_id' => $subscription->id,
        ], 201);
    }

    public function unsubscribe(Request $request)
    {
        $validated = $request->validate([
            'endpoint' => 'nullable|string|max:2048',
        ]);

        $user = $request->user();

        if (!empty($validated['endpoint'])) {
            PushSubscription::where('user_id', $user->id)
                ->where('endpoint_hash', hash('sha256', $validated['endpoint']))
                ->delete();
        } else {
            PushSubscription::where('user_id', $user->id)->delete();
        }

        return response()->json([
            'message' => 'Push notifications disabled.',
        ]);
    }

    public function sendTest(Request $request, WebPushService $webPush)
    {
        if (!$webPush->isConfigured()) {
            return response()->json([
                'message' => 'Web Push VAPID keys are not configured on the server yet.',
            ], 503);
        }

        $user = $request->user();
        if ($user->pushSubscriptions()->count() === 0) {
            return response()->json([
                'message' => 'No active push subscription found for this device. Enable a reminder first.',
            ], 422);
        }

        $result = $webPush->sendToUser($user, [
            'title' => '🔔 MetriVita Reminders Active',
            'body' => 'You will now receive Meal, Hydration, and Workout nudges right on this device.',
            'icon' => '/icons/notif-test.svg',
            'url' => '/profile',
            'tag' => 'metrivita-test-reminder',
        ]);

        if ($result['sent'] === 0) {
            return response()->json([
                'message' => 'Push delivery failed or subscription expired. Please toggle a reminder off and on again.',
                'stats' => $result,
            ], 422);
        }

        return response()->json([
            'message' => 'Test push notification sent!',
            'stats' => $result,
        ]);
    }
}
