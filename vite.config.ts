import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

import Sitemap from 'vite-plugin-sitemap';

export default defineConfig({
    plugins: [
        react(),
        Sitemap({
            hostname: 'https://zameengar.com',
            dynamicRoutes: ['/about', '/agents', '/area-guides', '/blog', '/contact', '/faq', '/price-index', '/privacy', '/projects', '/properties', '/terms', '/tools']
        })
    ],
    build: {
        rollupOptions: {
            output: {
                // Libraries change rarely, so returning visitors keep them cached between releases
                manualChunks: {
                    react: ['react', 'react-dom', 'react-router-dom'],
                    supabase: ['@supabase/supabase-js'],
                },
            },
        },
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
});
