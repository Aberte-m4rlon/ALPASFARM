<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('income_records', function (Blueprint $table) {
            $table->id();
            $table->enum('category', ['animal_sale', 'milk_sale', 'breeding_fee', 'product_sale', 'other']);
            $table->string('description');
            $table->decimal('amount', 12, 2);
            $table->date('date');
            $table->foreignId('animal_id')->nullable()->constrained()->nullOnDelete();
            $table->string('buyer_name')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('expense_records', function (Blueprint $table) {
            $table->id();
            $table->enum('category', ['feed', 'medicine', 'veterinary', 'equipment', 'labor', 'maintenance', 'utilities', 'transport', 'other']);
            $table->string('description');
            $table->decimal('amount', 12, 2);
            $table->date('date');
            $table->foreignId('animal_id')->nullable()->constrained()->nullOnDelete();
            $table->string('vendor_name')->nullable();
            $table->string('receipt_number')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_records');
        Schema::dropIfExists('income_records');
    }
};
