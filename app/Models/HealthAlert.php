<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class HealthAlert extends Model
{
    use HasFactory;

    protected $fillable = [
        'animal_id', 'type', 'title', 'message', 'due_date',
        'priority', 'is_read', 'is_dismissed',
    ];

    protected $casts = [
        'due_date' => 'date',
        'is_read' => 'boolean',
        'is_dismissed' => 'boolean',
    ];

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }
}
