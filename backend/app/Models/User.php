<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements MustVerifyEmail
{
    use HasFactory, Notifiable, HasApiTokens;

    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'plan_type',
        'profile_photo_path',
        'subscription_id',
        'subscribed_at',
        'subscription_expires_at',
    ];

    protected $appends = [
        'profile_photo_url',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at'        => 'datetime',
            'password'                 => 'hashed',
            'subscribed_at'            => 'datetime',
            'subscription_expires_at'  => 'datetime',
        ];
    }

    // Relationships
    public function profile()
    {
        return $this->hasOne(UserProfile::class);
    }

    public function mealPlans()
    {
        return $this->hasMany(MealPlan::class);
    }

    public function progressLogs()
    {
        return $this->hasMany(ProgressLog::class);
    }

    public function dietNotifications()
    {
        return $this->hasMany(DietNotification::class);
    }

    public function pushSubscriptions()
    {
        return $this->hasMany(PushSubscription::class);
    }

    // Helpers
    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function recipes()
    {
        return $this->hasMany(Recipe::class);
    }

    public function isPremium(): bool
    {
        // Admins always have full access
        if ($this->isAdmin()) return true;

        // Must be on the premium plan
        if ($this->plan_type !== 'premium') return false;

        // If an expiry date is set, check it has not passed
        if ($this->subscription_expires_at && $this->subscription_expires_at->isPast()) {
            return false;
        }

        return true;
    }

    public function getCurrentStreak(): int
    {
        return app(\App\Services\AchievementService::class)->calculateStreak($this);
    }

    public function getLongestStreak(): int
    {
        return app(\App\Services\AchievementService::class)->calculateLongestStreak($this);
    }

    public function getProfilePhotoUrlAttribute(): string
    {
        if ($this->profile_photo_path) {
            // Return immediately if it's already an absolute URL or data URI
            if (str_starts_with($this->profile_photo_path, 'http://') || str_starts_with($this->profile_photo_path, 'https://') || str_starts_with($this->profile_photo_path, 'data:image')) {
                return $this->profile_photo_path;
            }

            $url = Storage::disk('public')->url($this->profile_photo_path);
            if (!str_starts_with($url, 'http://') && !str_starts_with($url, 'https://')) {
                $appUrl = rtrim(config('app.url') ?: (app()->runningInConsole() ? 'http://localhost:8000' : (request()?->root() ?: 'http://localhost:8000')), '/');
                return $appUrl . '/' . ltrim($url, '/');
            }
            return $url;
        }

        // High-resolution UI avatar fallback with brand colors
        return 'https://ui-avatars.com/api/?name=' . urlencode($this->name ?: 'User')
            . '&color=ffffff&background=059669&bold=true&size=128';
    }
}
