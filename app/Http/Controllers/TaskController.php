<?php

namespace App\Http\Controllers;

use App\Models\Animal;
use App\Models\FarmTask;
use App\Models\User;
use Illuminate\Http\Request;

class TaskController extends Controller
{
    public function index(Request $request)
    {
        $query = FarmTask::with(['assignedUser', 'animal']);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('category')) {
            $query->where('category', $request->category);
        }
        if ($request->filled('priority')) {
            $query->where('priority', $request->priority);
        }

        $tasks = $query->orderByRaw("FIELD(priority, 'urgent', 'high', 'medium', 'low')")
            ->orderBy('due_date')
            ->paginate(15);

        $pendingCount = FarmTask::where('status', 'pending')->count();
        $inProgressCount = FarmTask::where('status', 'in_progress')->count();
        $completedCount = FarmTask::where('status', 'completed')->count();
        $overdueCount = FarmTask::where('status', '!=', 'completed')
            ->where('due_date', '<', now())
            ->count();

        return view('tasks.index', compact('tasks', 'pendingCount', 'inProgressCount', 'completedCount', 'overdueCount'));
    }

    public function create()
    {
        $animals = Animal::where('status', 'alive')->orderBy('tag_id')->get();
        $users = User::orderBy('name')->get();

        return view('tasks.create', compact('animals', 'users'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'category' => 'required|in:feeding,cleaning,vaccination,deworming,breeding,health_check,maintenance,other',
            'priority' => 'required|in:low,medium,high,urgent',
            'assigned_to' => 'nullable|exists:users,id',
            'animal_id' => 'nullable|exists:animals,id',
            'pen_location' => 'nullable|string|max:255',
            'due_date' => 'required|date',
            'due_time' => 'nullable',
            'is_recurring' => 'boolean',
            'recurrence_pattern' => 'nullable|in:daily,weekly,monthly',
            'notes' => 'nullable|string',
        ]);

        $validated['created_by'] = auth()->id();
        $validated['status'] = 'pending';

        FarmTask::create($validated);

        return redirect()->route('tasks.index')
            ->with('success', 'Task created successfully.');
    }

    public function updateStatus(Request $request, FarmTask $task)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,in_progress,completed,cancelled',
        ]);

        $task->update([
            'status' => $validated['status'],
            'completed_at' => $validated['status'] === 'completed' ? now() : null,
        ]);

        return back()->with('success', 'Task status updated.');
    }

    public function destroy(FarmTask $task)
    {
        $task->delete();

        return redirect()->route('tasks.index')
            ->with('success', 'Task deleted.');
    }
}
