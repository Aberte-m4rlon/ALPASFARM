<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\BreedingRecord;
use App\Models\Deworming;
use App\Models\FeedInventory;
use App\Models\HealthAlert;
use App\Models\InventoryItem;
use App\Models\Vaccination;
use App\Models\WeightRecord;
use Illuminate\Http\Request;

class RecommendationController extends Controller
{
    public function index()
    {
        $recommendations = [];

        // Animals due for vaccination
        $vaccinationsDue = Vaccination::where('next_due_date', '<=', now()->addDays(7))
            ->where('next_due_date', '>=', now())
            ->with('animal')
            ->get();
        if ($vaccinationsDue->count() > 0) {
            $recommendations[] = [
                'type' => 'vaccination',
                'icon' => 'shield',
                'color' => 'red',
                'title' => $vaccinationsDue->count() . ' animal(s) due for vaccination',
                'details' => $vaccinationsDue->map(function ($v) {
                    return "{$v->animal->tag_id} - {$v->vaccine_name} (due {$v->next_due_date->format('M d')})";
                })->toArray(),
            ];
        }

        // Animals due for deworming
        $dewormingsDue = Deworming::where('next_due_date', '<=', now()->addDays(7))
            ->where('next_due_date', '>=', now())
            ->with('animal')
            ->get();
        if ($dewormingsDue->count() > 0) {
            $recommendations[] = [
                'type' => 'deworming',
                'icon' => 'pill',
                'color' => 'orange',
                'title' => $dewormingsDue->count() . ' animal(s) due for deworming',
                'details' => $dewormingsDue->map(function ($d) {
                    return "{$d->animal->tag_id} - due {$d->next_due_date->format('M d')}";
                })->toArray(),
            ];
        }

        // Animals ready for breeding
        $breedingReady = Animal::where('status', 'alive')
            ->where('gender', 'female')
            ->whereDoesntHave('breedingsAsDam', function ($q) {
                $q->where('status', 'pregnant');
            })
            ->where(function ($q) {
                $q->whereNotNull('date_of_birth')
                  ->where('date_of_birth', '<=', now()->subMonths(8));
            })
            ->get();
        if ($breedingReady->count() > 0) {
            $recommendations[] = [
                'type' => 'breeding',
                'icon' => 'heart',
                'color' => 'pink',
                'title' => $breedingReady->count() . ' animal(s) ready for breeding',
                'details' => $breedingReady->map(function ($a) {
                    return "{$a->tag_id} - {$a->type} ({$a->age})";
                })->toArray(),
            ];
        }

        // Animals ready for sale (by weight)
        $readyForSale = Animal::where('status', 'alive')
            ->where('current_weight', '>=', 30)
            ->get();
        if ($readyForSale->count() > 0) {
            $recommendations[] = [
                'type' => 'sale',
                'icon' => 'dollar',
                'color' => 'green',
                'title' => $readyForSale->count() . ' animal(s) at market-ready weight',
                'details' => $readyForSale->map(function ($a) {
                    return "{$a->tag_id} - {$a->current_weight}kg ({$a->type})";
                })->toArray(),
            ];
        }

        // Low stock feed warnings
        $lowStockFeed = FeedInventory::whereColumn('quantity', '<=', 'minimum_stock')
            ->with('feedType')
            ->get();
        if ($lowStockFeed->count() > 0) {
            $recommendations[] = [
                'type' => 'feed_stock',
                'icon' => 'box',
                'color' => 'yellow',
                'title' => 'Feed inventory below threshold',
                'details' => $lowStockFeed->map(function ($f) {
                    return "{$f->feedType->name} - {$f->quantity} {$f->feedType->unit} remaining";
                })->toArray(),
            ];
        }

        // Low stock inventory items
        $lowStockItems = InventoryItem::whereColumn('quantity', '<=', 'minimum_stock')->get();
        if ($lowStockItems->count() > 0) {
            $recommendations[] = [
                'type' => 'inventory_stock',
                'icon' => 'alert',
                'color' => 'red',
                'title' => $lowStockItems->count() . ' inventory item(s) low on stock',
                'details' => $lowStockItems->map(function ($i) {
                    return "{$i->name} - {$i->quantity} {$i->unit} remaining";
                })->toArray(),
            ];
        }

        // Expiring inventory
        $expiringItems = InventoryItem::where('expiration_date', '<=', now()->addDays(30))
            ->where('expiration_date', '>=', now())
            ->get();
        if ($expiringItems->count() > 0) {
            $recommendations[] = [
                'type' => 'expiring',
                'icon' => 'clock',
                'color' => 'orange',
                'title' => $expiringItems->count() . ' item(s) expiring soon',
                'details' => $expiringItems->map(function ($i) {
                    return "{$i->name} expires on {$i->expiration_date->format('M d, Y')}";
                })->toArray(),
            ];
        }

        // Pregnant animals approaching due date
        $nearingBirth = BreedingRecord::where('status', 'pregnant')
            ->where('expected_birth_date', '<=', now()->addDays(14))
            ->where('expected_birth_date', '>=', now())
            ->with('dam')
            ->get();
        if ($nearingBirth->count() > 0) {
            $recommendations[] = [
                'type' => 'pregnancy',
                'icon' => 'baby',
                'color' => 'blue',
                'title' => $nearingBirth->count() . ' animal(s) nearing birth',
                'details' => $nearingBirth->map(function ($b) {
                    return "{$b->dam->tag_id} - expected {$b->expected_birth_date->format('M d')}";
                })->toArray(),
            ];
        }

        // Underweight animals
        $underweight = Animal::where('status', 'alive')
            ->whereNotNull('current_weight')
            ->whereNotNull('date_of_birth')
            ->get()
            ->filter(function ($animal) {
                $ageMonths = $animal->age_in_months;
                if ($ageMonths === null) return false;
                $expectedMinWeight = $ageMonths * 2; // rough heuristic
                return $animal->current_weight < $expectedMinWeight && $ageMonths > 2;
            });
        if ($underweight->count() > 0) {
            $recommendations[] = [
                'type' => 'underweight',
                'icon' => 'scale',
                'color' => 'red',
                'title' => $underweight->count() . ' potentially underweight animal(s)',
                'details' => $underweight->map(function ($a) {
                    return "{$a->tag_id} - {$a->current_weight}kg ({$a->age_in_months} months old)";
                })->values()->toArray(),
            ];
        }

        return view('recommendations.index', compact('recommendations'));
    }
}
