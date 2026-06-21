<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FeedInventory extends Model
{
    use HasFactory;

    protected $table = 'feed_inventory';

    protected $fillable = [
        'feed_type_id', 'quantity', 'minimum_stock', 'expiration_date',
        'batch_number', 'supplier', 'purchase_date', 'purchase_cost',
    ];

    protected $casts = [
        'quantity' => 'decimal:2',
        'minimum_stock' => 'decimal:2',
        'expiration_date' => 'date',
        'purchase_date' => 'date',
        'purchase_cost' => 'decimal:2',
    ];

    public function feedType()
    {
        return $this->belongsTo(FeedType::class);
    }
}
