# -*- coding: utf-8 -*-
"""Build curated NEFU campus dataset from OpenStreetMap for the 3D explorer."""
import json, math, os, random, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'nefu_osm.json')
OUT = os.path.join(ROOT, 'src', 'data', 'campusData.js')
LAT0, LON0 = 45.7212, 126.6340
RECT = (-820.0, 420.0, -940.0, 480.0)  # xmin, xmax, ymin, ymax

def proj(lat, lon):
    return ((lon - LON0) * 111320.0 * math.cos(math.radians(LAT0)), (lat - LAT0) * 110540.0)

def r1(v): return round(float(v) + 0.0, 2)

# ----------------------------------------------------------------------------- geometry helpers
def clip_poly(poly, rect=RECT):
    xmin, xmax, ymin, ymax = rect
    def clip_edge(pts, inside, inter):
        out = []
        if not pts: return out
        prev = pts[-1]; pin = inside(prev)
        for cur in pts:
            cin = inside(cur)
            if cin:
                if not pin: out.append(inter(prev, cur))
                out.append(cur)
            elif pin:
                out.append(inter(prev, cur))
            prev, pin = cur, cin
        return out
    def ix(x):
        return lambda a, b: (x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
    def iy(y):
        return lambda a, b: (a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y)
    p = list(poly)
    p = clip_edge(p, lambda q: q[0] >= xmin, ix(xmin))
    p = clip_edge(p, lambda q: q[0] <= xmax, ix(xmax))
    p = clip_edge(p, lambda q: q[1] >= ymin, iy(ymin))
    p = clip_edge(p, lambda q: q[1] <= ymax, iy(ymax))
    return p

def clip_line(poly, rect=RECT):
    """Clip a polyline to rect; returns list of contiguous polylines."""
    xmin, xmax, ymin, ymax = rect
    polylines = []; cur = None; cur_end = None
    for a, b in zip(poly, poly[1:]):
        x0, y0 = a; x1, y1 = b
        dx, dy = x1 - x0, y1 - y0
        p = [-dx, dx, -dy, dy]; q = [x0 - xmin, xmax - x0, y0 - ymin, ymax - y0]
        u1, u2 = 0.0, 1.0; ok = True
        for pi, qi in zip(p, q):
            if abs(pi) < 1e-12:
                if qi < 0: ok = False; break
            else:
                t = qi / pi
                if pi < 0: u1 = max(u1, t)
                else: u2 = min(u2, t)
        if ok and u1 <= u2:
            s = (x0 + u1 * dx, y0 + u1 * dy); e = (x0 + u2 * dx, y0 + u2 * dy)
            if cur is not None and cur_end is not None and abs(cur_end[0] - s[0]) < 1e-6 and abs(cur_end[1] - s[1]) < 1e-6:
                cur.append(e); cur_end = e
            else:
                if cur is not None and len(cur) >= 2: polylines.append(cur)
                cur = [s, e]; cur_end = e
        else:
            if cur is not None and len(cur) >= 2: polylines.append(cur)
            cur = None; cur_end = None
    if cur is not None and len(cur) >= 2: polylines.append(cur)
    return polylines

def poly_area(poly):
    s = 0.0
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        s += x1 * y2 - x2 * y1
    return abs(s) * 0.5

def poly_centroid(poly):
    if not poly: return (0, 0)
    return (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly))

def convex_hull(pts):
    pts = sorted(set((round(x, 3), round(y, 3)) for x, y in pts))
    if len(pts) <= 1: return pts
    def cross(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo = []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    up = []
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]

def min_area_rect(poly):
    """Return oriented bounding rectangle (cx, cy, w, d, angle_deg) with w >= d."""
    hull = convex_hull(poly)
    if len(hull) < 3:
        xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
        return (sum(xs) / len(xs), sum(ys) / len(ys), max(xs) - min(xs), max(ys) - min(ys), 0.0)
    best = None
    n = len(hull)
    for i in range(n):
        x1, y1 = hull[i]; x2, y2 = hull[(i + 1) % n]
        ex, ey = x2 - x1, y2 - y1
        L = math.hypot(ex, ey)
        if L < 1e-6: continue
        ux, uy = ex / L, ey / L
        vx, vy = -uy, ux
        us = [p[0] * ux + p[1] * uy for p in hull]
        vs = [p[0] * vx + p[1] * vy for p in hull]
        area = (max(us) - min(us)) * (max(vs) - min(vs))
        if best is None or area < best[0]:
            best = (area, ux, uy, min(us), max(us), min(vs), max(vs))
    _, ux, uy, umin, umax, vmin, vmax = best
    vx, vy = -uy, ux
    cu, cv = (umin + umax) / 2, (vmin + vmax) / 2
    cx, cy = cu * ux + cv * vx, cu * uy + cv * vy
    w, d = umax - umin, vmax - vmin
    ang = math.degrees(math.atan2(uy, ux))
    if d > w:
        w, d = d, w; ang += 90.0
    while ang > 90: ang -= 180
    while ang <= -90: ang += 180
    return (cx, cy, w, d, ang)

def pip(pt, poly):
    x, y = pt; inside = False; n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi):
            inside = not inside
        j = i
    return inside

# ----------------------------------------------------------------------------- playable boundary (map coords, meters east / north)
PLAY_BOUNDARY = [
    (-576, 400), (-548, 374), (-430, 317), (-290, 247), (-212, 211), (-77, 145),
    (33, 91), (144, 38), (244, -15), (256, -130), (250, -236), (205, -330),
    (142, -455), (140, -710), (60, -755), (-330, -815), (-695, -800), (-695, -560),
    (-660, -500), (-529, -233), (-516, -207), (-537, -178), (-566, -140), (-567, -79),
    (-580, -22), (-601, 55), (-631, 170), (-611, 233), (-587, 314), (-584, 367)
]

def ellipse_poly(cx, cy, rx, ry, n=28, rot=0.0):
    out = []
    cr, sr = math.cos(rot), math.sin(rot)
    for i in range(n):
        a = 2 * math.pi * i / n
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((cx + x * cr - y * sr, cy + x * sr + y * cr))
    return out

# ----------------------------------------------------------------------------- load
raw = json.load(open(SRC, encoding='utf-8'))
els = raw['elements']

# ----------------------------------------------------------------------------- styles / overrides
HERO = {
    '东北林业大学 - 主楼': 'main',
    '东北林业大学图书馆 / A楼': 'library',
    '东北林业大学图书馆 / B楼': 'library',
    '文博楼 / 第三教学楼': 'museum',
    '丹青楼 / 第二教学楼': 'danqing',
    '锦绣楼 / 第一教学楼': 'jinxiu',
    '科学会堂': 'scienceHall',
    '东北林业大学成栋实验楼': 'chengdong',
    '俭德园': 'canteen',
    '红房子': 'redhouse',
    '东北林业大学体育馆': 'gym',
    '羽毛球馆-体育馆2': 'gymSmall',
}

# style, floors (even), floorH
OV = {
    '东北林业大学 - 主楼': ('cream', 6, 3.8),
    '锦绣楼 / 第一教学楼': ('cream', 6, 3.6),
    '丹青楼 / 第二教学楼': ('cream', 8, 3.5),
    '东北林业大学图书馆 / A楼': ('cream', 6, 3.6),
    '东北林业大学图书馆 / B楼': ('cream', 6, 3.6),
    '文博楼 / 第三教学楼': ('museumStone', 6, 3.5),
    '奥林学院': ('cream', 4, 3.6),
    '理学实验楼': ('white', 6, 3.4),
    '科学会堂': ('modern', 4, 3.8),
    '理学楼（未来技术学院）': ('white', 6, 3.3),
    '野生动物资源学院': ('cream', 6, 3.4),
    '东北林业大学体育馆': ('gym', 4, 5.0),
    '文法楼': ('cream', 4, 3.6),
    '专家公寓': ('cream', 4, 3.4),
    '逸夫教学楼': ('white', 6, 3.4),
    '逸夫实验楼': ('white', 6, 3.4),
    '工程楼': ('white', 4, 3.6),
    '交通学院': ('modern', 4, 3.8),
    '交通楼2': ('modern', 4, 3.6),
    '汽车工程技术中心': ('modern', 2, 4.0),
    '俭德园': ('cream', 4, 3.8),
    '东北林业大学成栋实验楼': ('modern', 6, 3.8),
    '羽毛球馆-体育馆2': ('gym', 2, 5.5),
    '红房子': ('redbrick', 2, 4.0),
    '行政楼': ('cream', 4, 3.6),
    '东北林业大学科技楼': ('modern', 8, 3.6),
    '东北林业大学-锦侨楼': ('redbrick', 4, 3.4),
    '木制品实验教学示范中心': ('redbrick', 2, 4.0),
    '东北林业大学家具学院': ('cream', 4, 3.6),
    '教学实验楼': ('white', 4, 3.4),
    '东北林业大学出版社': ('redbrick', 2, 3.6),
    '林大设计院': ('white', 2, 3.6),
    '东林建筑有限公司': ('white', 2, 3.6),
    '东北林业大学离退休教职工活动中心': ('redbrick', 2, 3.8),
    '第十学生公寓 / 10A': ('cream', 8, 3.0),
    '第十学生公寓 / 10B': ('cream', 8, 3.0),
    '第十一学生公寓': ('redbrick', 8, 3.0),
    '第十二学生公寓': ('redbrick', 8, 3.0),
    '第十三学生公寓': ('redbrick', 8, 3.0),
    '研究生公寓8号楼': ('cream', 8, 3.0),
    '第九学生公寓': ('cream', 8, 3.0),
    '9号楼': ('cream', 8, 3.0),
    '3号楼': ('redbrick', 6, 3.1),
    '4号楼': ('redbrick', 6, 3.1),
    '2号楼': ('redbrick', 6, 3.1),
    '0号楼': ('redbrick', 6, 3.1),
    '1号楼': ('redbrick', 6, 3.1),
    '5号楼': ('redbrick', 6, 3.1),
    '林风园6号楼': ('redbrick', 6, 3.1),
    '学生公寓19号楼': ('cream', 6, 3.1),
    '学生公寓20号楼': ('cream', 6, 3.1),
    '第七学生公寓': ('cream', 6, 3.1),
    '黑龙江省红十字(森工总)医院': ('hospital', 8, 3.6),
    '黑龙江中医药大学': ('modern', 8, 3.6),
    '黑龙江中医药大学体育馆': ('gym', 4, 5.0),
    '东北林业大学校医院': ('white', 4, 3.4),
    '门诊部': ('white', 4, 3.4),
}

CLEAN = {
    '东北林业大学 - 主楼': '主楼',
    '锦绣楼 / 第一教学楼': '锦绣楼',
    '丹青楼 / 第二教学楼': '丹青楼',
    '东北林业大学图书馆 / A楼': '图书馆 A 楼',
    '东北林业大学图书馆 / B楼': '图书馆 B 楼',
    '文博楼 / 第三教学楼': '文博楼',
    '理学楼（未来技术学院）': '理学楼',
    '东北林业大学成栋实验楼': '成栋实验楼',
    '羽毛球馆-体育馆2': '羽毛球馆',
    '东北林业大学体育馆': '体育馆',
    '第十学生公寓 / 10A': '第十学生公寓',
    '第十学生公寓 / 10B': '第十学生公寓',
    '东北林业大学-锦侨楼': '锦侨楼',
    '东北林业大学离退休教职工活动中心': '离退休活动中心',
    '黑龙江省红十字(森工总)医院': '森工总医院',
    # 学院更名：与东北林业大学现行学院名称保持一致
    '野生动物资源学院': '野生动物与自然保护地学院',
    '交通学院': '土木与交通学院',
    '东北林业大学家具学院': '家居与艺术设计学院',
}

def style_from_name(name, btype, area, idx):
    if name in OV: return OV[name]
    if btype in ('dormitory', 'apartments'):
        return ('redbrick' if idx % 3 == 0 else 'cream', 6, 3.1)
    if btype in ('residential', 'house', 'terrace'):
        f = 6 if area > 260 else 5
        return ('residential', f + (f % 2), 3.0)
    if btype == 'hospital':
        return ('hospital', 6, 3.5)
    if btype in ('commercial', 'retail', 'office', 'hotel'):
        return ('modern', 4, 3.8)
    if btype in ('university', 'college', 'school', 'kindergarten', 'yes', 'greenhouse', 'transportation'):
        if area > 1100: return ('white' if idx % 2 else 'cream', 4, 3.6)
        if area > 420: return ('cream' if idx % 2 else 'white', 4, 3.6)
        return ('redbrick', 2, 3.8)
    return ('residential', 4, 3.0)

def inside_play(x, y):
    return pip((x, y), PLAY_BOUNDARY)

def dist_to_boundary(x, y):
    d = 1e9
    n = len(PLAY_BOUNDARY)
    for i in range(n):
        ax, ay = PLAY_BOUNDARY[i]; bx, by = PLAY_BOUNDARY[(i + 1) % n]
        vx, vy = bx - ax, by - ay; L2 = vx * vx + vy * vy
        t = max(0, min(1, ((x - ax) * vx + (y - ay) * vy) / L2))
        px, py = ax + t * vx, ay + t * vy
        d = min(d, math.hypot(x - px, y - py))
    return d

# ----------------------------------------------------------------------------- buildings
buildings = []
for idx, e in enumerate(els):
    t = e.get('tags', {}); g = e.get('geometry', [])
    if 'building' not in t or len(g) < 3: continue
    poly = [proj(p['lat'], p['lon']) for p in g]
    cx, cy = poly_centroid(poly)
    if not (RECT[0] - 30 <= cx <= RECT[1] + 30 and RECT[2] - 30 <= cy <= RECT[3] + 30): continue
    if poly_area(poly) < 28: continue
    ox, oy, w, d, ang = min_area_rect(poly)
    name = t.get('name', '').strip()
    btype = t.get('building', 'yes')
    style, floors, floorH = style_from_name(name, btype, poly_area(poly), idx)
    if 'building:levels' in t and name not in OV:
        try:
            lv = int(float(t['building:levels']))
            lv = max(2, lv + (lv % 2))
            floors = lv
        except Exception: pass
    hero = HERO.get(name)
    height = round(floors * floorH, 2)
    if hero in ('main', 'library', 'museum', 'danqing', 'jinxiu', 'scienceHall', 'chengdong', 'canteen', 'redhouse', 'gym', 'gymSmall'):
        # collision/marker height, refined in 3D builders
        hero_h = {'main': 48, 'library': 26, 'museum': 25, 'danqing': 29, 'jinxiu': 24,
                  'scienceHall': 18, 'chengdong': 25, 'canteen': 16, 'redhouse': 9,
                  'gym': 24, 'gymSmall': 14}.get(hero, height)
    else:
        hero_h = height
    # decide if the building is a campus one (inside playable boundary)
    inside = inside_play(ox, oy)
    b = {
        'id': e['id'], 'name': CLEAN.get(name, name), 'fullName': name, 'type': btype,
        'poly': [[r1(x), r1(y)] for x, y in poly],
        'obb': {'x': r1(ox), 'y': r1(oy), 'w': r1(w), 'd': r1(d), 'a': r1(ang)},
        'style': style, 'floors': floors, 'floorH': floorH, 'h': hero_h,
        'hero': hero, 'inside': inside, 'area': round(poly_area(poly)),
    }
    if hero:
        b['style'] = {'main': 'cream', 'library': 'cream', 'museum': 'museumStone',
                      'danqing': 'cream', 'jinxiu': 'cream', 'scienceHall': 'modern',
                      'chengdong': 'modern', 'canteen': 'cream', 'redhouse': 'redbrick',
                      'gym': 'gym', 'gymSmall': 'gym'}.get(hero, style)
    buildings.append(b)

# ----------------------------------------------------------------------------- roads
ROAD_W = {
    'trunk': 15.0, 'trunk_link': 9.0, 'primary': 17.0, 'primary_link': 9.0, 'secondary': 13.0,
    'tertiary': 9.5, 'tertiary_link': 7.0, 'residential': 7.5, 'unclassified': 6.0, 'service': 4.6,
    'living_street': 5.0, 'pedestrian': 6.0, 'footway': 2.8, 'path': 2.4, 'steps': 3.2, 'cycleway': 2.6,
}
roads = []
for e in els:
    t = e.get('tags', {}); g = e.get('geometry', [])
    hw = t.get('highway')
    if not hw or hw not in ROAD_W or len(g) < 2: continue
    if t.get('area') == 'yes': continue
    pts = [proj(p['lat'], p['lon']) for p in g]
    segs = clip_line(pts, RECT)
    for seg in segs:
        if math.hypot(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]) < 1.0: continue
        elevated = 0
        if t.get('bridge') and t.get('layer'):
            try:
                lv = int(float(t['layer']))
                if lv >= 2: elevated = 2
                elif lv == 1 and hw in ('trunk', 'primary'): elevated = 1
            except Exception: pass
        kind = 'veh' if hw in ('trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'tertiary',
                               'tertiary_link', 'residential', 'unclassified', 'service', 'living_street') else 'ped'
        roads.append({
            'id': e['id'], 'name': t.get('name', ''), 'hw': hw, 'kind': kind, 'w': ROAD_W[hw],
            'bridge': bool(t.get('bridge')), 'el': elevated,
            'pts': [[r1(x), r1(y)] for x, y in seg],
        })

# ----------------------------------------------------------------------------- water, greens, sports
water = []; greens = []; sports = []; tree_rows = []; fountains = []
for e in els:
    t = e.get('tags', {}); g = e.get('geometry', [])
    if len(g) < 2: continue
    pts = [proj(p['lat'], p['lon']) for p in g]
    cx, cy = poly_centroid(pts)
    if not (RECT[0] - 40 <= cx <= RECT[1] + 40 and RECT[2] - 40 <= cy <= RECT[3] + 40): continue
    if t.get('natural') == 'water':
        cp = clip_poly(pts)
        if len(cp) >= 3 and poly_area(cp) > 25:
            water.append({'id': e['id'], 'name': t.get('name', '马家沟河'), 'poly': [[r1(x), r1(y)] for x, y in cp]})
    if t.get('natural') == 'tree_row':
        segs = clip_line(pts, RECT)
        for s in segs: tree_rows.append([[r1(s[0][0]), r1(s[0][1])], [r1(s[1][0]), r1(s[1][1])]])
    if t.get('amenity') == 'fountain':
        fountains.append({'x': r1(cx), 'y': r1(cy), 'poly': [[r1(x), r1(y)] for x, y in pts]})
    if ('landuse' in t and t['landuse'] in ('grass', 'forest', 'meadow', 'recreation_ground', 'village_green')) or \
       ('leisure' in t and t['leisure'] in ('park', 'garden')) or ('natural' in t and t['natural'] == 'wood'):
        cp = clip_poly(pts)
        if len(cp) >= 3 and poly_area(cp) > 30:
            if t.get('landuse') == 'forest' or t.get('natural') == 'wood':
                kind = 'wood'
            elif t.get('landuse') == 'grass' or t.get('leisure') in ('park', 'garden'):
                kind = 'grass'
            else: kind = 'meadow'
            greens.append({'id': e['id'], 'name': t.get('name', ''), 'kind': kind,
                           'poly': [[r1(x), r1(y)] for x, y in cp]})
    if t.get('leisure') in ('pitch', 'stadium', 'track'):
        cp = clip_poly(pts)
        if len(cp) >= 3 and poly_area(cp) > 20:
            sport = t.get('sport', '')
            nm = t.get('name', '')
            if 'sports' in t: pass
            sports.append({'id': e['id'], 'name': nm, 'sport': sport, 'leisure': t['leisure'],
                           'poly': [[r1(x), r1(y)] for x, y in cp],
                           'c': [r1(cx), r1(cy)]})

# curated lawns (drawn under paths, so they never hurt)
greens.append({'id': -1, 'name': '主楼前草坪', 'kind': 'lawn',
               'poly': [[r1(x), r1(y)] for x, y in ellipse_poly(-8, -108, 93, 46, 30)]})
greens.append({'id': -2, 'name': '文博楼前绿地', 'kind': 'lawn',
               'poly': [[r1(x), r1(y)] for x, y in ellipse_poly(-585, -650, 62, 32, 24, 0.09)]})
greens.append({'id': -3, 'name': '图书馆前绿地', 'kind': 'lawn',
               'poly': [[r1(x), r1(y)] for x, y in ellipse_poly(-300, -268, 42, 24, 22, -0.5)]})
greens.append({'id': -4, 'name': '锦绣楼东绿地', 'kind': 'lawn',
               'poly': [[r1(x), r1(y)] for x, y in ellipse_poly(-205, 128, 30, 25, 20)]})

# filter out sports outside our focus
KEEP_SPORTS = []
for s in sports:
    x, y = s['c']
    if (-720 < x < 300 and -830 < y < 360) and s['leisure'] in ('pitch', 'stadium'):
        KEEP_SPORTS.append(s)
sports = KEEP_SPORTS

# selected landmark labels for map modal
map_landmarks = []
for b in buildings:
    if b['inside'] and b['name']:
        map_landmarks.append({'x': b['obb']['x'], 'y': b['obb']['y'], 'name': b['name']})

out = {
    'meta': {'name': '东北林业大学', 'center': [LAT0, LON0], 'source': 'OpenStreetMap contributors'},
    'playBoundary': [[r1(x), r1(y)] for x, y in PLAY_BOUNDARY],
    'rect': list(RECT),
    'buildings': buildings, 'roads': roads, 'water': water, 'greens': greens,
    'sports': sports, 'treeRows': tree_rows, 'fountains': fountains,
    'landmarks': map_landmarks,
}

# write as ES module (compact JSON)
js = "// AUTO-GENERATED by scripts/build_campus_data.py from OpenStreetMap data (ODbL).\n// Map coordinates: x = meters east, y = meters north of campus reference point.\n"
js += "export const CAMPUS = " + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ";\n"
os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w', encoding='utf-8').write(js)
print('buildings', len(buildings), 'inside', sum(1 for b in buildings if b['inside']), 'heroes', sum(1 for b in buildings if b['hero']))
print('roads', len(roads), 'water', len(water), 'greens', len(greens), 'sports', len(sports), 'treeRows', len(tree_rows), 'fountains', len(fountains))
print('size KB', round(os.path.getsize(OUT) / 1024, 1))
for b in buildings:
    if b['hero']:
        print('HERO', b['hero'], b['name'], b['obb'], 'inside', b['inside'], 'h', b['h'])
print('inside named:')
for b in buildings:
    if b['inside'] and b['name']:
        print(' ', b['name'], b['style'], b['floors'], b['h'], '' if not b['hero'] else '[' + b['hero'] + ']')
