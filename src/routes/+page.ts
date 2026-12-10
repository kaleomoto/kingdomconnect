import { feed, today } from '#lib/data/sample.js';
import type { PageLoad } from './$types';

// Sample data for now; this becomes a Supabase query.
export const load: PageLoad = () => ({ feed, today });
