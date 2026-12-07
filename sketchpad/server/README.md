# Sketchpad relay

The live part of `radical.graphics/sketchpad`. A Cloudflare Worker with two
Durable Objects:

- **Room**: holds the WebSockets for one room and passes every drawing
  message to everyone else in it. Nothing is stored, so a newcomer sees only
  what's drawn after they arrive.
- **Lobby**: counts people per room and sends each new visitor to the first
  room with fewer than 20 people.

Rooms use the WebSocket Hibernation API, so empty or quiet rooms cost nothing.
At this size it should fit inside the free Workers plan.

## Deploy

```sh
cd sketchpad/server
npx wrangler login
npx wrangler deploy
```

Wrangler prints the URL, something like
`https://radical-sketchpad.<your-subdomain>.workers.dev`. Put it in
`RELAY` at the top of `../sketchpad.js`, with `wss://` and `/ws`:

```js
const RELAY = 'wss://radical-sketchpad.<your-subdomain>.workers.dev/ws';
```

To try a relay without editing the file, open the page with
`?relay=wss://…/ws`.

## Run locally

```sh
npx wrangler dev          # serves on http://localhost:8787
```

Then open the page with `?relay=ws://localhost:8787/ws`.

Without a relay the page still works: tabs in the same browser draw together
over a BroadcastChannel, which is handy for testing.

## Messages

All JSON. Client → relay: `d` (stroke points) and `m` (cursor). The relay adds
the sender's `id` and forwards them. Relay → client: `hi` (your id, room,
head count), `n` (head count changed), `bye` (someone left).
