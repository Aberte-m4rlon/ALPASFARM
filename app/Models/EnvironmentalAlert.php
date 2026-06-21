<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EnvironmentalAlert extends Model
{
    use HasFactory;

    protected $fillable = [
        'sensor_id', 'location', 'type', 'condition', 'value',
        'threshold', 'is_resolved', 'resolved_at', 'notes',
    ];

    protected $casts = [
        'value' => 'decimal:2',
        'threshold' => 'decimal:2',
        'is_resolved' => 'boolean',
        'resolved_at' => 'datetime',
    ];
}
