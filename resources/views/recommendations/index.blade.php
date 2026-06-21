<x-app-layout>
    @section('page-title', 'Smart Recommendations')
    <x-slot name="header"><h2 class="font-semibold text-xl text-gray-800">Smart Recommendation Engine</h2></x-slot>

    <!-- Summary -->
    <div class="bg-gradient-to-r from-green-500 to-green-600 rounded-lg shadow p-6 mb-6 text-white">
        <h3 class="text-lg font-semibold mb-2">Recommendations Today</h3>
        <p class="text-2xl font-bold">{{ count($recommendations) }} Action Items</p>
        <p class="text-green-100 text-sm mt-1">Based on your farm data analysis</p>
    </div>

    <div class="space-y-4">
        @forelse($recommendations as $rec)
        <div class="bg-white rounded-lg shadow p-6 border-l-4" style="border-color: {{ $rec['color'] }}">
            <div class="flex items-start gap-4">
                <div class="text-2xl">{{ $rec['icon'] }}</div>
                <div class="flex-1">
                    <h4 class="font-semibold text-gray-800 text-lg">{{ $rec['title'] }}</h4>
                    <div class="mt-2 space-y-1">
                        @foreach($rec['details'] as $detail)
                        <p class="text-sm text-gray-600">{{ $detail }}</p>
                        @endforeach
                    </div>
                </div>
                <span class="px-3 py-1 rounded-full text-xs font-medium" style="background-color: {{ $rec['color'] }}20; color: {{ $rec['color'] }}">
                    {{ ucfirst(str_replace('_',' ',$rec['type'])) }}
                </span>
            </div>
        </div>
        @empty
        <div class="bg-white rounded-lg shadow p-8 text-center">
            <div class="text-4xl mb-4">&#127793;</div>
            <h3 class="text-lg font-semibold text-gray-800">Everything Looks Good!</h3>
            <p class="text-gray-500 mt-2">No recommendations at this time. Your farm is running smoothly.</p>
        </div>
        @endforelse
    </div>
</x-app-layout>
