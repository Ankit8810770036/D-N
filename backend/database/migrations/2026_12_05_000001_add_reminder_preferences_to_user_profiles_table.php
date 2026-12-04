<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            if (!Schema::hasColumn('user_profiles', 'reminder_preferences')) {
                $table->json('reminder_preferences')->nullable()->after('regional_preference');
            }
            if (!Schema::hasColumn('user_profiles', 'reminder_state')) {
                $table->json('reminder_state')->nullable()->after('reminder_preferences');
            }
        });
    }

    public function down(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $cols = array_filter(
                ['reminder_preferences', 'reminder_state'],
                fn ($col) => Schema::hasColumn('user_profiles', $col)
            );
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
