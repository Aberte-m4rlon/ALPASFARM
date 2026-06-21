<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EnvironmentalReading extends Model
{
    use HasFactory;

    protected $fillable = [
        'sensor_id', 'location', 'temperature', 'humidity',
        'water_level', 'ammonia_level', 'recorded_at',
    ];

    protected $casts = [
        'temperature' => 'decimal:2',
        'humidity' => 'decimal:2',
        'water_level' => 'decimal:2',
        'ammonia_level' => 'decimal:2',
        'recorded_at' => 'datetime',
    ];
}
