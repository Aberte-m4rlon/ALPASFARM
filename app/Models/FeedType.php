<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FeedType extends Model
{
    use HasFactory;

    protected $fillable = [
        'name', 'unit', 'cost_per_unit', 'description',
    ];

    protected $casts = [
        'cost_per_unit' => 'decimal:2',
    ];

    public function inventory()
    {
        return $this->hasMany(FeedInventory::class);
    }

    public function feedRecords()
    {
        return $this->hasMany(FeedRecord::class);
    }
}
