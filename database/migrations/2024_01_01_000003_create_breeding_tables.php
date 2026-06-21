<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('breeding_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sire_id')->constrained('animals')->cascadeOnDelete();
            $table->foreignId('dam_id')->constrained('animals')->cascadeOnDelete();
            $table->date('mating_date');
            $table->date('expected_birth_date')->nullable();
            $table->date('actual_birth_date')->nullable();
            $table->enum('status', ['mated', 'pregnant', 'delivered', 'failed', 'aborted'])->default('mated');
            $table->integer('offspring_count')->nullable();
            $table->integer('live_births')->nullable();
            $table->integer('stillbirths')->nullable();
            $table->text('complications')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('breeding_offspring', function (Blueprint $table) {
            $table->id();
            $table->foreignId('breeding_record_id')->constrained()->cascadeOnDelete();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->decimal('birth_weight', 8, 2)->nullable();
            $table->enum('health_at_birth', ['healthy', 'weak', 'stillborn'])->default('healthy');
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('breeding_offspring');
        Schema::dropIfExists('breeding_records');
    }
};
