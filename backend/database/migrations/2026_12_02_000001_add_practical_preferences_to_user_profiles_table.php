<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->decimal('target_weight_kg', 5, 2)->nullable()->after('weight_kg');
            $table->string('weekly_pace', 16)->default('0.5')->after('goal');
            $table->unsignedTinyInteger('meals_per_day')->default(4)->after('food_preference');
            $table->string('regional_preference', 32)->default('all')->after('meals_per_day');
            $table->json('disliked_foods')->nullable()->after('allergies');
        });
    }

    public function down(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'target_weight_kg',
                'weekly_pace',
                'meals_per_day',
                'regional_preference',
                'disliked_foods',
            ]);
        });
    }
};
