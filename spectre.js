// The Spectre: Tile(1, 1), where all 14 sides have the same length, with curved sides.
// See "A chiral aperiodic monotile" by Smith, Myers, Kaplan and Goodman-Strauss.
//
// All sides point in one of 12 directions, so every corner is an integer combination of
// 1, w, z and w*z, where w turns by 60 and z by 30 degrees: [p, q, r, s] = p + q*w + (r + s*w)*z
const spectre = (() => {
    const add = (v, w) => v.map((x, i) => x + w[i]);
    const sub = (v, w) => v.map((x, i) => x - w[i]);
    const mirror = ([p, q, r, s]) => [-p - q, q, -r, r + s]; // x to -x
    const turn = (v, steps) => { // of 30 degrees
        for (let i = (steps % 12 + 12) % 12; i > 0; i--) {
            const [p, q, r, s] = v;
            v = [-s, r + s, p, q];
        }
        return v;
    };
    const cos30 = Math.sqrt(3) / 2;
    const toXY = ([p, q, r, s]) => [p + q / 2 + r * cos30, q * cos30 + r / 2 + s];

    // Directions of the sides, in steps of 30 degrees. All sides have the same curve, but every
    // second one has it turned by 180 degrees. This way it always fits the neighbor's side.
    const outline = [[0, 0, 0, 0]];
    for (const direction of [0, 10, 1, 3, 0, 2, 5, 7, 4, 6, 6, 8, 11]) {
        outline.push(add(outline.at(-1), turn([1, 0, 0, 0], direction)));
    }

    // Where a tile is: mirrored if flip, then turned, then moved
    const place = ({ flip, steps, move }, point) => add(turn(flip ? mirror(point) : point, steps), move);
    const compose = (s, t) => ({
        flip: s.flip != t.flip,
        steps: s.steps + (s.flip ? -t.steps : t.steps),
        move: place(s, t.move),
    });
    const identity = { flip: false, steps: 0, move: [0, 0, 0, 0] };
    const flipAll = { ...identity, flip: true };

    // Every cluster consists of these clusters, and is mirrored
    const rules = {
        Gamma: ['Pi', 'Delta', null, 'Theta', 'Sigma', 'Xi', 'Phi', 'Gamma'],
        Delta: ['Xi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
        Theta: ['Psi', 'Delta', 'Pi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
        Lambda: ['Psi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
        Xi: ['Psi', 'Delta', 'Pi', 'Phi', 'Sigma', 'Psi', 'Phi', 'Gamma'],
        Pi: ['Psi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Psi', 'Phi', 'Gamma'],
        Sigma: ['Xi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Pi', 'Lambda', 'Gamma'],
        Phi: ['Psi', 'Delta', 'Psi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
        Psi: ['Psi', 'Delta', 'Psi', 'Phi', 'Sigma', 'Psi', 'Phi', 'Gamma'],
    };
    const mapRules = (f) => Object.fromEntries(Object.entries(rules).map(([name, rule]) => [name, f(rule, name)]));
    // How the 2nd to 8th cluster are put next to the one before:
    // turn against it, its corner that is touched, own corner that touches
    const joints = [[2, 3, 1], [0, 2, 0], [2, 3, 1], [2, 3, 1], [0, 2, 0], [2, 3, 1], [-4, 3, 3]];

    // The tiles after some substitutions as { flip, steps, move, odd }. Few tiles are odd:
    // they are turned by an odd number of steps against all others.
    const construct = (iteration) => {
        const tile = { ...identity, odd: false };
        // Gamma is a pair of tiles
        let clusters = mapRules((_, name) =>
            name == 'Gamma' ? [tile, { flip: false, steps: 1, move: outline[8], odd: true }] : [tile]);
        let quad = [3, 5, 7, 11].map(i => outline[i]);
        for (let i = 0; i < iteration; i++) {
            const places = [identity];
            for (const [turned, from, to] of joints) {
                const steps = places.at(-1).steps + turned;
                const touched = place(places.at(-1), quad[from]);
                places.push({ flip: false, steps, move: sub(touched, turn(quad[to], steps)) });
            }
            const mirrored = places.map(p => compose(flipAll, p));
            clusters = mapRules(rule => rule.flatMap((name, k) => name === null ? []
                : clusters[name].map(t => ({ ...compose(mirrored[k], t), odd: t.odd }))));
            quad = [[6, 2], [5, 1], [3, 2], [0, 1]].map(([k, corner]) => place(mirrored[k], quad[corner]));
        }
        // All tiles have the same handedness. Show the one of the editor
        return clusters.Delta.map(t => t.flip ? { ...compose(flipAll, t), odd: t.odd } : t);
    };

    return { outline, construct, place, toXY };
})();
