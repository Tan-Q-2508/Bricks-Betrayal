# Bricks & Betrayal

A free online island-settlement game for 2 to 10 friends. Everyone plays on their own iPad or laptop. No accounts: one person makes a room, the others type the four-letter code and a name.

**Play:** https://bnb.funplays.workers.dev

It is an original game with its own rules, creatures, art and 144 maps. The full guide is in [docs/PLAN.md](docs/PLAN.md).

## Working on it

```
npm install
npm run dev        # the site on your own machine
npm test           # rules, rooms, land, mods
npm run build      # type check, then build
npm run deploy     # build and publish to Cloudflare
```

It runs on Cloudflare's free plan: one Worker, and one small server (a Durable Object) per room. There are no environment variables to set. To publish from your own computer, run `npx wrangler login` once and then `npm run deploy`. Cloudflare tokens are never kept in this repository.

The picture that shows up when an invite link is shared is `public/og.jpg`. If the game ever moves to another address, change the two `og:` links in `index.html`.

The game's first address, bricks-and-betrayal.funplays.workers.dev, forwards to the new one (`wrangler.old.jsonc`).
