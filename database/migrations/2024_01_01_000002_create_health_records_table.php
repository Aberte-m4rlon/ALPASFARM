<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Vaccination schedules & records
        Schema::create('vaccinations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->string('vaccine_name');
            $table->date('date_administered');
            $table->date('next_due_date')->nullable();
            $table->string('administered_by')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // Deworming schedules & records
        Schema::create('dewormings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->string('product_name');
            $table->date('date_administered');
            $table->date('next_due_date')->nullable();
            $table->string('dosage')->nullable();
            $table->string('administered_by')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // Medicine records
        Schema::create('medicine_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->string('medicine_name');
            $table->string('dosage')->nullable();
            $table->string('route')->nullable(); // oral, injection, topical
            $table->date('start_date');
            $table->date('end_date')->nullable();
            $table->string('prescribed_by')->nullable();
            $table->text('reason')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // Disease history
        Schema::create('disease_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->string('disease_name');
            $table->date('date_diagnosed');
            $table->date('date_recovered')->nullable();
            $table->enum('severity', ['mild', 'moderate', 'severe', 'critical'])->default('mild');
            $table->string('treatment')->nullable();
            $table->enum('outcome', ['recovered', 'ongoing', 'chronic', 'fatal'])->default('ongoing');
            $table->text('symptoms')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // Vet visit records
        Schema::create('vet_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained()->cascadeOnDelete();
            $table->date('visit_date');
            $table->string('vet_name')->nullable();
            $table->string('clinic_name')->nullable();
            $table->string('reason');
            $table->text('diagnosis')->nullable();
            $table->text('treatment')->nullable();
            $table->decimal('cost', 10, 2)->nullable();
            $table->date('follow_up_date')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // Health alerts
        Schema::create('health_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->nullable()->constrained()->cascadeOnDelete();
            $table->enum('type', ['vaccination', 'deworming', 'vet_visit', 'medicine', 'disease', 'weight', 'general']);
            $table->string('title');
            $table->text('message');
            $table->date('due_date')->nullable();
            $table->enum('priority', ['low', 'medium', 'high', 'critical'])->default('medium');
            $table->boolean('is_read')->default(false);
            $table->boolean('is_dismissed')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('health_alerts');
        Schema::dropIfExists('vet_visits');
        Schema::dropIfExists('disease_records');
        Schema::dropIfExists('medicine_records');
        Schema::dropIfExists('dewormings');
        Schema::dropIfExists('vaccinations');
    }
};
