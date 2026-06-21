<x-app-layout>
    @section('page-title', 'Inventory')
    <x-slot name="header">
        <div class="flex justify-between items-center">
            <h2 class="font-semibold text-xl text-gray-800">Inventory & Expiration Monitoring</h2>
            <a href="{{ route('inventory.create') }}" class="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">+ Add Item</a>
        </div>
    </x-slot>

    <!-- Alert Panels -->
    @if($lowStockItems->count() > 0)
    <div class="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
        <h4 class="font-semibold text-red-700 mb-2">Low Stock Alert</h4>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
            @foreach($lowStockItems as $item)
            <div class="text-sm text-red-600">{{ $item->name }}: {{ $item->quantity }} {{ $item->unit }} (min: {{ $item->minimum_stock }})</div>
            @endforeach
        </div>
    </div>
    @endif

    @if($expiringItems->count() > 0)
    <div class="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-4">
        <h4 class="font-semibold text-orange-700 mb-2">Expiring Soon</h4>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
            @foreach($expiringItems as $item)
            <div class="text-sm text-orange-600">{{ $item->name }}: expires {{ $item->expiration_date->format('M d, Y') }} ({{ $item->expiration_date->diffForHumans() }})</div>
            @endforeach
        </div>
    </div>
    @endif

    @if($expiredItems->count() > 0)
    <div class="bg-gray-50 border border-gray-300 rounded-lg p-4 mb-4">
        <h4 class="font-semibold text-gray-700 mb-2">Expired Items</h4>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
            @foreach($expiredItems as $item)
            <div class="text-sm text-gray-600 line-through">{{ $item->name }}: expired {{ $item->expiration_date->format('M d, Y') }}</div>
            @endforeach
        </div>
    </div>
    @endif

    <div class="bg-white rounded-lg shadow overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50"><tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quantity</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Expiration</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Supplier</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr></thead>
            <tbody class="divide-y divide-gray-200">
                @forelse($items as $item)
                <tr class="{{ $item->isLowStock() ? 'bg-red-50' : '' }} {{ $item->isExpired() ? 'bg-gray-100' : '' }}">
                    <td class="px-6 py-4 text-sm font-medium">{{ $item->name }}</td>
                    <td class="px-6 py-4 text-sm">{{ ucfirst(str_replace('_',' ',$item->category)) }}</td>
                    <td class="px-6 py-4 text-sm">{{ $item->quantity }} {{ $item->unit }}</td>
                    <td class="px-6 py-4 text-sm">{{ $item->expiration_date ? $item->expiration_date->format('M d, Y') : '-' }}</td>
                    <td class="px-6 py-4 text-sm">{{ $item->supplier ?? '-' }}</td>
                    <td class="px-6 py-4 text-sm">
                        @if($item->isExpired()) <span class="px-2 py-1 rounded-full text-xs bg-gray-200 text-gray-600">Expired</span>
                        @elseif($item->isLowStock()) <span class="px-2 py-1 rounded-full text-xs bg-red-100 text-red-600">Low Stock</span>
                        @elseif($item->isExpiringSoon()) <span class="px-2 py-1 rounded-full text-xs bg-orange-100 text-orange-600">Expiring</span>
                        @else <span class="px-2 py-1 rounded-full text-xs bg-green-100 text-green-600">OK</span> @endif
                    </td>
                    <td class="px-6 py-4 text-sm space-x-2">
                        <a href="{{ route('inventory.edit', $item) }}" class="text-blue-600 hover:text-blue-800">Edit</a>
                        <form method="POST" action="{{ route('inventory.destroy', $item) }}" class="inline">@csrf @method('DELETE')
                            <button type="submit" class="text-red-600 hover:text-red-800" onclick="return confirm('Delete?')">Delete</button>
                        </form>
                    </td>
                </tr>
                @empty
                <tr><td colspan="7" class="px-6 py-8 text-center text-gray-500">No inventory items.</td></tr>
                @endforelse
            </tbody>
        </table>
        <div class="px-6 py-4">{{ $items->links() }}</div>
    </div>
</x-app-layout>
