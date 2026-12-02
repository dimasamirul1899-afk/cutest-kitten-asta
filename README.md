# Cutest Kitten Asta

[![make.fun](https://make.fun/badge/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115.svg)](https://make.fun/bounty/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115)
[![Rank](https://make.fun/badge/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115/dimasamirul1899-afk/cutest-kitten-asta/rank.svg)](https://make.fun/bounty/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115)
[![Reward](https://make.fun/badge/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115/dimasamirul1899-afk/cutest-kitten-asta/reward.svg)](https://make.fun/bounty/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115)

Entry for the [Cutest Kitten Picture Showdown](https://make.fun/bounty/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115) on make.fun.

## The picture

A tiny ginger kitten peeking out of a teal teacup on a sunny morning table:
big glossy eyes, pink ears, little paws draped over the rim, its tail curled
on the saucer, a ball of pink yarn beside the cup, steam curling up and one
butterfly drifting by. The whole picture is drawn in code — no photos, no
assets, no network.

## Run

```sh
node main.ts [output-dir]   # default /output, writes entry.png
```

`main.ts` (Node 22+) contains a small self-contained software renderer:
vector shapes (ellipses, bezier blobs, strokes, gradients) drawn into a
1024×1024 pixel buffer, encoded to PNG with the Node standard library only
(`node:zlib`). No external dependencies, no Chromium, no network, no secrets.
Output is deterministic — every run produces the exact same PNG bytes.

Gate: PNG, 1024×1024 px, under 1 MiB.

## License

MIT
