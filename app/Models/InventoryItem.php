<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class InventoryItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'name', 'category', 'quantity', 'unit', 'minimum_stock',
        'expiration_date', 'batch_number', 'supplier', 'cost_per_unit',
        'storage_location', 'notes',
    ];

    protected $casts = [
        'quantity' => 'decimal:2',
        'minimum_stock' => 'decimal:2',
        'expiration_date' => 'date',
        'cost_per_unit' => 'decimal:2',
    ];

    public function isLowStock(): bool
    {
        return $this->quantity <= $this->minimum_stock;
    }

    public function isExpiringSoon(int $days = 30): bool
    {
        if (!$this->expiration_date) {
            return false;
        }
        return $this->expiration_date->diffInDays(now()) <= $days && $this->expiration_date->isFuture();
    }

    public function isExpired(): bool
    {
        if (!$this->expiration_date) {
            return false;
        }
        return $this->expiration_date->isPast();
    }
}
