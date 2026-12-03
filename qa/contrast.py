# qa/contrast.py   usage: python qa/contrast.py files/style.css
# Reads the three theme token blocks and prints WCAG contrast ratios.
import re, sys

css = open(sys.argv[1] if len(sys.argv) > 1 else "files/style.css", encoding="utf-8").read()


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lum(c):
    f = lambda v: v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (f(x / 255) for x in c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


mix = lambda fg, bg, a: tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3))

for theme in ("noir", "abyss", "paper"):
    block = re.search(r'\[data-theme="%s"\]\s*\{(.*?)\n\}' % theme, css, re.S).group(1)
    v = dict(re.findall(r"--([\w-]+):\s*([^;]+);", block))
    panel, bg = rgb(v["panel"]), rgb(v["bg"])
    a = float(v["untyped"])
    toks = {k[4:]: rgb(x) for k, x in v.items() if k.startswith("tok-") and x.startswith("#")}
    print(f"\n== {theme}  (untyped opacity {a})")
    for name, c in toks.items():
        un = ratio(mix(c, panel, a), panel)
        flag = "  <-- below 3:1" if un < 3 else ""
        print(f"  tok-{name:5s} untyped {un:4.1f}   typed {ratio(c, panel):4.1f}{flag}")
    print(
        f"  ink-2/bg {ratio(rgb(v['ink-2']), bg):.1f}   ink-3/bg {ratio(rgb(v['ink-3']), bg):.1f}"
        f"   accent/bg {ratio(rgb(v['accent']), bg):.1f}   wrong chip {ratio(rgb(v['err-fg']), rgb(v['err-bg'])):.1f}"
    )
