"""Rebuild IE path data inside legacy.js with `python scripts/build_vectors.py` (fontTools, skia-pathops)."""
import json
import math
from pathlib import Path
import re
from xml.etree import ElementTree as ET

import pathops
from fontTools.misc.transform import Transform
from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
IE = ROOT / 'website' / 'ie'


class PathPen(BasePen):
    """Expand arcs and quadratic segments into absolute cubic coordinates."""
    def __init__(self, transform):
        super().__init__(None)
        self.transform = transform
        self.ops = []

    def point(self, p):
        return ','.join(str(round(10*x)) for x in self.transform.transformPoint(p))

    def _moveTo(self, p):
        self.ops.append('m ' + self.point(p))

    def _lineTo(self, p):
        self.ops.append('l ' + self.point(p))

    def _curveToOne(self, a, b, c):
        self.ops.append('c ' + ','.join(map(self.point, (a, b, c))))

    def _closePath(self):
        self.ops.append('x')


def geometry(tag, node):
    def get(key, default=0):
        return float(node.get(key, default))
    if tag == 'path':
        return node.get('d')
    if tag in ('circle', 'ellipse'):
        x, y = get('cx'), get('cy')
        rx, ry = get('rx', get('r')), get('ry', get('r'))
        return f'M{x-rx},{y}a{rx},{ry} 0 1 0 {2*rx},0a{rx},{ry} 0 1 0 {-2*rx},0Z'
    if tag == 'rect':
        x, y = get('x'), get('y')
        w, h, r = get('width'), get('height'), get('rx')
        return (f'M{x+r},{y}h{w-2*r}q{r},0 {r},{r}v{h-2*r}q0,{r} {-r},{r}'
                f'h{2*r-w}q{-r},0 {-r},{-r}v{2*r-h}q0,{-r} {r},{-r}Z')
    raise ValueError(tag)


def transform(t, value):
    for name, args in re.findall(r'(\w+)\(([^)]+)\)', value):
        params = list(map(float, re.split('[, ]+', args)))
        if name == 'rotate':
            x, y = params[1:] or [0, 0]
            t = t.translate(x, y).rotate(math.radians(params[0])).translate(-x, -y)
        elif name in ('scale', 'translate'):
            t = getattr(t, name)(*params)
        else:
            raise ValueError(name)
    return t


def faded_ellipse(node, gradient, transform, alpha):
    """Approximate a radial fade with translucent VML-compatible solid paths."""
    cx, cy = float(node.get('cx', 0)), float(node.get('cy', 0))
    steps = 16
    previous = 0
    for i in range(1, steps + 1):
        radius = 1 - (i - .5) / steps
        scale = transform.translate(cx, cy).scale(radius).translate(-cx, -cy)
        pen = PathPen(scale)
        parse_path(geometry('ellipse', node), pen)
        target = i / steps * alpha * float(gradient[0].get('stop-opacity', 1))
        # Composite each layer over the preceding ones to preserve the centre alpha.
        opacity = (target - previous) / (1 - previous)
        yield [' '.join(pen.ops), gradient[0].get('stop-color'), 'none', 0, round(opacity, 4)]
        previous = target


def heart_layers(node, gradient, transform, alpha):
    """Clip highlight contours before rotating each heart. VML radial fills are box-shaped."""
    outline = pathops.Path()
    parse_path(node.get('d'), outline.getPen())
    left, top, right, bottom = outline.bounds
    width, height = right-left, bottom-top
    x = left + width*float(gradient.get('cx'))
    y = top + height*float(gradient.get('cy'))
    radius = float(gradient.get('r'))
    split = float(gradient[1].get('offset'))
    colors = [bytes.fromhex(stop.get('stop-color')[1:]) for stop in gradient]
    for i in range(24, 0, -1):
        t = i/24
        if i == 24:
            layer = outline
        else:
            ellipse = pathops.Path()
            rx, ry = width*radius*t, height*radius*t
            parse_path(f'M{x-rx},{y}a{rx},{ry} 0 1 0 {2*rx},0a{rx},{ry} 0 1 0 {-2*rx},0Z', ellipse.getPen())
            layer = pathops.op(outline, ellipse, pathops.PathOp.INTERSECTION)
        pen = PathPen(transform)
        layer.draw(pen)
        index = int(t >= split)
        mix = (t-split)/(1-split) if index else t/split
        color = bytes(round(a+(b-a)*mix) for a,b in zip(colors[index],colors[index+1]))
        yield [' '.join(pen.ops), '#'+color.hex(), 'none', 0, alpha]


def convert(root):
    refs = {n.get('id'): n for n in root.iter() if 'id' in n.attrib}
    paths = []

    def walk(node, t, style, alpha):
        tag = node.tag.split('}')[-1]
        if tag in ('defs', 'title'):
            return
        style = {**style, **{k: node.get(k) for k in ('fill','stroke','stroke-width') if k in node.attrib}}
        t = transform(t, node.get('transform', ''))
        alpha *= float(node.get('opacity', 1))
        if tag == 'use':
            ref = node.get('href') or node.get('{http://www.w3.org/1999/xlink}href')
            walk(refs[ref[1:]], t.translate(float(node.get('x',0)),float(node.get('y',0))), style, alpha)
        elif tag in ('g', 'svg'):
            for child in node:
                walk(child, t, style, alpha)
        else:
            pen = PathPen(t)
            parse_path(geometry(tag, node), pen)
            fill, stroke = style['fill'], style['stroke']
            if fill.startswith('url('):
                gradient = refs[fill[5:-1]]
                stops = [n.get('stop-color') for n in gradient]
                radial = gradient.tag.endswith('radialGradient')
                if tag == 'path' and gradient.get('id') == 'pink':
                    paths.extend(heart_layers(node, gradient, t, alpha))
                    return
                if (tag == 'ellipse' and radial and len(gradient) == 2 and
                        gradient[-1].get('stop-opacity') == '0' and stroke == 'none'):
                    paths.extend(faded_ellipse(node, gradient, t, alpha))
                    return
                vertical = float(gradient.get('y2',0)) > .5
                fill = [2 if radial else int(vertical), stops[0], stops[len(stops)//2], stops[-1]]
            if 'filter' in node.attrib:
                alpha *= .4
            weight = round(float(style['stroke-width']) * math.hypot(t.xx,t.xy), 2)
            paths.append([' '.join(pen.ops), fill, stroke, weight, round(alpha, 2)])

    walk(root, Transform(), {'fill':'none','stroke':'currentColor','stroke-width':'1.8'}, 1)
    return [list(map(int, root.get('viewBox').split()[2:])), paths]


def illustration(path):
    node = ET.parse(IE / 'images' / path).getroot()
    node.set('stroke','none')
    return convert(node)


art = {name:illustration(path) for name,path in [('brand','favicon.svg'),('cake','birthday-cake.svg'),('gift','gift.svg')]}
icons = re.findall('<svg .*?</svg>', (ROOT/'website'/'index.html').read_text(encoding='utf8'), re.S)
names = ['rays','calendar','flag','heart','age','settings','system','light','dark','reset','chevron','clock','globe','github']
assert len(icons) == len(names)
for name, markup in zip(names, icons):
    if name == 'system':  # Only the modern homepage offers the system theme.
        continue
    svg = ET.fromstring(markup)
    if name in ('github','heart'):
        svg.set('stroke','none')
    art[name] = convert(svg)
ie_page = (IE/'index.html').read_text(encoding='utf8')
ie_icon = re.search(r'id="art-ie"[^>]*>(<svg .*?</svg>)', ie_page, re.S)
art['ie'] = convert(ET.fromstring(ie_icon[1]))
generated = ['var birthdayVectors = {']
for i, (name, (size, shapes)) in enumerate(art.items()):
    if i:
        generated[-1] += ','
    generated.append('  "'+name+'": ['+json.dumps(size)+', [')
    generated.append(',\n'.join('    '+json.dumps(shape, separators=(',',':')) for shape in shapes)+'\n  ]]')
generated.append('};')

draw_path = IE / 'js' / 'legacy.js'
draw = draw_path.read_text(encoding='utf8')
pattern = re.compile(r'(// BEGIN GENERATED VECTORS\n).*?(\n// END GENERATED VECTORS)', re.S)
draw, replacements = pattern.subn(lambda match: match.group(1) + '\n'.join(generated) + match.group(2), draw, count=1)
assert replacements == 1, 'legacy.js vector markers are missing'
draw_path.write_text(draw, encoding='utf8', newline='\n')
