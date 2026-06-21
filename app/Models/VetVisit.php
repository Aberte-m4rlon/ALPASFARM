<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VetVisit extends Model
{
    use HasFactory;

    protected $fillable = [
        'animal_id', 'visit_date', 'vet_name', 'clinic_name', 'reason',
        'diagnosis', 'treatment', 'cost', 'follow_up_date', 'notes',
    ];

    protected $casts = [
        'visit_date' => 'date',
        'follow_up_date' => 'date',
        'cost' => 'decimal:2',
    ];

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }
}
