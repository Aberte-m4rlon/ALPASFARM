<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FarmTask extends Model
{
    use HasFactory;

    protected $fillable = [
        'title', 'description', 'category', 'priority', 'status',
        'assigned_to', 'created_by', 'animal_id', 'pen_location',
        'due_date', 'due_time', 'completed_at', 'is_recurring',
        'recurrence_pattern', 'notes',
    ];

    protected $casts = [
        'due_date' => 'date',
        'completed_at' => 'datetime',
        'is_recurring' => 'boolean',
    ];

    public function assignedUser()
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function createdByUser()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }
}
