<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DiseaseRecord extends Model
{
    use HasFactory;

    protected $fillable = [
        'animal_id', 'disease_name', 'date_diagnosed', 'date_recovered',
        'severity', 'treatment', 'outcome', 'symptoms', 'notes',
    ];

    protected $casts = [
        'date_diagnosed' => 'date',
        'date_recovered' => 'date',
    ];

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }
}
