<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class MortalityRecord extends Model
{
    use HasFactory;

    protected $fillable = [
        'animal_id', 'date_of_death', 'cause_of_death', 'age_at_death',
        'category', 'symptoms_before_death', 'diagnosed_by',
        'was_under_treatment', 'prevention_notes', 'notes',
    ];

    protected $casts = [
        'date_of_death' => 'date',
        'was_under_treatment' => 'boolean',
    ];

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }
}
