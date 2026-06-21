<?php

namespace App\Http\Controllers;

use App\Models\EnvironmentalAlert;
use App\Models\EnvironmentalReading;
use App\Models\EnvironmentalThreshold;
use Illuminate\Http\Request;

class EnvironmentalController extends Controller
{
    public function index()
    {
        $latestReadings = EnvironmentalReading::selectRaw('location, MAX(id) as max_id')
            ->groupBy('location')
            ->get()
            ->map(function ($item) {
                return EnvironmentalReading::find($item->max_id);
            });

        $activeAlerts = EnvironmentalAlert::where('is_resolved', false)
            ->orderBy('created_at', 'desc')
            ->get();

        $thresholds = EnvironmentalThreshold::all();

        $recentReadings = EnvironmentalReading::orderBy('recorded_at', 'desc')
            ->limit(50)
            ->get();

        return view('environmental.index', compact('latestReadings', 'activeAlerts', 'thresholds', 'recentReadings'));
    }

    public function storeReading(Request $request)
    {
        $validated = $request->validate([
            'sensor_id' => 'required|string|max:255',
            'location' => 'required|string|max:255',
            'temperature' => 'nullable|numeric',
            'humidity' => 'nullable|numeric',
            'water_level' => 'nullable|numeric',
            'ammonia_level' => 'nullable|numeric',
            'recorded_at' => 'nullable|date',
        ]);

        $validated['recorded_at'] = $validated['recorded_at'] ?? now();

        $reading = EnvironmentalReading::create($validated);

        $this->checkThresholds($reading);

        if ($request->wantsJson()) {
            return response()->json(['message' => 'Reading stored successfully', 'data' => $reading]);
        }

        return redirect()->route('environmental.index')
            ->with('success', 'Reading recorded successfully.');
    }

    public function createReading()
    {
        return view('environmental.create-reading');
    }

    public function thresholds()
    {
        $thresholds = EnvironmentalThreshold::all();
        return view('environmental.thresholds', compact('thresholds'));
    }

    public function storeThreshold(Request $request)
    {
        $validated = $request->validate([
            'location' => 'required|string|max:255',
            'temp_min' => 'required|numeric',
            'temp_max' => 'required|numeric|gt:temp_min',
            'humidity_min' => 'required|numeric',
            'humidity_max' => 'required|numeric|gt:humidity_min',
            'water_level_min' => 'required|numeric|min:0',
        ]);

        EnvironmentalThreshold::updateOrCreate(
            ['location' => $validated['location']],
            $validated
        );

        return redirect()->route('environmental.thresholds')
            ->with('success', 'Threshold settings saved.');
    }

    public function resolveAlert(EnvironmentalAlert $alert)
    {
        $alert->update([
            'is_resolved' => true,
            'resolved_at' => now(),
        ]);

        return back()->with('success', 'Alert resolved.');
    }

    // API endpoint for ESP32
    public function apiStoreReading(Request $request)
    {
        $validated = $request->validate([
            'sensor_id' => 'required|string',
            'location' => 'required|string',
            'temperature' => 'nullable|numeric',
            'humidity' => 'nullable|numeric',
            'water_level' => 'nullable|numeric',
            'ammonia_level' => 'nullable|numeric',
        ]);

        $validated['recorded_at'] = now();

        $reading = EnvironmentalReading::create($validated);
        $this->checkThresholds($reading);

        return response()->json(['message' => 'Reading stored', 'data' => $reading]);
    }

    private function checkThresholds(EnvironmentalReading $reading)
    {
        $threshold = EnvironmentalThreshold::where('location', $reading->location)->first();
        if (!$threshold) {
            return;
        }

        if ($reading->temperature !== null) {
            if ($reading->temperature > $threshold->temp_max) {
                EnvironmentalAlert::create([
                    'sensor_id' => $reading->sensor_id,
                    'location' => $reading->location,
                    'type' => 'temperature',
                    'condition' => 'above_threshold',
                    'value' => $reading->temperature,
                    'threshold' => $threshold->temp_max,
                ]);
            }
            if ($reading->temperature < $threshold->temp_min) {
                EnvironmentalAlert::create([
                    'sensor_id' => $reading->sensor_id,
                    'location' => $reading->location,
                    'type' => 'temperature',
                    'condition' => 'below_threshold',
                    'value' => $reading->temperature,
                    'threshold' => $threshold->temp_min,
                ]);
            }
        }

        if ($reading->humidity !== null) {
            if ($reading->humidity > $threshold->humidity_max) {
                EnvironmentalAlert::create([
                    'sensor_id' => $reading->sensor_id,
                    'location' => $reading->location,
                    'type' => 'humidity',
                    'condition' => 'above_threshold',
                    'value' => $reading->humidity,
                    'threshold' => $threshold->humidity_max,
                ]);
            }
        }

        if ($reading->water_level !== null && $reading->water_level < $threshold->water_level_min) {
            EnvironmentalAlert::create([
                'sensor_id' => $reading->sensor_id,
                'location' => $reading->location,
                'type' => 'water_level',
                'condition' => 'below_threshold',
                'value' => $reading->water_level,
                'threshold' => $threshold->water_level_min,
            ]);
        }
    }
}
