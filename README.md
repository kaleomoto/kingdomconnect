# Kingdom Connect

A community app for churches and neighbours to share needs, offers, events and projects.
Built with SvelteKit (Svelte 5, TypeScript) and deployed on Vercel.

![Home feed](docs/home-feed.png)

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run check    # type-check
npm run build    # production build (Vercel adapter)
```

## Layout

- `src/app.css` — design tokens from the redesign style guide (colors, type, money colors).
- `src/lib/components/` — `Icon`, `Avatar`, `PostCard`, `TodayRow`, `FeedTabs`, `BottomNav`.
- `src/lib/data/` — post types and sample content. Sample data will be replaced by Supabase.
- `src/routes/` — home feed at `/`; `discover`, `connect`, `me`, `create` are placeholders.
- `reference/` — the original app build and the redesign screens this is rebuilt from.

## Status

- [x] Home feed (matches `reference/redesign/Main.dc.html`)
- [ ] Post detail, Profile (redesign screens exist)
- [ ] Supabase: accounts and saved data
- [ ] Needs/offers matching, projects, TRUtyu time tracking and witnessing, wallet
