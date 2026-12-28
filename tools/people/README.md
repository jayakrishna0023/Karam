# How the two people are made

These scripts turn MakeHuman's base body, face shapes, skins, hair and clothes into the small files in `public/people`.
All of that source material is in the public domain (CC0), from https://github.com/makehumancommunity (the `makehuman-assets` and `mpfb2` projects).

1. Install `numpy`, `scipy` and `Pillow`.
2. Put MakeHuman's `3dobjs`, `rigs` and `targets` in `tools/human`, and the asset pack's `skins`, `hair`, `clothes`, `eyebrows`, `eyelashes`, `eyes` and `teeth` in `tools/pack`.
3. Change faces and builds in `people.py`.
4. From this folder: `python bake.py ../../public/people him her`, `python tex.py ../../public/people him her hair`, `python tex2.py ../../public/people`

`src/people.js` adds the jewellery, patterns, hair locks and props in the browser.
