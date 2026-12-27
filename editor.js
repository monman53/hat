// The right pane of the Spectre mode, where the curve of the sides is edited.
// It works like the editor of geometric-sculpture-designer.

// Outside of the component, so that it is kept while other modes are shown
const sideState = Vue.shallowReactive({ nodes: side.sample, undo: [], redo: [] });

const SideEditor = {
    template: `
        <section class="editor">
            <div class="tools">
                <button :disabled="!canSplit" title="Add a point in the middle of the line, or double-click it" @click="split">Split</button>
                <button :disabled="!selected.length" title="Make the selected points smooth" @click="change(side.makeSmooth(nodes, selected))">Smooth</button>
                <button :disabled="!selected.length" title="Make the selected points corners" @click="change(side.makeCorner(nodes, selected))">Corner</button>
                <button :disabled="!canErase" title="Delete the selected points (Del)" @click="erase">Delete</button>
                <i></i>
                <button :disabled="!state.undo.length" title="Ctrl+Z" @click="travel(state.undo, state.redo)">Undo</button>
                <button :disabled="!state.redo.length" title="Ctrl+Shift+Z" @click="travel(state.redo, state.undo)">Redo</button>
                <button title="Straight sides, the plain Tile(1, 1)" @click="load(side.straight)">Straight</button>
                <button title="Random curve (R)" @click="load(side.random())">Random</button>
                <button title="Back to the sample curve" @click="load(side.sample); resetView()">Reset</button>
                <label><input type="checkbox" v-model="snap"> Snap</label>
            </div>
            <div class="board" ref="board">
                <svg ref="svg" :width="size[0]" :height="size[1]" @pointerdown="onDown" @pointermove="onMove"
                    @pointerup="onUp" @pointercancel="onUp" @wheel.prevent="onWheel" @contextmenu.prevent>
                    <path class="tile" :d="tilePath" />
                    <path class="side" :d="sidePath" />
                    <g v-for="h in handles" class="handle">
                        <line :x1="h.from[0]" :y1="h.from[1]" :x2="h.at[0]" :y2="h.at[1]" />
                        <circle :cx="h.at[0]" :cy="h.at[1]" r="3.5" />
                    </g>
                    <rect v-for="(node, i) in nodes" class="node" :class="{ selected: selected.includes(i) }"
                        :x="toScreen(node.p)[0] - 4" :y="toScreen(node.p)[1] - 4" width="8" height="8"
                        :rx="side.isSmooth(node) ? 4 : 0" />
                    <rect v-if="box" class="marquee" v-bind="box" />
                </svg>
                <p v-if="crossing" class="hint warning">The outline crosses itself, so the tiles overlap</p>
                <p v-else class="hint">{{hint}}</p>
            </div>
        </section>`,
    data() {
        return {
            state: sideState,
            side: Vue.markRaw(side),
            selected: [],
            size: [1, 1],
            zoom: 1,
            pan: [0, 0],
            snap: true,
            box: null,
            coarse: matchMedia('(pointer: coarse)').matches,
        };
    },
    computed: {
        nodes() {
            return this.state.nodes;
        },
        unit() {
            return Math.min(...this.size) * 0.3 * this.zoom;
        },
        crossing() {
            return side.isCrossing(this.nodes);
        },
        tilePath() {
            const path = new ScreenPath(this.toScreen);
            const curve = side.toCurve(this.nodes);
            path.moveTo(...side.corners[0]);
            side.corners.forEach((p, i) => addSide(path, p, side.corners[(i + 1) % 14], curve, i % 2 == 1));
            return path.d + 'Z';
        },
        sidePath() {
            const path = new ScreenPath(this.toScreen);
            path.moveTo(0, 0);
            addSide(path, [0, 0], [1, 0], side.toCurve(this.nodes));
            return path.d;
        },
        handles() {
            return this.selected.flatMap(i => ['in', 'out'].filter(key => this.nodes[i]?.[key]).map(key =>
                ({ i, key, from: this.toScreen(this.nodes[i].p), at: this.toScreen(this.nodes[i][key]) })));
        },
        // Lines between selected points
        splits() {
            return this.nodes.slice(1).map((_, i) => i).filter(i => this.selected.includes(i) && this.selected.includes(i + 1));
        },
        canSplit() {
            return this.splits.length > 0 || this.nodes.length == 2;
        },
        canErase() {
            return this.selected.some(i => !side.isEnd(this.nodes, i));
        },
        hint() {
            const double = this.coarse ? 'Double-tap' : 'Double-click';
            return this.selected.length
                ? `${double} a point to switch corner / smooth, Alt-drag a handle to bend it alone`
                : `Drag the line to bend it, ${double.toLowerCase()} it to add a point, ${this.coarse ? 'pinch' : 'scroll'} to zoom`;
        },
    },
    methods: {
        // Between the tile, with the side from (0, 0) to (1, 0) and y up, and pixels
        toScreen([x, y]) {
            return [this.size[0] / 2 + this.pan[0] + (x - 1) * this.unit, this.size[1] / 2 + this.pan[1] - (y - 0.4) * this.unit];
        },
        toTile([x, y]) {
            return [(x - this.size[0] / 2 - this.pan[0]) / this.unit + 1, (this.size[1] / 2 + this.pan[1] - y) / this.unit + 0.4];
        },
        getPosition(e) {
            const rect = this.$refs.svg.getBoundingClientRect();
            return [e.clientX - rect.left, e.clientY - rect.top];
        },
        resetView() {
            this.zoom = 1;
            this.pan = [0, 0];
        },
        // Keeps the point of the tile q at the screen position s
        zoomTo(zoom, q, s) {
            this.zoom = Math.min(20, Math.max(0.2, zoom));
            const [x, y] = this.toScreen(q);
            this.pan = [this.pan[0] + s[0] - x, this.pan[1] + s[1] - y];
        },
        onWheel(e) {
            const s = this.getPosition(e);
            this.zoomTo(this.zoom * Math.exp(-e.deltaY * 0.001), this.toTile(s), s);
        },

        // ---- Changes ----
        remember(before) {
            if (before != this.state.nodes) {
                this.state.undo = [...this.state.undo, before];
                this.state.redo = [];
            }
        },
        change(nodes, selected = this.selected) {
            const before = this.state.nodes;
            this.state.nodes = nodes;
            this.selected = selected;
            this.remember(before);
        },
        load(nodes) {
            this.change(nodes, []);
        },
        travel(from, to) {
            if (from.length && !this.drag) {
                const nodes = from.at(-1);
                const [rest, other] = [from.slice(0, -1), [...to, this.state.nodes]];
                const isUndo = from == this.state.undo;
                this.state.undo = isUndo ? rest : other;
                this.state.redo = isUndo ? other : rest;
                this.state.nodes = nodes;
                this.selected = this.selected.filter(i => i < nodes.length);
            }
        },
        split() {
            let nodes = this.nodes;
            const splits = this.splits.length ? this.splits : [0];
            [...splits].reverse().forEach(i => nodes = side.split(nodes, i));
            this.change(nodes, splits.map((i, k) => i + k + 1));
        },
        erase() {
            if (this.canErase) {
                this.change(side.remove(this.nodes, this.selected), []);
            }
        },

        // ---- Picking and snapping ----
        pick(s, reach) {
            const closest = (items) => items.map(item => ({ ...item, d: side.distance(item.at, s) }))
                .filter(item => item.d < reach).sort((a, b) => a.d - b.d)[0];
            const node = closest(this.nodes.map((n, i) => ({ i, at: this.toScreen(n.p) })));
            const handle = closest(this.handles);
            if (handle && !(node && node.d <= handle.d)) {
                return { handle };
            }
            if (node) {
                return { node: node.i };
            }
            const line = side.nearest(this.nodes, this.toTile(s));
            return line.d * this.unit < reach ? { line } : {};
        },
        getSnapped([x, y], moving) {
            if (!this.snap) {
                return [x, y];
            }
            const reach = 8 / this.unit;
            const own = this.nodes.filter((_, i) => !moving.includes(i)).map(node => node.p);
            // Also the places that make the curve symmetric
            const points = [...own.flatMap(([u, v]) => [[u, v], [1 - u, v], [u, -v], [1 - u, -v]]), [0.5, 0], ...side.corners];
            const point = points.map(p => ({ p, d: side.distance(p, [x, y]) })).sort((a, b) => a.d - b.d)[0];
            if (point.d < reach) {
                return point.p;
            }
            const column = [0, 0.5, 1].find(u => Math.abs(u - x) < reach);
            return [column ?? x, Math.abs(y) < reach ? 0 : y];
        },

        // ---- Pointer ----
        onDown(e) {
            this.$refs.svg.setPointerCapture(e.pointerId);
            const s = this.getPosition(e);
            this.pointers.set(e.pointerId, s);
            if (this.pointers.size > 1) {
                if (this.pointers.size == 2) {
                    this.pinch();
                }
                return;
            }
            const before = this.state.nodes;
            this.drag = { start: s, before, moved: false, selected: this.selected, move: () => { } };
            const q = this.toTile(s);
            const more = e.shiftKey || e.ctrlKey || e.metaKey;
            const { handle, node, line } = e.button ? {} : this.pick(s, e.pointerType == 'touch' ? 18 : 8);
            if (handle) {
                const smooth = side.isSmooth(before[handle.i]);
                this.drag.move = (to, e_) =>
                    this.state.nodes = side.moveHandle(before, handle.i, handle.key, this.toTile(to), smooth && !e_.altKey);
            } else if (node !== undefined) {
                const had = this.selected.includes(node);
                if (more) {
                    this.selected = had ? this.selected.filter(i => i != node) : [...this.selected, node];
                    return;
                }
                if (!had) {
                    this.selected = [node];
                }
                this.drag.click = () => this.selected = [node];
                const { p } = before[node];
                this.drag.move = (to) => {
                    const [x, y] = this.toTile(to);
                    const target = this.getSnapped([p[0] + x - q[0], p[1] + y - q[1]], this.selected);
                    this.state.nodes = side.moveNodes(before, this.selected, [target[0] - p[0], target[1] - p[1]]);
                };
            } else if (line) {
                this.selected = [line.i, line.i + 1];
                this.drag.move = (to) => {
                    const [x, y] = this.toTile(to);
                    this.state.nodes = side.bend(before, line.i, line.t, [x - q[0], y - q[1]]);
                };
            } else if (e.shiftKey || e.button || e.pointerType == 'touch') {
                const pan = this.pan;
                this.drag.click = () => this.selected = [];
                this.drag.move = (to) => this.pan = [pan[0] + to[0] - s[0], pan[1] + to[1] - s[1]];
            } else {
                const kept = more ? this.selected : [];
                this.selected = kept;
                this.drag.move = (to) => {
                    const [x, y] = [Math.min(s[0], to[0]), Math.min(s[1], to[1])];
                    this.box = { x, y, width: Math.abs(to[0] - s[0]), height: Math.abs(to[1] - s[1]) };
                    this.selected = this.nodes.map((n, i) => i).filter(i => {
                        const [u, v] = this.toScreen(this.nodes[i].p);
                        return kept.includes(i) || (u >= x && u <= x + this.box.width && v >= y && v <= y + this.box.height);
                    });
                };
            }
        },
        // Two fingers move and zoom the view
        pinch() {
            if (this.drag) {
                this.state.nodes = this.drag.before;
                this.selected = this.drag.selected;
                this.drag = null;
                this.box = null;
            }
            this.lastTap = null;
            const get = () => {
                const [a, b] = [...this.pointers.values()];
                return { s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.max(1, side.distance(a, b)) };
            };
            const start = get();
            const q = this.toTile(start.s);
            const zoom = this.zoom;
            this.pinching = () => {
                const { s, d } = get();
                this.zoomTo(zoom * d / start.d, q, s);
            };
        },
        onMove(e) {
            if (!this.pointers.has(e.pointerId)) {
                return;
            }
            const s = this.getPosition(e);
            this.pointers.set(e.pointerId, s);
            if (this.pinching && this.pointers.size >= 2) {
                this.pinching();
            }
            // Ignore the small movement of an ordinary click
            if (this.drag && (this.drag.moved || side.distance(s, this.drag.start) >= 3)) {
                this.drag.moved = true;
                this.drag.move(s, e);
            }
        },
        onUp(e) {
            this.pointers.delete(e.pointerId);
            if (this.pointers.size < 2) {
                this.pinching = null;
            }
            const { drag } = this;
            this.drag = null;
            this.box = null;
            if (!drag) {
                return;
            }
            this.remember(drag.before);
            if (drag.moved || e.type == 'pointercancel' || e.button) {
                this.lastTap = null;
                return;
            }
            drag.click?.();
            const tap = { time: e.timeStamp, s: drag.start };
            if (this.lastTap && tap.time - this.lastTap.time < 400 && side.distance(tap.s, this.lastTap.s) < 12) {
                this.lastTap = null;
                this.onDouble(tap.s, e.pointerType == 'touch' ? 18 : 8);
            } else {
                this.lastTap = tap;
            }
        },
        onDouble(s, reach) {
            const { node, line, handle } = this.pick(s, reach);
            if (node !== undefined) {
                const { in: i, out: o } = this.nodes[node];
                this.change((i || o ? side.makeCorner : side.makeSmooth)(this.nodes, [node]), [node]);
            } else if (line) {
                this.change(side.split(this.nodes, line.i, Math.min(0.95, Math.max(0.05, line.t))), [line.i + 1]);
            } else if (!handle) {
                this.resetView();
            }
        },
        onKey(e) {
            if (this.drag || e.altKey || document.querySelector('dialog[open]')) {
                return;
            }
            const key = e.key.toLowerCase();
            const { state } = this;
            const actions = e.ctrlKey || e.metaKey ? {
                z: () => e.shiftKey ? this.travel(state.redo, state.undo) : this.travel(state.undo, state.redo),
                y: () => this.travel(state.redo, state.undo),
                a: () => this.selected = this.nodes.map((_, i) => i),
            } : {
                r: () => this.load(side.random()),
                delete: () => this.erase(),
                backspace: () => this.erase(),
                escape: () => this.selected = [],
            };
            if (actions[key]) {
                e.preventDefault();
                actions[key]();
            }
        },
    },
    created() {
        // Not shown, so not reactive
        this.pointers = new Map();
        this.drag = null;
        this.pinching = null;
        this.lastTap = null;
    },
    mounted() {
        this.observer = new ResizeObserver(() => {
            this.size = [Math.max(1, this.$refs.board.clientWidth), Math.max(1, this.$refs.board.clientHeight)];
        });
        this.observer.observe(this.$refs.board);
        window.addEventListener('keydown', this.onKey);
    },
    unmounted() {
        this.observer.disconnect();
        window.removeEventListener('keydown', this.onKey);
    },
};

// Like Path2D, but makes the data of an SVG path
class ScreenPath {
    constructor(toScreen) {
        this.toScreen = toScreen;
        this.d = '';
    }

    add(command, xy) {
        this.d += command;
        for (let i = 0; i < xy.length; i += 2) {
            this.d += this.toScreen([xy[i], xy[i + 1]]).map(value => value.toFixed(2)).join(' ') + ' ';
        }
    }

    moveTo(...xy) {
        this.add('M', xy);
    }

    lineTo(...xy) {
        this.add('L', xy);
    }

    bezierCurveTo(...xy) {
        this.add('C', xy);
    }
}
