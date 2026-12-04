<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserProfile extends Model
{
    protected $fillable = [
        'user_id', 'age', 'gender', 'height_cm', 'weight_kg', 'target_weight_kg', 'waist_cm',
        'goal', 'weekly_pace', 'activity_level', 'sleep_hours', 'diseases', 'allergies', 'disliked_foods',
        'food_preference', 'meals_per_day', 'regional_preference', 'reminder_preferences', 'reminder_state',
        'bmi', 'bmr', 'tdee', 'calories_target',
    ];

    protected $casts = [
        'diseases' => 'array',
        'allergies' => 'array',
        'disliked_foods' => 'array',
        'reminder_preferences' => 'array',
        'reminder_state' => 'array',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
