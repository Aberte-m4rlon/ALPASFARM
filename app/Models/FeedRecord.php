<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FeedRecord extends Model
{
    use HasFactory;

    protected $fillable = [
        'feed_type_id', 'animal_id', 'pen_group', 'quantity_given',
        'feed_date', 'time_of_day', 'fed_by', 'notes',
    ];

    protected $casts = [
        'quantity_given' => 'decimal:2',
        'feed_date' => 'date',
    ];

    public function feedType()
    {
        return $this->belongsTo(FeedType::class);
    }

    public function animal()
    {
        return $this->belongsTo(Animal::class);
    }

    public function fedByUser()
    {
        return $this->belongsTo(User::class, 'fed_by');
    }
}
