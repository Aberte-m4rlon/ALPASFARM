<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mortality_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->date('date_of_death');
            $table->string('cause_of_death');
            $table->string('age_at_death')->nullable();
            $table->enum('category', ['disease', 'predator', 'accident', 'birth_complication', 'old_age', 'unknown', 'other'])->default('unknown');
            $table->text('symptoms_before_death')->nullable();
            $table->string('diagnosed_by')->nullable();
            $table->boolean('was_under_treatment')->default(false);
            $table->text('prevention_notes')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mortality_records');
    }
};
