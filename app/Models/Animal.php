<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Animal extends Model
{
    use HasFactory;

    protected $fillable = [
        'tag_id', 'name', 'type', 'breed', 'gender', 'date_of_birth',
        'current_weight', 'status', 'pen_location', 'color', 'photo',
        'qr_code', 'father_id', 'mother_id', 'acquisition_date',
        'acquisition_type', 'purchase_price', 'notes',
    ];

    protected $casts = [
        'date_of_birth' => 'date',
        'acquisition_date' => 'date',
        'current_weight' => 'decimal:2',
        'purchase_price' => 'decimal:2',
    ];

    public function father()
    {
        return $this->belongsTo(Animal::class, 'father_id');
    }

    public function mother()
    {
        return $this->belongsTo(Animal::class, 'mother_id');
    }

    public function offspring()
    {
        return $this->hasMany(Animal::class, 'father_id')
            ->orWhere('mother_id', $this->id);
    }

    public function maleOffspring()
    {
        return $this->hasMany(Animal::class, 'father_id');
    }

    public function femaleOffspring()
    {
        return $this->hasMany(Animal::class, 'mother_id');
    }

    public function vaccinations()
    {
        return $this->hasMany(Vaccination::class);
    }

    public function dewormings()
    {
        return $this->hasMany(Deworming::class);
    }

    public function medicineRecords()
    {
        return $this->hasMany(MedicineRecord::class);
    }

    public function diseaseRecords()
    {
        return $this->hasMany(DiseaseRecord::class);
    }

    public function vetVisits()
    {
        return $this->hasMany(VetVisit::class);
    }

    public function healthAlerts()
    {
        return $this->hasMany(HealthAlert::class);
    }

    public function weightRecords()
    {
        return $this->hasMany(WeightRecord::class)->orderBy('recorded_date');
    }

    public function breedingsAsSire()
    {
        return $this->hasMany(BreedingRecord::class, 'sire_id');
    }

    public function breedingsAsDam()
    {
        return $this->hasMany(BreedingRecord::class, 'dam_id');
    }

    public function feedRecords()
    {
        return $this->hasMany(FeedRecord::class);
    }

    public function mortalityRecord()
    {
        return $this->hasOne(MortalityRecord::class);
    }

    public function incomeRecords()
    {
        return $this->hasMany(IncomeRecord::class);
    }

    public function expenseRecords()
    {
        return $this->hasMany(ExpenseRecord::class);
    }

    public function tasks()
    {
        return $this->hasMany(FarmTask::class);
    }

    public function getAgeAttribute()
    {
        if (!$this->date_of_birth) {
            return null;
        }
        return $this->date_of_birth->diffForHumans(null, true);
    }

    public function getAgeInMonthsAttribute()
    {
        if (!$this->date_of_birth) {
            return null;
        }
        return $this->date_of_birth->diffInMonths(now());
    }

    public function getChildrenAttribute()
    {
        return Animal::where('father_id', $this->id)
            ->orWhere('mother_id', $this->id)
            ->get();
    }
}
