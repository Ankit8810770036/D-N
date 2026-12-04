<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('user_badges', function (Blueprint $table) {
            $table->timestamp('celebrated_at')->nullable()->after('earned_at');
        });

        // Mark already-earned badges as celebrated so they don't replay on next login
        DB::table('user_badges')
            ->whereNull('celebrated_at')
            ->update(['celebrated_at' => DB::raw('earned_at')]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('user_badges', function (Blueprint $table) {
            $table->dropColumn('celebrated_at');
        });
    }
};
