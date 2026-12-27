# The rack on the desk

`rack.py` models and renders the rack of the intro; `compose.py` puts it into `public/art/`. The app needs neither.

The desks must be those from before this rack, as its shadow is drawn over them: they are in the history, at `88fea2c`.

```bash
python3.13 -m venv /tmp/rack && /tmp/rack/bin/pip install numpy pillow bpy==5.3.1 --extra-index-url https://download.blender.org/pypi/
mkdir -p /tmp/rack/desks
for n in macintosh macintosh-tall; do git show 88fea2c:public/art/$n.webp > /tmp/rack/desks/$n.webp; done
for v in wide tall; do
  /tmp/rack/bin/python art/rack/rack.py $v /tmp/rack/r_$v.png 2 64
  /tmp/rack/bin/python art/rack/compose.py /tmp/rack /tmp/rack/desks $v /tmp/rack/$v.png
done
cwebp -q 90 -m 6 -sharp_yuv /tmp/rack/wide.png -o public/art/macintosh.webp
cwebp -q 90 -m 6 -sharp_yuv /tmp/rack/tall.png -o public/art/macintosh-tall.webp
```

The lights that blink are dark in the picture. `rack.py` writes where they are next to it, in `r_wide.json` and `r_tall.json`: that goes into `lights` of `src/themes/night-desk/desk.json`, and `intro.css` lights them.

It renders on a Mac with Metal; elsewhere change `METAL` in `rack.py`.
