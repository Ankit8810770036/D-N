<?php

namespace App\Services;

use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

class WebPushService
{
    public function isConfigured(): bool
    {
        $publicKey = (string) config('services.webpush.public_key', '');
        $privateKey = (string) config('services.webpush.private_key', '');
        return $publicKey !== '' && $privateKey !== '';
    }

    /**
     * Send a Web Push notification to all active subscriptions of a user.
     * Automatically removes expired (404/410) subscriptions.
     *
     * @return array{sent:int, failed:int, expired:int}
     */
    public function sendToUser(User $user, array $payload): array
    {
        $stats = ['sent' => 0, 'failed' => 0, 'expired' => 0];

        if (!$this->isConfigured()) {
            return $stats;
        }

        $subscriptions = $user->pushSubscriptions()->get();
        if ($subscriptions->isEmpty()) {
            return $stats;
        }

        $auth = [
            'VAPID' => [
                'subject' => (string) config('services.webpush.subject', 'mailto:support@metrivita.in'),
                'publicKey' => (string) config('services.webpush.public_key'),
                'privateKey' => (string) config('services.webpush.private_key'),
            ],
        ];

        $webPush = new WebPush($auth);
        $webPush->setReuseVAPIDHeaders(true);
        $encodedPayload = json_encode($payload, JSON_UNESCAPED_UNICODE);

        $byEndpoint = [];
        foreach ($subscriptions as $sub) {
            $byEndpoint[$sub->endpoint] = $sub;
            $webPush->queueNotification(
                Subscription::create([
                    'endpoint' => $sub->endpoint,
                    'publicKey' => $sub->p256dh,
                    'authToken' => $sub->auth,
                    'contentEncoding' => $sub->content_encoding ?: 'aes128gcm',
                ]),
                $encodedPayload
            );
        }

        foreach ($webPush->flush() as $report) {
            $endpoint = $report->getRequest()->getUri()->__toString();
            if ($report->isSuccess()) {
                $stats['sent']++;
                continue;
            }

            if ($report->isSubscriptionExpired()) {
                $stats['expired']++;
                if (isset($byEndpoint[$endpoint])) {
                    $byEndpoint[$endpoint]->delete();
                } else {
                    PushSubscription::where('endpoint_hash', hash('sha256', $endpoint))->delete();
                }
                continue;
            }

            $stats['failed']++;
            Log::warning('WebPush delivery failed', [
                'user_id' => $user->id,
                'reason' => $report->getReason(),
            ]);
        }

        return $stats;
    }
}
