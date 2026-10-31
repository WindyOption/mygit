import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/postcss';
import {fileURLToPath} from 'node:url';
export default defineConfig({
  root:fileURLToPath(new URL('./lan-client',import.meta.url)),
  publicDir:fileURLToPath(new URL('./public',import.meta.url)),
  plugins:[react()],
  css:{postcss:{plugins:[tailwindcss()]}},
  server:{
    host:'127.0.0.1',
    port:5174,
    proxy:{
      '/api/data':{target:'http://127.0.0.1:8080',changeOrigin:true},
      '/login':{target:'http://127.0.0.1:8080',changeOrigin:true},
      '/activate':{target:'http://127.0.0.1:8080',changeOrigin:true},
      '/logout':{target:'http://127.0.0.1:8080',changeOrigin:true},
    },
  },
  build:{outDir:'../dist-lan',emptyOutDir:true,sourcemap:false},
});
