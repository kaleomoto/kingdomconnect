// The server's settings as one object, for code that takes an env (chainConfig, getApp).
// Defined in src/env.js; only SvelteKit's server code can import this.
import * as settings from '$app/env/private';

export const env = /** @type {Record<string, string | undefined>} */ ({ ...settings });
