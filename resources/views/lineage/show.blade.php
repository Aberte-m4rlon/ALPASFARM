<x-app-layout>
    @section('page-title', 'Family Tree - ' . $animal->tag_id)
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Family Tree - {{ $animal->tag_id }}</h2>
            <a href="{{ route('lineage.index') }}" class="text-sm text-green-600 hover:text-green-800">&larr; Back</a>
        </div>
    </x-slot>

    <!-- Inbreeding Check -->
    @if(isset($inbreedingRisk) && $inbreedingRisk)
    <div class="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
        <h4 class="font-semibold text-red-700">Inbreeding Risk Detected</h4>
        <p class="text-sm text-red-600">This animal's parents share common ancestors within 4 generations.</p>
    </div>
    @endif

    <!-- Visual Tree -->
    <div class="bg-white rounded-lg shadow p-8">
        <div class="flex flex-col items-center">
            <!-- Grandparents Level -->
            <div class="flex justify-center gap-16 mb-8">
                <div class="text-center">
                    <p class="text-xs text-gray-400 mb-1">Paternal Grandfather</p>
                    @if($animal->father && $animal->father->father)
                        <a href="{{ route('lineage.show', $animal->father->father) }}" class="block p-3 border-2 border-blue-300 rounded-lg bg-blue-50 hover:bg-blue-100">
                            <p class="font-medium text-blue-700">{{ $animal->father->father->tag_id }}</p>
                        </a>
                    @else
                        <div class="p-3 border-2 border-dashed border-gray-300 rounded-lg"><p class="text-gray-400">Unknown</p></div>
                    @endif
                </div>
                <div class="text-center">
                    <p class="text-xs text-gray-400 mb-1">Paternal Grandmother</p>
                    @if($animal->father && $animal->father->mother)
                        <a href="{{ route('lineage.show', $animal->father->mother) }}" class="block p-3 border-2 border-pink-300 rounded-lg bg-pink-50 hover:bg-pink-100">
                            <p class="font-medium text-pink-700">{{ $animal->father->mother->tag_id }}</p>
                        </a>
                    @else
                        <div class="p-3 border-2 border-dashed border-gray-300 rounded-lg"><p class="text-gray-400">Unknown</p></div>
                    @endif
                </div>
                <div class="text-center">
                    <p class="text-xs text-gray-400 mb-1">Maternal Grandfather</p>
                    @if($animal->mother && $animal->mother->father)
                        <a href="{{ route('lineage.show', $animal->mother->father) }}" class="block p-3 border-2 border-blue-300 rounded-lg bg-blue-50 hover:bg-blue-100">
                            <p class="font-medium text-blue-700">{{ $animal->mother->father->tag_id }}</p>
                        </a>
                    @else
                        <div class="p-3 border-2 border-dashed border-gray-300 rounded-lg"><p class="text-gray-400">Unknown</p></div>
                    @endif
                </div>
                <div class="text-center">
                    <p class="text-xs text-gray-400 mb-1">Maternal Grandmother</p>
                    @if($animal->mother && $animal->mother->mother)
                        <a href="{{ route('lineage.show', $animal->mother->mother) }}" class="block p-3 border-2 border-pink-300 rounded-lg bg-pink-50 hover:bg-pink-100">
                            <p class="font-medium text-pink-700">{{ $animal->mother->mother->tag_id }}</p>
                        </a>
                    @else
                        <div class="p-3 border-2 border-dashed border-gray-300 rounded-lg"><p class="text-gray-400">Unknown</p></div>
                    @endif
                </div>
            </div>

            <!-- Connecting Lines -->
            <div class="flex justify-center gap-48 mb-2">
                <div class="w-px h-8 bg-gray-300"></div>
                <div class="w-px h-8 bg-gray-300"></div>
            </div>

            <!-- Parents Level -->
            <div class="flex justify-center gap-32 mb-8">
                <div class="text-center">
                    <p class="text-xs text-gray-400 mb-1">Father (Sire)</p>
                    @if($animal->father)
                        <a href="{{ route('lineage.show', $animal->father) }}" class="block p-4 border-2 border-blue-400 rounded-lg bg-blue-50 hover:bg-blue-100">
                            <p class="font-bold text-blue-700 text-lg">{{ $animal->father->tag_id }}</p>
                            <p class="text-sm text-blue-500">{{ ucfirst($animal->father->type) }}</p>
                        </a>
                    @else
                        <div class="p-4 border-2 border-dashed border-gray-300 rounded-lg"><p class="text-gray-400 text-lg">Unknown</p></div>
                    @endif
                </div>
                <div class="text-center">
                    <p class="text-xs text-gray-400 mb-1">Mother (Dam)</p>
                    @if($animal->mother)
                        <a href="{{ route('lineage.show', $animal->mother) }}" class="block p-4 border-2 border-pink-400 rounded-lg bg-pink-50 hover:bg-pink-100">
                            <p class="font-bold text-pink-700 text-lg">{{ $animal->mother->tag_id }}</p>
                            <p class="text-sm text-pink-500">{{ ucfirst($animal->mother->type) }}</p>
                        </a>
                    @else
                        <div class="p-4 border-2 border-dashed border-gray-300 rounded-lg"><p class="text-gray-400 text-lg">Unknown</p></div>
                    @endif
                </div>
            </div>

            <!-- Current Animal -->
            <div class="w-px h-8 bg-gray-300"></div>
            <div class="text-center mb-8">
                <div class="p-6 border-4 border-green-500 rounded-xl bg-green-50">
                    <p class="font-bold text-green-700 text-xl">{{ $animal->tag_id }}</p>
                    <p class="text-sm text-green-600">{{ $animal->name ?? ucfirst($animal->type) }} - {{ ucfirst($animal->gender) }}</p>
                    <p class="text-xs text-gray-500">{{ $animal->breed ?? '' }}</p>
                </div>
            </div>

            <!-- Offspring Level -->
            @php $children = $animal->children; @endphp
            @if($children->count() > 0)
            <div class="w-px h-8 bg-gray-300"></div>
            <div class="flex flex-wrap justify-center gap-4">
                @foreach($children as $child)
                <a href="{{ route('lineage.show', $child) }}" class="p-3 border-2 {{ $child->gender === 'male' ? 'border-blue-300 bg-blue-50' : 'border-pink-300 bg-pink-50' }} rounded-lg hover:shadow-lg transition">
                    <p class="font-medium {{ $child->gender === 'male' ? 'text-blue-700' : 'text-pink-700' }}">{{ $child->tag_id }}</p>
                    <p class="text-xs text-gray-500">{{ ucfirst($child->gender) }}</p>
                </a>
                @endforeach
            </div>
            @endif
        </div>
    </div>
</x-app-layout>
