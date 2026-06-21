<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('environmental_readings', function (Blueprint $table) {
            $table->id();
            $table->string('sensor_id');
            $table->string('location'); // barn name or pen
            $table->decimal('temperature', 5, 2)->nullable();
            $table->decimal('humidity', 5, 2)->nullable();
            $table->decimal('water_level', 5, 2)->nullable();
            $table->decimal('ammonia_level', 5, 2)->nullable();
            $table->dateTime('recorded_at');
            $table->timestamps();
        });

        Schema::create('environmental_alerts', function (Blueprint $table) {
            $table->id();
            $table->string('sensor_id');
            $table->string('location');
            $table->enum('type', ['temperature', 'humidity', 'water_level', 'ammonia']);
            $table->string('condition'); // above_threshold, below_threshold
            $table->decimal('value', 5, 2);
            $table->decimal('threshold', 5, 2);
            $table->boolean('is_resolved')->default(false);
            $table->dateTime('resolved_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('environmental_thresholds', function (Blueprint $table) {
            $table->id();
            $table->string('location');
            $table->decimal('temp_min', 5, 2)->default(15);
            $table->decimal('temp_max', 5, 2)->default(35);
            $table->decimal('humidity_min', 5, 2)->default(30);
            $table->decimal('humidity_max', 5, 2)->default(80);
            $table->decimal('water_level_min', 5, 2)->default(10);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('environmental_thresholds');
        Schema::dropIfExists('environmental_alerts');
        Schema::dropIfExists('environmental_readings');
    }
};
