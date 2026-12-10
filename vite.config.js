import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-vercel';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter(),
			// Sign in with Apple replies with a form POST from Apple's site (to /auth/apple/callback)
			csrf: { trustedOrigins: ['https://appleid.apple.com'] }
		})
	],
	// PGlite (the local Postgres) loads its own WebAssembly files, so it isn't bundled
	ssr: { external: ['@electric-sql/pglite'] },
	optimizeDeps: { exclude: ['@electric-sql/pglite'] }
});
