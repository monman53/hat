// The curve of a side of the Spectre: a path from (0, 0) to (1, 0) through nodes { p, in, out }.
// in and out are the positions of the Bezier handles, if there are any. Nodes are never modified.
const side = (() => {
    const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const replace = (nodes, i, changes) => nodes.map((node, k) => k == i ? { ...node, ...changes } : node);
    const isEnd = (nodes, i) => i == 0 || i == nodes.length - 1;

    const straight = [{ p: [0, 0] }, { p: [1, 0] }];
    const sample = [{ p: [0, 0], out: [0.33, 0.6] }, { p: [1, 0], in: [0.67, -0.6] }];

    // The 4 control points of the segment after node i, also if it is straight
    const getControls = (nodes, i) => {
        const [a, b] = [nodes[i], nodes[i + 1]];
        return a.out || b.in ? [a.p, a.out ?? a.p, b.in ?? b.p, b.p] : [a.p, mix(a.p, b.p, 1 / 3), mix(a.p, b.p, 2 / 3), b.p];
    };
    const isStraight = (nodes, i) => !nodes[i].out && !nodes[i + 1].in;
    const at = ([p0, p1, p2, p3], t) => {
        const [p01, p12, p23] = [mix(p0, p1, t), mix(p1, p2, t), mix(p2, p3, t)];
        return mix(mix(p01, p12, t), mix(p12, p23, t), t);
    };

    // For addSide, null if it is just a straight line
    const toCurve = (nodes) => {
        const curve = nodes.slice(1).map((node, i) => {
            const [, c1, c2, p] = getControls(nodes, i);
            return isStraight(nodes, i) ? [...p] : [...c1, ...c2, ...p];
        });
        return curve.length == 1 && curve[0].length == 2 ? null : curve;
    };

    // The smooth node has its handles on one line
    const isSmooth = ({ p, in: i, out: o }) => {
        if (!i || !o) {
            return Boolean(i || o);
        }
        const cross = (i[0] - p[0]) * (o[1] - p[1]) - (i[1] - p[1]) * (o[0] - p[0]);
        const dot = (i[0] - p[0]) * (o[0] - p[0]) + (i[1] - p[1]) * (o[1] - p[1]);
        return Math.abs(cross) < 1e-3 * distance(p, i) * distance(p, o) && dot < 0;
    };

    const makeSmooth = (nodes, selected) => nodes.map((node, i) => {
        if (!selected.includes(i)) {
            return node;
        }
        const { p } = node;
        const [before, after] = [nodes[i - 1]?.p, nodes[i + 1]?.p];
        const [from, to] = [before ?? p, after ?? p];
        const length = distance(from, to) || 1;
        // The ends start at an angle, as a handle along the line would change nothing
        const angle = before && after ? 0 : Math.PI / 4;
        const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        const [dx, dy] = [ux * Math.cos(angle) - uy * Math.sin(angle), ux * Math.sin(angle) + uy * Math.cos(angle)];
        const handle = (other, sign) => {
            const r = sign * distance(p, other) / 3;
            return [p[0] + dx * r, p[1] + dy * r];
        };
        return { p, ...(before && { in: handle(before, -1) }), ...(after && { out: handle(after, 1) }) };
    });
    const makeCorner = (nodes, selected) => nodes.map((node, i) => selected.includes(i) ? { p: node.p } : node);

    // The ends stay where they are
    const moveNodes = (nodes, selected, [dx, dy]) => nodes.map((node, i) => {
        if (!selected.includes(i) || isEnd(nodes, i)) {
            return node;
        }
        const move = (q) => q && [q[0] + dx, q[1] + dy];
        return { p: move(node.p), ...(node.in && { in: move(node.in) }), ...(node.out && { out: move(node.out) }) };
    });

    const moveHandle = (nodes, i, key, to, smooth) => {
        const { p } = nodes[i];
        const other = key == 'in' ? 'out' : 'in';
        const changes = { [key]: to };
        const length = distance(p, to);
        if (smooth && nodes[i][other] && length > 1e-9) {
            const r = distance(p, nodes[i][other]) / length;
            changes[other] = [p[0] - (to[0] - p[0]) * r, p[1] - (to[1] - p[1]) * r];
        }
        return replace(nodes, i, changes);
    };

    // Moves the point at t of the segment after node i by pulling its two handles
    const bend = (nodes, i, t, [dx, dy]) => {
        t = Math.min(0.9, Math.max(0.1, t));
        const [, c1, c2] = getControls(nodes, i);
        const [w1, w2] = [3 * t * (1 - t) ** 2, 3 * t * t * (1 - t)];
        const [k1, k2] = [(1 - t) / w1, t / w2]; // k1 * w1 + k2 * w2 = 1
        const smooth = [i, i + 1].map(k => nodes[k].in && nodes[k].out && isSmooth(nodes[k]));
        const bent = moveHandle(nodes, i, 'out', [c1[0] + dx * k1, c1[1] + dy * k1], smooth[0]);
        return moveHandle(bent, i + 1, 'in', [c2[0] + dx * k2, c2[1] + dy * k2], smooth[1]);
    };

    // A new node on the segment after node i, which keeps the shape
    const split = (nodes, i, t = 0.5) => {
        const [p0, p1, p2, p3] = getControls(nodes, i);
        const p = at([p0, p1, p2, p3], t);
        if (isStraight(nodes, i)) {
            return [...nodes.slice(0, i + 1), { p }, ...nodes.slice(i + 1)];
        }
        const [p01, p12, p23] = [mix(p0, p1, t), mix(p1, p2, t), mix(p2, p3, t)];
        return [
            ...nodes.slice(0, i), { ...nodes[i], out: p01 },
            { p, in: mix(p01, p12, t), out: mix(p12, p23, t) },
            { ...nodes[i + 1], in: p23 }, ...nodes.slice(i + 2),
        ];
    };
    const remove = (nodes, selected) => nodes.filter((_, i) => isEnd(nodes, i) || !selected.includes(i));

    // The nearest place on the path as { i, t, d }
    const nearest = (nodes, q) => {
        let best = null;
        for (let i = 0; i < nodes.length - 1; i++) {
            const controls = getControls(nodes, i);
            for (let k = 0; k <= 60; k++) {
                const d = distance(at(controls, k / 60), q);
                if (!best || d < best.d) {
                    best = { i, t: k / 60, d };
                }
            }
        }
        return best;
    };

    // Whether the outline of the tile meets itself, so that it is no tile anymore
    const corners = spectre.outline.map(spectre.toXY);
    const isCrossing = (nodes) => {
        const own = [[0, 0]];
        for (let i = 0; i < nodes.length - 1; i++) {
            const steps = isStraight(nodes, i) ? 1 : 16;
            for (let k = 1; k <= steps; k++) {
                own.push(at(getControls(nodes, i), k / steps));
            }
        }
        const pieces = [];
        corners.forEach((p, i) => {
            const q = corners[(i + 1) % corners.length];
            const [from, to] = i % 2 ? [q, p] : [p, q];
            const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
            const points = own.map(([x, y]) => [from[0] + x * dx - y * dy, from[1] + x * dy + y * dx]);
            if (i % 2) {
                points.reverse();
            }
            points.slice(1).forEach((b, k) => pieces.push([points[k], b]));
        });
        const turn = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        const count = pieces.length;
        for (let i = 0; i < count; i++) {
            const [a, b] = pieces[i];
            for (let k = i + 2; k < count; k++) {
                const [c, d] = pieces[k];
                if ((i == 0 && k == count - 1)
                    || Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0])
                    || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) {
                    continue;
                }
                if (turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0) {
                    return true;
                }
            }
        }
        return false;
    };

    const random = () => {
        const between = (a, b) => a + Math.random() * (b - a);
        for (let i = 0; i < 100; i++) {
            const count = Math.floor(between(0, 4));
            const inner = Array.from({ length: count }, (_, k) =>
                ({ p: [(k + 1 + between(-0.3, 0.3)) / (count + 1), between(-0.3, 0.3)] }));
            let nodes = [straight[0], ...inner, straight[1]];
            if (count == 0 || Math.random() < 0.8) {
                nodes = makeSmooth(nodes, nodes.map((_, k) => k));
                nodes = replace(nodes, 0, { out: [between(0.1, 0.4), between(-0.5, 0.5)] });
                nodes = replace(nodes, nodes.length - 1, { in: [between(0.6, 0.9), between(-0.5, 0.5)] });
            }
            if (!isCrossing(nodes)) {
                return nodes;
            }
        }
        return sample;
    };

    return {
        straight, sample, corners, distance, isEnd, isStraight, isSmooth, makeSmooth, makeCorner, moveNodes,
        moveHandle, bend, split, remove, nearest, isCrossing, random, toCurve,
    };
})();
