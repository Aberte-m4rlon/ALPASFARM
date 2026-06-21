<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BreedingRecord extends Model
{
    use HasFactory;

    protected $fillable = [
        'sire_id', 'dam_id', 'mating_date', 'expected_birth_date',
        'actual_birth_date', 'status', 'offspring_count', 'live_births',
        'stillbirths', 'complications', 'notes',
    ];

    protected $casts = [
        'mating_date' => 'date',
        'expected_birth_date' => 'date',
        'actual_birth_date' => 'date',
    ];

    public function sire()
    {
        return $this->belongsTo(Animal::class, 'sire_id');
    }

    public function dam()
    {
        return $this->belongsTo(Animal::class, 'dam_id');
    }

    public function offspring()
    {
        return $this->hasMany(BreedingOffspring::class);
    }

    public function getSuccessRateAttribute()
    {
        if (!$this->offspring_count) {
            return 0;
        }
        return round(($this->live_births / $this->offspring_count) * 100, 1);
    }
}
