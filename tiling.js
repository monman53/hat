// Drawing of large tilings on a canvas.
//
// A side can have a curve instead of a straight line. It is given for a side from (0, 0) to
// (1, 0), as a list of [x, y] for lines and [x1, y1, x2, y2, x, y] for Bezier curves.

// Adds the side from p to q to a Path2D or anything with the same methods, which is at p.
// If it is turned, it has the curve that the side from q to p would have.
const addSide = (path, p, q, curve, turned = false) => {
    if (!curve) {
        path.lineTo(q[0], q[1]);
        return;
    }
    const [from, to] = turned ? [q, p] : [p, q];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const add = (...points) => {
        const xy = [];
        for (let i = 0; i < points.length; i += 2) {
            xy.push(from[0] + points[i] * dx - points[i + 1] * dy, from[1] + points[i] * dy + points[i + 1] * dx);
        }
        xy.length > 2 ? path.bezierCurveTo(...xy) : path.lineTo(...xy);
    };
    if (!turned) {
        curve.forEach(segment => add(...segment));
        return;
    }
    for (let i = curve.length - 1; i >= 0; i--) {
        const end = i ? curve[i - 1].slice(-2) : [0, 0];
        const [x1, y1, x2, y2] = curve[i];
        curve[i].length > 2 ? add(x2, y2, x1, y1, ...end) : add(...end);
    }
};

// What to draw of a tiling: every corner and every side once, although tiles share them.
// tiles: { corners, marked }, where corners that are the same have the same key.
// Every second side of a tile is turned, see addSide.
const buildTiling = (tiles, getKey) => {
    const nodes = [];
    const indices = new Map();
    const sides = new Map();
    const marked = [];
    for (const tile of tiles) {
        const corners = tile.corners.map(node => {
            const key = getKey(node);
            if (!indices.has(key)) {
                indices.set(key, nodes.length);
                nodes.push(node);
            }
            return indices.get(key);
        });
        corners.forEach((from, i) => {
            const to = corners[(i + 1) % corners.length];
            sides.set(Math.min(from, to) * 2 ** 26 + Math.max(from, to), i % 2 ? [to, from] : [from, to]);
        });
        if (tile.marked) {
            marked.push(corners);
        }
    }
    return { nodes, lines: joinSides([...sides.values()], nodes.length), marked };
};

// Lines of many sides are faster to draw than single sides. A line is a list of
// [node, turned], where turned is about the side that leads to the node.
const joinSides = (sides, nodeCount) => {
    const sidesAt = Array.from({ length: nodeCount }, () => []);
    sides.forEach(([from, to], i) => {
        sidesAt[from].push(i);
        sidesAt[to].push(i);
    });
    const used = new Uint8Array(sides.length);
    const lines = [];
    for (let i = 0; i < sides.length; i++) {
        if (used[i]) {
            continue;
        }
        let node = sides[i][0];
        const line = [[node, false]];
        // Not too long, so that lines out of sight can be left out
        for (let next = i; next !== undefined && line.length < 25; next = sidesAt[node].find(side => !used[side])) {
            used[next] = 1;
            const [from, to] = sides[next];
            const turned = node == to;
            node = turned ? from : to;
            line.push([node, turned]);
        }
        lines.push(line);
    }
    return lines;
};

class TilingRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.context = canvas.getContext('2d');
        this.made = {};
    }

    clear() {
        this.context.setTransform(1, 0, 0, 1, 0, 0);
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // The paths do not depend on the view, so moving and zooming only draws them again
    makePaths(tiling, points, curve) {
        if (this.made.tiling == tiling && this.made.points == points && this.made.curve == curve) {
            return;
        }
        const marked = new Path2D();
        for (const corners of tiling.marked) {
            marked.moveTo(...points[corners[0]]);
            corners.forEach((from, i) =>
                addSide(marked, points[from], points[corners[(i + 1) % corners.length]], curve, i % 2 == 1));
            marked.closePath();
        }
        const chunks = [];
        // How far curves can be away from the corners. The unit is a side, at most 1 long
        const margin = 1 + Math.max(0, ...(curve ?? []).flat().map(Math.abs));
        for (let i = 0; i < tiling.lines.length; i += 16) {
            const path = new Path2D();
            const box = [Infinity, Infinity, -Infinity, -Infinity];
            for (const line of tiling.lines.slice(i, i + 16)) {
                let last = points[line[0][0]];
                path.moveTo(...last);
                line.forEach(([node, turned], k) => {
                    const [x, y] = points[node];
                    box[0] = Math.min(box[0], x - margin);
                    box[1] = Math.min(box[1], y - margin);
                    box[2] = Math.max(box[2], x + margin);
                    box[3] = Math.max(box[3], y + margin);
                    if (k) {
                        addSide(path, last, points[node], curve, turned);
                    }
                    last = points[node];
                });
            }
            chunks.push({ path, box });
        }
        this.made = { tiling, points, curve, marked, chunks };
    }

    // Fits the canvas to the view { cx, cy, scale, width, height } with y up.
    // ratio is the number of pixels of the canvas per pixel of the view.
    setView({ cx, cy, scale, width, height }, ratio, background) {
        const { canvas, context } = this;
        const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
        if (canvas.width != w || canvas.height != h) {
            canvas.width = w;
            canvas.height = h;
        }
        this.clear();
        if (background) {
            context.fillStyle = background;
            context.fillRect(0, 0, w, h);
        }
        const s = scale * ratio;
        context.setTransform(s, 0, 0, -s, w / 2 - cx * s, h / 2 + cy * s);
        context.lineCap = context.lineJoin = 'round';
    }

    // dots: whether to draw the corners
    draw({ tiling, points, curve = null, view, color, markedColor, background, dots = false, ratio = window.devicePixelRatio || 1 }) {
        this.makePaths(tiling, points, curve);
        this.setView(view, ratio, background);
        const { context } = this;
        const { cx, cy, scale, width, height } = view;
        context.fillStyle = markedColor;
        context.fill(this.made.marked);

        const [halfWidth, halfHeight] = [width / 2 / scale, height / 2 / scale];
        const isVisible = ([x0, y0, x1, y1]) =>
            x0 < cx + halfWidth && x1 > cx - halfWidth && y0 < cy + halfHeight && y1 > cy - halfHeight;
        context.strokeStyle = color;
        context.lineWidth = 0.1;
        for (const { path, box } of this.made.chunks) {
            if (isVisible(box)) {
                context.stroke(path);
            }
        }
        if (dots) {
            context.fillStyle = color;
            context.beginPath();
            for (const [x, y] of points) {
                if (isVisible([x - 1, y - 1, x + 1, y + 1])) {
                    context.moveTo(x + 0.15, y);
                    context.arc(x, y, 0.15, 0, 2 * Math.PI);
                }
            }
            context.fill();
        }
    }

    // Single tiles on top of each other, as { points, fill, stroke }
    drawTiles({ tiles, overlap, overlapColor, view, background, ratio }) {
        this.setView(view, ratio, background);
        const { context } = this;
        context.lineWidth = 0.1;
        for (const { points, fill, stroke } of tiles) {
            const path = new Path2D();
            points.forEach(([x, y]) => path.lineTo(x, y));
            path.closePath();
            context.fillStyle = fill;
            context.fill(path);
            context.strokeStyle = stroke;
            context.stroke(path);
        }
        context.globalAlpha = 0.8;
        context.fillStyle = overlapColor;
        context.fill(new Path2D(overlap));
        context.globalAlpha = 1;
    }
}
