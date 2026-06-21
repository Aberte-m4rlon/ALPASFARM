<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('feed_types', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('unit')->default('kg'); // kg, liters, pieces
            $table->decimal('cost_per_unit', 10, 2)->default(0);
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('feed_inventory', function (Blueprint $table) {
            $table->id();
            $table->foreignId('feed_type_id')->constrained()->cascadeOnDelete();
            $table->decimal('quantity', 10, 2);
            $table->decimal('minimum_stock', 10, 2)->default(0);
            $table->date('expiration_date')->nullable();
            $table->string('batch_number')->nullable();
            $table->string('supplier')->nullable();
            $table->date('purchase_date')->nullable();
            $table->decimal('purchase_cost', 10, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('feed_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('feed_type_id')->constrained()->cascadeOnDelete();
            $table->foreignId('animal_id')->nullable()->constrained()->nullOnDelete();
            $table->string('pen_group')->nullable();
            $table->decimal('quantity_given', 10, 2);
            $table->date('feed_date');
            $table->string('time_of_day')->nullable(); // morning, afternoon, evening
            $table->foreignId('fed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('feed_records');
        Schema::dropIfExists('feed_inventory');
        Schema::dropIfExists('feed_types');
    }
};
