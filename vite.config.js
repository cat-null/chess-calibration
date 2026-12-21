import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// Local preview and the GitHub Pages build. The course builds app/ with its
// own settings, so nothing here may be required for the site to work.
// base is './' so the built site works from a project subpath on Pages.
export default defineConfig({base: './', plugins: [react()]});
