<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EnvironmentalThreshold extends Model
{
    use HasFactory;

    protected $fillable = [
        'location', 'temp_min', 'temp_max', 'humidity_min',
        'humidity_max', 'water_level_min',
    ];

    protected $casts = [
        'temp_min' => 'decimal:2',
        'temp_max' => 'decimal:2',
        'humidity_min' => 'decimal:2',
        'humidity_max' => 'decimal:2',
        'water_level_min' => 'decimal:2',
    ];
}
