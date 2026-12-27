# Hat Tiling

Play with the **hat**, the aperiodic monotile, in your browser: one shape that tiles the plane, but never in a repeating pattern.

**<https://monman53.github.io/hat/>**

![A tiling grown by substitution, with the mirrored hats in blue](docs/substitution.png)

## Features

**Substitution** grows a tiling step by step.

- Change the side lengths of the tile and move through the whole family of shapes, from the chevron over the hat to the comet
- The tiling stays in place while its shape changes: the common scaling and rotation are cancelled, which can be switched off to see them
- Show the exact coordinates of the corners

**Free** is a board to place hats by hand.

- Hats can also be put where they do not fit, to find out why
- Hints show in red where hats overlap, and which hats are out of line with the others

![Placing hats by hand, with hints](docs/free.png)

**Spectre** is about the tile that needs no mirrored copies.

- Draw the curve of its sides on the right and see the tiling follow on the left
- Every curve fits: all 14 sides have the same one, turned by 180° on every second side
- A warning appears when the outline crosses itself

The button at the top right of the picture shares what is in sight as a PNG image, in all modes.

## Usage

It works with a mouse and on touch screens, where a double-tap is a double-click.

| | |
| --- | --- |
| Move the view | Drag the background |
| Zoom | Scroll, or pinch |
| Add a hat | Double-click an empty place |
| Move a hat | Drag it |
| Rotate | Turn the knob, or R / Shift+R |
| Flip | Double-click the hat, or F |
| Duplicate, delete | D, Delete |
| Select more | Ctrl-click or Shift-click, or the Select more button |
| Undo, redo | Ctrl+Z, Ctrl+Shift+Z |

The curve of the Spectre is edited like this:

| | |
| --- | --- |
| Bend the line | Drag it |
| Add a point | Double-click the line |
| Switch between corner and smooth | Double-click a point |
| Bend one side of a point alone | Alt-drag its handle |
| Move the view | Shift-drag |
| Random curve | R |

Hats without a hint are not always part of a tiling of the whole plane: the hints only check overlaps and alignment.

## How it works

Corners are stored as `a·A + b·B`, where `A` and `B` have integer coordinates in a basis at 60°. Everything is exact until it is drawn, for every shape at once. The tile has sides of length `a` and `√3·b` with `b = 1 - a`: `a = 0` is the chevron, `0.5` the hat, `0.75` the turtle and `1` the comet.

Over a large patch, `B` stays close to `c·A` as complex numbers, with `c = (3 - i√15) / 4`. This value was found numerically. Changing `a` therefore scales and rotates the tiling by `a + (1 - a)·c`, and dividing by it keeps the tiling in place.

The sides of the hat cannot be curved like this. With its mirrored copies, every side would have to be its own mirror image, so only straight sides fit.

Tilings are drawn on a canvas, everything that can be dragged is SVG.

## Development

There is no build step. Serve the folder and open it:

```sh
python3 -m http.server
```

Built with Vue.

## References

The hat was discovered by David Smith and presented in:

- David Smith, Joseph Samuel Myers, Craig S. Kaplan and Chaim Goodman-Strauss, [An aperiodic monotile](https://arxiv.org/abs/2303.10798), 2023
- The same authors, [A chiral aperiodic monotile](https://arxiv.org/abs/2305.17743), 2023, about the Spectre
- Michael Baake, Franz Gähler and Lorenzo Sadun, [Dynamics and topology of the Hat family of tilings](https://arxiv.org/abs/2305.05639), 2023

## License

[MIT](LICENSE)
