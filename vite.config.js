import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';

// Three separate apps so the public website never downloads admin or member code.
export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/js/site/main.jsx', 'resources/js/admin/main.jsx', 'resources/js/account/main.jsx'],
            refresh: true,
        }),
        react(),
    ],
    build: {
        target: 'es2020',
        cssCodeSplit: true,
        chunkSizeWarningLimit: 600,
    },
});
