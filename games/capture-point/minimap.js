/* Capture Point minimap. Presentation only: it reads the shared state and never
 * changes it. Rival robots are not tracked through walls: one appears as a red
 * dot only for SEEN seconds after it fires (measured on the simulation clock),
 * or while the player's scan streak is active. Allies always show. */
var CaptureMinimap = (function () {
    'use strict';
    const SEEN = 2.2, RANGE = 34, PX = 3;
    const ink = {wall:'rgba(232,236,230,.58)', roof:'rgba(232,236,230,.22)', road:'rgba(232,236,230,.1)',
        blue:'#3fb6ff', red:'#ff7a2c', neutral:'#e8e4d6', me:'#f6f7f2', shadow:'rgba(0,0,0,.75)', shelter:'#7fdcae',
        core:'#7ff3ff', ping:'#ffe14a', mate:'#9fe0ff'};

    function memory(map) { return {map, last:0, time:0, spotted:new Map(), base:null}; }

    // Note every rival bolt fired since the last call against its owner.
    function track(mem, view) {
        if (!mem || !view) return;
        if (view.time < mem.time) { mem.last = 0; mem.spotted.clear(); }
        mem.time = view.time;
        let top = mem.last;
        for (const q of view.shots || []) {
            if (q.id <= mem.last) continue;
            top = Math.max(top, q.id);
            if (q.hostile) mem.spotted.set(q.owner, view.time);
        }
        mem.last = top;
        for (const [id, at] of mem.spotted) if (view.time-at > SEEN) mem.spotted.delete(id);
    }

    function visible(mem, view, scan) {
        return (view.bots || []).filter(b => {
            if (b.team !== 'red' || b.down) return false;
            if (scan) return true;
            const at = mem && mem.spotted.get(b.id);
            return at !== undefined && view.time-at <= SEEN;
        });
    }

    // The static layout, drawn once into an offscreen canvas at PX pixels per metre.
    function base(mem) {
        if (mem && mem.base) return mem.base;
        const M = mem.map || CaptureMap, B = M.bounds;
        if (typeof document === 'undefined') return null;
        const c = document.createElement('canvas');
        c.width = (B.x1-B.x0)*PX; c.height = (B.z1-B.z0)*PX;
        const x = c.getContext('2d');
        if (!x) return null;
        x.scale(PX, PX);
        x.translate(-B.x0, -B.z0);
        x.fillStyle = ink.road;
        for (const g of M.grounds) if (g.mat !== 'gravel') x.fillRect(g.x0, g.z0, g.x1-g.x0, g.z1-g.z0);
        x.fillStyle = ink.roof;
        for (const b of M.buildings) x.fillRect(b.x0, b.z0, b.x1-b.x0, b.z1-b.z0);
        x.fillStyle = ink.wall;
        for (const o of M.blocks) {
            if (o.hide || o.kind === 'roof' || o.kind === 'parapet' || o.kind === 'forcefield' || o.kind === 'rail' ||
                (o.kind === 'wall' && o.part === 'lintel')) continue;
            x.fillRect(o.x-o.w/2, o.z-o.d/2, o.w, o.d);
        }
        for (const r of M.ramps) { x.fillStyle = ink.roof; x.fillRect(r.x0, r.z0, r.x1-r.x0, r.z1-r.z0); }
        // The bunker in the shelter colour.
        const k = M.bunker;
        x.strokeStyle = ink.shelter; x.lineWidth = .5;
        x.strokeRect(k.x-k.width/2, k.z-k.depth/2, k.width, k.depth);
        if (mem) mem.base = c;
        return c;
    }

    // Player-centred and heading-up: world (x,z) -> disc pixels.
    function projector(me, heading, scale, c) {
        const sin = Math.sin(heading), cos = Math.cos(heading);
        return (x, z) => {
            const dx = x-me.x, dz = z-me.z;
            return {x:c+(dx*cos+dz*sin)*scale, y:c+(dz*cos-dx*sin)*scale};
        };
    }

    function dot(ctx, p, r, fill) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI*2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = ink.shadow;
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    function draw(canvas, view, id, heading, colors, mem) {
        const me = view && view.players[id];
        if (!canvas || !me || !canvas.getContext) return false;
        const size = canvas.clientWidth;
        if (!size) return false;
        const dpr = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
        const px = Math.round(size*dpr);
        if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;
        const c = size/2, r = c-1.5, scale = r/RANGE, M = mem.map || CaptureMap, B = M.bounds;
        const at = projector(me, heading, scale, c);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI*2);
        ctx.fillStyle = colors.glass;
        ctx.fill();
        ctx.clip();
        // Static layout, rotated about the player.
        const layer = base(mem);
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate(-heading);
        ctx.scale(scale, scale);
        ctx.translate(-me.x, -me.z);
        if (layer) ctx.drawImage(layer, B.x0, B.z0, B.x1-B.x0, B.z1-B.z0);
        // Stations: owner-coloured rings, held huts outlined as shelters.
        const live = i => view.mode !== 'hardpoint' || view.active === i;
        (view.zones || []).forEach((z, i) => {
            const col = ink[z.owner] || ink.neutral;
            if (!live(i)) {
                // Hardpoint: a dormant station is only a faint dashed circle.
                ctx.beginPath();
                ctx.arc(z.x, z.z, z.r, 0, Math.PI*2);
                ctx.setLineDash([2/scale, 2/scale]);
                ctx.lineWidth = 1/scale;
                ctx.strokeStyle = view.next === i && view.warned ? '#ffe14a' : 'rgba(232,228,214,.35)';
                ctx.stroke();
                ctx.setLineDash([]);
                return;
            }
            ctx.beginPath();
            ctx.arc(z.x, z.z, z.r, 0, Math.PI*2);
            ctx.fillStyle = z.owner ? col+'33' : 'rgba(232,228,214,.12)';
            ctx.fill();
            ctx.lineWidth = 1.2/scale;
            ctx.strokeStyle = col;
            ctx.stroke();
            const s = M.zones[i] && M.zones[i].shelter;
            if (s && z.owner === 'blue') {
                ctx.strokeStyle = ink.shelter;
                ctx.lineWidth = 2/scale;
                ctx.strokeRect(s.x0, s.z0, s.x1-s.x0, s.z1-s.z0);
            }
        });
        ctx.restore();
        // Upright station letters, pinned to the rim when out of range.
        ctx.font = '800 10px "Segoe UI",Arial,sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < (view.zones || []).length; i++) {
            const z = view.zones[i];
            if (!live(i)) continue;
            let p = at(z.x, z.z);
            const d = Math.hypot(p.x-c, p.y-c), edge = r-9;
            if (d > edge) p = {x:c+(p.x-c)*edge/d, y:c+(p.y-c)*edge/d};
            ctx.beginPath();
            ctx.arc(p.x, p.y, 7.5, 0, Math.PI*2);
            ctx.fillStyle = 'rgba(8,12,16,.85)';
            ctx.fill();
            ctx.strokeStyle = z.contested ? '#fff' : ink[z.owner] || ink.neutral;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = ink[z.owner] || ink.neutral;
            ctx.fillText(z.id, p.x, p.y+.5);
        }
        // Data cores on the ground: small cyan diamonds.
        for (const k of view.cores || []) {
            const p = at(k.x, k.z);
            if (Math.hypot(p.x-c, p.y-c) > r-3) continue;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y-4); ctx.lineTo(p.x+3.2, p.y); ctx.lineTo(p.x, p.y+4); ctx.lineTo(p.x-3.2, p.y);
            ctx.closePath();
            ctx.fillStyle = ink.core;
            ctx.fill();
        }
        // Team pings: a yellow marker, pinned to the rim when far.
        for (const k of view.marks || []) {
            let p = at(k.x, k.z);
            const d = Math.hypot(p.x-c, p.y-c), edge = r-6;
            if (d > edge) p = {x:c+(p.x-c)*edge/d, y:c+(p.y-c)*edge/d};
            ctx.beginPath();
            ctx.moveTo(p.x, p.y+5); ctx.lineTo(p.x+4, p.y-3); ctx.lineTo(p.x-4, p.y-3);
            ctx.closePath();
            ctx.fillStyle = ink.ping;
            ctx.fill();
            ctx.strokeStyle = ink.shadow;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        // Rivals that fired recently (or all of them while a scan runs).
        for (const bot of visible(mem, view, me.scan > 0)) {
            const p = at(bot.x, bot.z);
            if (Math.hypot(p.x-c, p.y-c) > r-3) continue;
            dot(ctx, p, 3.5, ink.red);
        }
        // Allies: blue robots and other players.
        for (const bot of view.bots || []) {
            if (bot.team !== 'blue' || bot.down) continue;
            const p = at(bot.x, bot.z);
            if (Math.hypot(p.x-c, p.y-c) <= r-3) dot(ctx, p, 3.2, ink.blue);
        }
        for (const other of Object.values(view.players)) {
            if (other.id === id) continue;
            const p = at(other.x, other.z);
            if (Math.hypot(p.x-c, p.y-c) <= r-3) dot(ctx, p, other.recovery > 0 ? 2.6 : 3.8, other.recovery > 0 ? 'rgba(159,224,255,.4)' : ink.mate);
        }
        ctx.restore();
        // The player: a heading-up chevron at the centre.
        ctx.beginPath();
        ctx.moveTo(c, c-7); ctx.lineTo(c+5, c+5); ctx.lineTo(c, c+2.5); ctx.lineTo(c-5, c+5);
        ctx.closePath();
        ctx.fillStyle = ink.me;
        ctx.strokeStyle = ink.shadow;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI*2);
        ctx.strokeStyle = colors.hi;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        return true;
    }

    return {SEEN, RANGE, memory, track, visible, draw};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = CaptureMinimap;
