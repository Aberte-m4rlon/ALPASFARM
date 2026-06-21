<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('animals', function (Blueprint $table) {
            $table->id();
            $table->string('tag_id')->unique(); // e.g., G-102, S-205
            $table->string('name')->nullable();
            $table->enum('type', ['goat', 'sheep', 'cattle', 'pig', 'chicken', 'other']);
            $table->string('breed')->nullable();
            $table->enum('gender', ['male', 'female']);
            $table->date('date_of_birth')->nullable();
            $table->decimal('current_weight', 8, 2)->nullable();
            $table->enum('status', ['alive', 'sold', 'deceased', 'transferred'])->default('alive');
            $table->string('pen_location')->nullable();
            $table->string('color')->nullable();
            $table->string('photo')->nullable();
            $table->string('qr_code')->nullable();
            $table->foreignId('father_id')->nullable()->constrained('animals')->nullOnDelete();
            $table->foreignId('mother_id')->nullable()->constrained('animals')->nullOnDelete();
            $table->date('acquisition_date')->nullable();
            $table->enum('acquisition_type', ['born', 'purchased', 'donated', 'transferred'])->default('born');
            $table->decimal('purchase_price', 10, 2)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('animals');
    }
};
