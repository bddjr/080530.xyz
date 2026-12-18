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


def path_data(d):
    path = pathops.Path()
    parse_path(d, path.getPen())
    return path


def number(value):
    return float(value[:-1])/100 if value.endswith('%') else float(value)


def rgb(color):
    if color.lower() == 'white':
        return (255, 255, 255)
    assert color.startswith('#'), f'Unsupported gradient colour: {color}'
    code = color[1:]
    if len(code) == 3:
        code = ''.join(c*2 for c in code)
    return tuple(bytes.fromhex(code))


def hex_color(color):
    return '#' + bytes(round(max(0, min(255, c))) for c in color).hex()


def vml_angle(x,y):
    # VML measures from bottom to top, in the path's normalized bounding box.
    return round((270-math.degrees(math.atan2(y,x)))%360,3)%360


def gradient_stops(gradient):
    # The bundled SVGs use the default objectBoundingBox/pad gradient space.
    assert gradient.get('gradientUnits', 'objectBoundingBox') == 'objectBoundingBox'
    assert gradient.get('spreadMethod', 'pad') == 'pad'
    assert not gradient.get('gradientTransform')
    return [(number(stop.get('offset', '0')), (*rgb(stop.get('stop-color')), float(stop.get('stop-opacity', 1))))
            for stop in gradient]


def sample(stops, position):
    if position <= stops[0][0]:
        return stops[0][1]
    for (a, c), (b, d) in zip(stops, stops[1:]):
        if position < b:
            return tuple(x+(y-x)*(position-a)/(b-a) for x,y in zip(c,d))
    return stops[-1][1]


def filled_path(path, t, color, opacity):
    if path and opacity > 0:
        pen = PathPen(t)
        path.draw(pen)
        if pen.ops:
            return [' '.join(pen.ops), color, 'none', 0, round(opacity, 4)]


def linear_fill(gradient, outline, t, stops):
    """Map an SVG gradient into VML's angle and bounds-relative stop positions."""
    left, top, right, bottom = outline.bounds
    x1, y1, x2, y2 = (number(gradient.get(k, default)) for k, default in
                        (('x1','0'), ('y1','0'), ('x2','1'), ('y2','0')))
    dx, dy = x2-x1, y2-y1
    length = dx*dx + dy*dy
    if not length or left == right or top == bottom:
        return hex_color(stops[-1][1][:3]), None
    inv = t.translate(left, top).scale(right-left, bottom-top).inverse()
    # An SVG vector is measured in normalized object space, including after rotation.
    gx, gy = (inv.xx*dx+inv.xy*dy)/length, (inv.yx*dx+inv.yy*dy)/length
    bias = ((inv.dx-x1)*dx+(inv.dy-y1)*dy)/length
    l, u, r, b = outline.transform(*t).bounds
    values = [gx*x+gy*y+bias for x in (l,r) for y in (u,b)]
    low, high = min(values), max(values)
    if high-low < 1e-8:
        return hex_color(sample(stops, low)[:3]), None
    # gx/gy are screen-space slopes. VML stretches its unit-square gradient
    # to the path's bounds, so compensate for the transformed width and height.
    angle = vml_angle(gx*(r-l),gy*(b-u))
    knots = [(low, sample(stops, low))]+[(at,c) for at,c in stops if low < at < high]+[(high, sample(stops, high))]
    return [3, angle, [[round(100*(at-low)/(high-low), 3), hex_color(c[:3])] for at,c in knots]], (gx,gy,bias,low,high)


def transparent_bands(outline, t, stops, axis, alpha):
    # VML supports two opacity stops. Use one gradient per interval for straight
    # highlights so the colour and transparency change smoothly within each strip.
    gx,gy,bias,low,high = axis
    norm = math.hypot(gx,gy)
    aligned = min(abs(gx),abs(gy)) < 1e-8
    angle = vml_angle(gx,gy)  # Only used for axis-aligned strips.
    rotate = Transform().rotate(-math.atan2(gy,gx))
    path = outline.transform(*t).transform(*rotate)
    _,u,_,b = path.bounds
    unrotate = rotate.inverse()
    points = [low,high]+[at for at,c in stops if low < at < high]
    if not aligned:
        # A rotated strip's bounding box extends past its gradient endpoints.
        points.extend(low+(high-low)*i/24 for i in range(1,24))
    points = sorted(set(points))
    for a,z in zip(points, points[1:]):
        c,d = sample(stops,a),sample(stops,z)
        if not (c[3] or d[3]):
            continue
        clip = pathops.Path()
        clip.moveTo((a-bias)/norm,u-1)
        clip.lineTo((z-bias)/norm,u-1)
        clip.lineTo((z-bias)/norm,b+1)
        clip.lineTo((a-bias)/norm,b+1)
        clip.close()
        part = pathops.op(path,clip,pathops.PathOp.INTERSECTION)
        if aligned and part:
            # The outline may not occupy the entire interval at its ends.
            l,_,r,_ = part.bounds
            c,d = sample(stops,l*norm+bias),sample(stops,r*norm+bias)
            fill = [3,angle,[[0,hex_color(c[:3])],[100,hex_color(d[:3])]],
                    [round(c[3]*alpha,4),round(d[3]*alpha,4)]]
            layer = filled_path(part,unrotate,fill,1)
        else:
            rgba = sample(stops,(a+z)/2)
            layer = filled_path(part,unrotate,hex_color(rgba[:3]),rgba[3]*alpha)
        if layer:
            yield layer


def ellipse(x,y,rx,ry):
    return path_data(f'M{x-rx},{y}a{rx},{ry} 0 1 0 {2*rx},0a{rx},{ry} 0 1 0 {-2*rx},0Z')


def radial_layers(outline, gradient, t, stops, alpha):
    # Native VML radial gradients follow a box, not the rotated SVG ellipse.
    left, top, right, bottom = outline.bounds
    width, height = right-left, bottom-top
    x = left+width*number(gradient.get('cx', '.5'))
    y = top+height*number(gradient.get('cy', '.5'))
    r = number(gradient.get('r', '.5'))
    steps = max(5,min(16,round(max(width,height)/5)))
    old_alpha, old_color = 0, (0,0,0)
    for i in range(steps+1):
        s = 1-i/steps
        rgba = sample(stops, max(0,s-.5/steps) if i else 1)
        target = rgba[3]*alpha
        color = rgba[:3]
        if s == 0 or not target:
            continue
        if target == 1:
            opacity = 1
        else:
            # Translucent SVG fades used here grow more opaque toward the centre.
            opacity = (target-old_alpha)/(1-old_alpha)
            if opacity <= 0:
                continue
            color = tuple((target*v-(1-opacity)*old_alpha*u)/opacity for u,v in zip(old_color,color))
        if i == 0 and stops[-1][1][3] == 1:
            part = outline
        elif r and width and height:
            part = pathops.op(outline,ellipse(x,y,width*r*s,height*r*s),pathops.PathOp.INTERSECTION)
        else:
            continue
        layer = filled_path(part,t,hex_color(color),opacity)
        if layer:
            yield layer
            old_alpha,old_color = target,rgba[:3]


def blurred_fill(tag, node, outline, t, color, sigma, alpha):
    """Feather the SVG's blurred glows and shadows using nested vector contours."""
    old_alpha = 0
    if tag == 'ellipse':
        x,y,rx,ry = (float(node.get(k, 0)) for k in ('cx','cy','rx','ry'))
        # Limit the alpha of very thin ellipses, whose two blurred edges overlap.
        maximum = math.erf(min(rx,ry)/(sigma*math.sqrt(2)))
    else:
        maximum = 1
    for step in (2.1,1.4,.8,.25,-.35,-1,-1.8):
        target = min(maximum,.5*math.erfc(step/math.sqrt(2)))*alpha
        if target <= old_alpha:
            continue
        spread = step*sigma
        if tag == 'ellipse':
            if min(rx,ry)+spread <= 0:
                break
            part = ellipse(x,y,rx+spread,ry+spread)
        elif spread > 0:
            rim = pathops.Path(outline)
            rim.stroke(2*spread,pathops.LineCap.ROUND_CAP,pathops.LineJoin.ROUND_JOIN,4)
            rim.convertConicsToQuads(.1)
            part = pathops.op(outline,rim,pathops.PathOp.UNION)
        else:
            # An inner contour is hidden by the foreground shape on this shadow.
            part = outline
            target = alpha
        layer = filled_path(part,t,color,(target-old_alpha)/(1-old_alpha))
        if layer:
            yield layer
            old_alpha = target


def convert(root):
    refs = {n.get('id'): n for n in root.iter() if 'id' in n.attrib}
    paths = []

    def walk(node, t, style, alpha, filter_id=None):
        tag = node.tag.split('}')[-1]
        if tag in ('defs', 'title'):
            return
        style = {**style, **{k: node.get(k) for k in ('fill','stroke','stroke-width') if k in node.attrib}}
        t = transform(t, node.get('transform', ''))
        alpha *= float(node.get('opacity', 1))
        if 'filter' in node.attrib:
            filter_id = node.get('filter')[5:-1]
        if tag == 'use':
            ref = node.get('href') or node.get('{http://www.w3.org/1999/xlink}href')
            walk(refs[ref[1:]], t.translate(float(node.get('x',0)),float(node.get('y',0))), style, alpha, filter_id)
        elif tag in ('g', 'svg'):
            for child in node:
                walk(child, t, style, alpha, filter_id)
        else:
            d = geometry(tag, node)
            pen = PathPen(t)
            parse_path(d, pen)
            fill, stroke = style['fill'], style['stroke']
            if fill.startswith('url('):
                gradient = refs[fill[5:-1]]
                stops = gradient_stops(gradient)
                outline = path_data(d)
                if gradient.tag.endswith('radialGradient'):
                    paths.extend(radial_layers(outline,gradient,t,stops,alpha))
                    fill = 'none'
                else:
                    fill, axis = linear_fill(gradient,outline,t,stops)
                    if axis and any(c[3] != 1 for at,c in stops):
                        paths.extend(transparent_bands(outline,t,stops,axis,alpha))
                        fill = 'none'
            elif filter_id:
                assert stroke == 'none' and fill != 'none', 'Expected a solid SVG blur source'
                sigma = float(refs[filter_id][0].get('stdDeviation'))
                paths.extend(blurred_fill(tag,node,path_data(d),t,fill,sigma,alpha))
                fill = 'none'
            weight = round(float(style['stroke-width']) * math.hypot(t.xx,t.xy), 2)
            if fill != 'none' or stroke != 'none':
                paths.append([' '.join(pen.ops), fill, stroke, weight, round(alpha, 4)])

    walk(root, Transform(), {'fill':'none','stroke':'currentColor','stroke-width':'1.8'}, 1)
    return [list(map(int, root.get('viewBox').split()[2:])), paths]


def illustration(path):
    node = ET.parse(IE / 'images' / path).getroot()
    node.set('stroke','none')
    return convert(node)


party = (ROOT/'website/images/birthday-party.svg').read_text(encoding='utf8')
party = party.replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ').replace(' href=', ' xlink:href=')
(IE/'images/birthday-party.svg').write_text(party, encoding='utf8', newline='\n')
art = {name:illustration(path) for name,path in [('brand','favicon.svg'),('cake','birthday-cake.svg'),('gift','gift.svg'),('party','birthday-party.svg')]}
icons = [markup for markup in re.findall('<svg .*?</svg>', (ROOT/'website'/'index.html').read_text(encoding='utf8'), re.S)
         if 'id="art-prevMonth"' not in markup and 'id="art-nextMonth"' not in markup]
names = ['popper','rays','calendar','flag','heart','age','settings','system','light','dark','reset','chevron','clock','globe','github']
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
for name in ('prevMonth', 'nextMonth'):
    ie_icon = re.search(r'<svg\b(?=[^>]*\bid="art-' + name + r'")[^>]*>.*?</svg>', ie_page, re.S)
    art[name] = convert(ET.fromstring(ie_icon[0]))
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
