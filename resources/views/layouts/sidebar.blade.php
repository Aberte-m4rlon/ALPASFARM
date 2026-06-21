<!-- Sidebar -->
<div class="fixed inset-y-0 left-0 z-30 bg-green-800 text-white transition-all duration-300 overflow-y-auto"
     :class="{ 'w-64': sidebarOpen, 'w-16': !sidebarOpen }">

    <!-- Logo -->
    <div class="flex items-center justify-between h-16 px-4 bg-green-900">
        <a href="{{ route('dashboard') }}" class="flex items-center space-x-2" x-show="sidebarOpen">
            <svg class="w-8 h-8 text-green-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0h4"/>
            </svg>
            <span class="text-xl font-bold text-white">ALPASFARM</span>
        </a>
        <button @click="sidebarOpen = !sidebarOpen" class="text-green-300 hover:text-white">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
            </svg>
        </button>
    </div>

    <nav class="mt-4 space-y-1 px-2">
        <!-- Dashboard -->
        <a href="{{ route('dashboard') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('dashboard') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0h4"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Dashboard</span>
        </a>

        <!-- Animals -->
        <a href="{{ route('animals.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('animals.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Animals</span>
        </a>

        <!-- Health Monitoring -->
        <a href="{{ route('health.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('health.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Health Monitoring</span>
        </a>

        <!-- Breeding -->
        <a href="{{ route('breeding.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('breeding.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Breeding</span>
        </a>

        <!-- Weight & Growth -->
        <a href="{{ route('weight.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('weight.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Weight & Growth</span>
        </a>

        <!-- Feed Management -->
        <a href="{{ route('feed.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('feed.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Feed Management</span>
        </a>

        <!-- Mortality -->
        <a href="{{ route('mortality.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('mortality.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Mortality</span>
        </a>

        <!-- Financial -->
        <a href="{{ route('financial.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('financial.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Financial</span>
        </a>

        <!-- Tasks -->
        <a href="{{ route('tasks.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('tasks.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Tasks</span>
        </a>

        <!-- Inventory -->
        <a href="{{ route('inventory.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('inventory.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Inventory</span>
        </a>

        <!-- Environmental -->
        <a href="{{ route('environmental.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('environmental.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Environment</span>
        </a>

        <!-- Lineage -->
        <a href="{{ route('lineage.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('lineage.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Lineage</span>
        </a>

        <!-- Recommendations -->
        <a href="{{ route('recommendations.index') }}"
           class="flex items-center px-3 py-2 rounded-lg transition-colors {{ request()->routeIs('recommendations.*') ? 'bg-green-700 text-white' : 'text-green-200 hover:bg-green-700 hover:text-white' }}">
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
            </svg>
            <span class="ml-3" x-show="sidebarOpen">Recommendations</span>
        </a>
    </nav>
</div>
