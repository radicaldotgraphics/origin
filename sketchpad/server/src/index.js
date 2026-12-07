/* Sketchpad relay — a Cloudflare Worker with two Durable Objects.

   Nothing is saved. A Room passes each message from one browser to every
   other browser in the room, and that's all. The Lobby keeps a head count
   per room and sends each new visitor to the first room with space, so
   about twenty people share a canvas and the next twenty get a fresh one.

   Rooms use the WebSocket Hibernation API (state.acceptWebSocket), so a
   quiet room is evicted from memory and isn't billed for the time. */

const CAP = 20;           // people per room
const MAX_MSG = 16000;    // bytes; anything bigger is dropped

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        if (url.pathname === '/ws') {
            if (req.headers.get('Upgrade') !== 'websocket') {
                return new Response('Expected a WebSocket', { status: 426 });
            }
            const lobby = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
            const { room } = await (await lobby.fetch('https://lobby/pick')).json();
            const stub = env.ROOM.get(env.ROOM.idFromName('room-' + room));
            return stub.fetch(new Request(`https://room/ws?room=${room}`, req));
        }
        return new Response('Radical sketchpad relay. Connect a WebSocket to /ws.', {
            headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' },
        });
    },
};

export class Lobby {
    constructor(state) {
        this.state = state;
        this.counts = null;
    }

    async load() {
        if (!this.counts) this.counts = (await this.state.storage.get('counts')) || {};
    }

    async fetch(req) {
        await this.load();
        const url = new URL(req.url);
        if (url.pathname === '/pick') {
            let room = 1;
            while ((this.counts[room] || 0) >= CAP) room++;
            // reserve the seat now; the room reports the true count once joined
            this.counts[room] = (this.counts[room] || 0) + 1;
            await this.state.storage.put('counts', this.counts);
            return Response.json({ room });
        }
        if (url.pathname === '/count') {
            const room = url.searchParams.get('room');
            const n = Number(url.searchParams.get('n')) || 0;
            if (n > 0) this.counts[room] = n;
            else delete this.counts[room];
            await this.state.storage.put('counts', this.counts);
            return new Response('ok');
        }
        return new Response('not found', { status: 404 });
    }
}

export class Room {
    constructor(state, env) {
        this.state = state;
        this.env = env;
    }

    async fetch(req) {
        const room = new URL(req.url).searchParams.get('room');
        await this.state.storage.put('room', room);

        const [client, server] = Object.values(new WebSocketPair());
        this.state.acceptWebSocket(server);
        const id = crypto.randomUUID().slice(0, 8);
        server.serializeAttachment({ id });

        const n = this.state.getWebSockets().length;
        server.send(JSON.stringify({ t: 'hi', id, room: Number(room), n }));
        this.broadcast({ t: 'n', n }, server);
        await this.report(n);

        return new Response(null, { status: 101, webSocket: client });
    }

    webSocketMessage(ws, msg) {
        if (typeof msg !== 'string' || msg.length > MAX_MSG) return;
        let m;
        try { m = JSON.parse(msg); } catch { return; }
        if (m.t !== 'd' && m.t !== 'm') return;
        m.id = ws.deserializeAttachment().id;
        this.broadcast(m, ws);
    }

    async webSocketClose(ws) {
        await this.leave(ws);
    }

    async webSocketError(ws) {
        await this.leave(ws);
    }

    async leave(ws) {
        const { id } = ws.deserializeAttachment() || {};
        const n = this.state.getWebSockets().filter((w) => w !== ws).length;
        this.broadcast({ t: 'bye', id, n }, ws);
        await this.report(n);
    }

    broadcast(m, except) {
        const s = JSON.stringify(m);
        for (const w of this.state.getWebSockets()) {
            if (w === except) continue;
            try { w.send(s); } catch { /* closing */ }
        }
    }

    async report(n) {
        const room = await this.state.storage.get('room');
        const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
        await lobby.fetch(`https://lobby/count?room=${room}&n=${n}`);
    }
}
