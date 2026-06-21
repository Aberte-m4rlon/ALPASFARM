<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BreedingOffspring extends Model
{
    use HasFactory;

    protected $fillable = [
        'breeding_record_id', 'animal_id', 'birth_weight', 'health_at_birth', 'notes',
    ];

    protected $casts = [
        'birth_weight' => 'decimal:2',
    ];

    public function breedingRecord()
    {
        return $this->belongsTo(BreedingRecord::class);
    }

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }
}
