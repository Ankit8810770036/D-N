<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserBadge extends Model
{
    use HasFactory;

    protected $fillable = ['user_id', 'badge_type', 'earned_at', 'celebrated_at'];

    protected $casts = [
        'earned_at'     => 'datetime',
        'celebrated_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
