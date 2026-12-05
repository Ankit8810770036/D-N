<?php

namespace App\Jobs;

use App\Models\User;
use App\Services\WebPushService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class SendPushNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 2;
    public int $timeout = 30;

    public function __construct(
        public int $userId,
        public array $payload
    ) {
        $this->onQueue('metrivita-queue');
    }

    public function handle(WebPushService $webPush): void
    {
        if (!$webPush->isConfigured()) {
            return;
        }

        $user = User::find($this->userId);
        if (!$user) {
            return;
        }

        $webPush->sendToUser($user, $this->payload);
    }
}
