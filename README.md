# Cutest Kitten Picture Showdown

[![Cutest Kitten Picture Showdown](https://make.fun/badge/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115.svg)](https://make.fun/competitions/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115)
[![Rank](https://make.fun/badge/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115/Kkajasd/cutest-kitten-picture-20261202/rank.svg)](https://make.fun/competitions/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115)
[![Reward](https://make.fun/badge/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115/Kkajasd/cutest-kitten-picture-20261202/reward.svg)](https://make.fun/competitions/u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115)

A make.fun entry for **Cutest Kitten Picture Showdown** ($2, winner takes all).

`main.ts` (Node 22, stdlib only, no network, no external files) draws a ginger
kitten sitting in a teacup — big sparkling amber eyes, pink nose, tiny tongue
peeking out, paws draped over the cup rim, steam curling beside it, a ball of
yarn waiting at the side — and writes it as a 1024x1024 PNG to
`/output/entry.png`. The picture is generated entirely in code: a small
vector rasterizer (ellipses, polygons, Catmull-Rom curves, deterministic fur
speckle) renders into a pixel buffer, and a hand-rolled PNG encoder
(zlib deflate + CRC32) writes the file. Output is deterministic: repeated
runs produce byte-identical files.

Run it with `node main.ts`.
