<?php

use App\Http\Controllers\AnimalController;
use App\Http\Controllers\BreedingController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EnvironmentalController;
use App\Http\Controllers\FeedController;
use App\Http\Controllers\FinancialController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\LineageController;
use App\Http\Controllers\MortalityController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\RecommendationController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\WeightController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return redirect()->route('login');
});

Route::middleware(['auth', 'verified'])->group(function () {
    // Dashboard
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    // Profile
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    // Animals (CRUD + QR)
    Route::resource('animals', AnimalController::class);
    Route::get('/animals/{animal}/qr-code', [AnimalController::class, 'qrCode'])->name('animals.qrcode');

    // Health Monitoring
    Route::prefix('health')->name('health.')->group(function () {
        Route::get('/', [HealthController::class, 'index'])->name('index');
        Route::get('/alerts', [HealthController::class, 'alerts'])->name('alerts');
        Route::post('/alerts/{alert}/dismiss', [HealthController::class, 'dismissAlert'])->name('alerts.dismiss');
        Route::post('/alerts/{alert}/read', [HealthController::class, 'markAlertRead'])->name('alerts.read');

        Route::get('/vaccinations', [HealthController::class, 'vaccinations'])->name('vaccinations');
        Route::get('/vaccinations/create', [HealthController::class, 'createVaccination'])->name('vaccinations.create');
        Route::post('/vaccinations', [HealthController::class, 'storeVaccination'])->name('vaccinations.store');

        Route::get('/dewormings', [HealthController::class, 'dewormings'])->name('dewormings');
        Route::get('/dewormings/create', [HealthController::class, 'createDeworming'])->name('dewormings.create');
        Route::post('/dewormings', [HealthController::class, 'storeDeworming'])->name('dewormings.store');

        Route::get('/medicines', [HealthController::class, 'medicines'])->name('medicines');
        Route::get('/medicines/create', [HealthController::class, 'createMedicine'])->name('medicines.create');
        Route::post('/medicines', [HealthController::class, 'storeMedicine'])->name('medicines.store');

        Route::get('/diseases', [HealthController::class, 'diseases'])->name('diseases');
        Route::get('/diseases/create', [HealthController::class, 'createDisease'])->name('diseases.create');
        Route::post('/diseases', [HealthController::class, 'storeDisease'])->name('diseases.store');

        Route::get('/vet-visits', [HealthController::class, 'vetVisits'])->name('vet-visits');
        Route::get('/vet-visits/create', [HealthController::class, 'createVetVisit'])->name('vet-visits.create');
        Route::post('/vet-visits', [HealthController::class, 'storeVetVisit'])->name('vet-visits.store');
    });

    // Breeding Management
    Route::resource('breeding', BreedingController::class);

    // Weight & Growth Prediction
    Route::prefix('weight')->name('weight.')->group(function () {
        Route::get('/', [WeightController::class, 'index'])->name('index');
        Route::get('/create', [WeightController::class, 'create'])->name('create');
        Route::post('/', [WeightController::class, 'store'])->name('store');
        Route::get('/{animal}', [WeightController::class, 'show'])->name('show');
    });

    // Feed Management
    Route::prefix('feed')->name('feed.')->group(function () {
        Route::get('/', [FeedController::class, 'index'])->name('index');
        Route::get('/type/create', [FeedController::class, 'createType'])->name('type.create');
        Route::post('/type', [FeedController::class, 'storeType'])->name('type.store');
        Route::get('/inventory/create', [FeedController::class, 'createInventory'])->name('inventory.create');
        Route::post('/inventory', [FeedController::class, 'storeInventory'])->name('inventory.store');
        Route::get('/record/create', [FeedController::class, 'createRecord'])->name('record.create');
        Route::post('/record', [FeedController::class, 'storeRecord'])->name('record.store');
        Route::get('/analytics', [FeedController::class, 'analytics'])->name('analytics');
    });

    // Mortality
    Route::prefix('mortality')->name('mortality.')->group(function () {
        Route::get('/', [MortalityController::class, 'index'])->name('index');
        Route::get('/create', [MortalityController::class, 'create'])->name('create');
        Route::post('/', [MortalityController::class, 'store'])->name('store');
    });

    // Financial
    Route::prefix('financial')->name('financial.')->group(function () {
        Route::get('/', [FinancialController::class, 'index'])->name('index');
        Route::get('/income/create', [FinancialController::class, 'createIncome'])->name('income.create');
        Route::post('/income', [FinancialController::class, 'storeIncome'])->name('income.store');
        Route::get('/expense/create', [FinancialController::class, 'createExpense'])->name('expense.create');
        Route::post('/expense', [FinancialController::class, 'storeExpense'])->name('expense.store');
    });

    // Tasks
    Route::resource('tasks', TaskController::class)->except(['show', 'edit', 'update']);
    Route::post('/tasks/{task}/status', [TaskController::class, 'updateStatus'])->name('tasks.status');

    // Inventory
    Route::resource('inventory', InventoryController::class);

    // Environmental Monitoring
    Route::prefix('environmental')->name('environmental.')->group(function () {
        Route::get('/', [EnvironmentalController::class, 'index'])->name('index');
        Route::get('/reading/create', [EnvironmentalController::class, 'createReading'])->name('reading.create');
        Route::post('/reading', [EnvironmentalController::class, 'storeReading'])->name('reading.store');
        Route::get('/thresholds', [EnvironmentalController::class, 'thresholds'])->name('thresholds');
        Route::post('/thresholds', [EnvironmentalController::class, 'storeThreshold'])->name('thresholds.store');
        Route::post('/alerts/{alert}/resolve', [EnvironmentalController::class, 'resolveAlert'])->name('alerts.resolve');
    });

    // Lineage
    Route::prefix('lineage')->name('lineage.')->group(function () {
        Route::get('/', [LineageController::class, 'index'])->name('index');
        Route::get('/{animal}', [LineageController::class, 'show'])->name('show');
        Route::post('/check-inbreeding', [LineageController::class, 'checkInbreeding'])->name('check-inbreeding');
    });

    // Recommendations
    Route::get('/recommendations', [RecommendationController::class, 'index'])->name('recommendations.index');
});

// API routes for ESP32
Route::prefix('api')->group(function () {
    Route::post('/environmental/reading', [EnvironmentalController::class, 'apiStoreReading']);
});

require __DIR__.'/auth.php';
