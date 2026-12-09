"""Generate the Forma GT outer body as a watertight lofted mesh (OBJ).

Forma's loft only accepts convex-ish sections from its own expression language,
so the sculpted cross-sections (fender crests higher than the hood, tucked
sills, tumblehome) are built here and loaded into Forma with load().
Axes: X forward, Y left, Z up, metres.
"""
import math, os, sys

def pchip(keys):
    xs = [k[0] for k in keys]; ys = [k[1] for k in keys]
    n = len(xs)
    h = [xs[i+1]-xs[i] for i in range(n-1)]
    d = [(ys[i+1]-ys[i])/h[i] for i in range(n-1)]
    m = [0.0]*n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n-1):
        if d[i-1]*d[i] <= 0: m[i] = 0.0
        else:
            w1, w2 = 2*h[i]+h[i-1], h[i]+2*h[i-1]
            m[i] = (w1+w2)/(w1/d[i-1]+w2/d[i])
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(j for j in range(n-1) if xs[j] <= x)
        t = (x-xs[i])/h[i]
        h00 = 2*t**3-3*t**2+1; h10 = t**3-2*t**2+t; h01 = -2*t**3+3*t**2; h11 = t**3-t**2
        return h00*ys[i]+h10*h[i]*m[i]+h01*ys[i+1]+h11*h[i]*m[i+1]
    return f

# keys listed rear -> front (x ascending)
W  = pchip([(-2.46,0.70),(-2.36,0.86),(-2.15,0.95),(-1.7,0.995),(-1.45,1.0),(-1.0,0.985),(-0.45,0.93),(0.3,0.91),(1.0,0.945),(1.5,0.975),(1.9,0.955),(2.2,0.88),(2.34,0.74),(2.43,0.52)])
ZB = pchip([(-2.46,0.26),(-2.3,0.17),(-2.0,0.145),(2.0,0.145),(2.3,0.17),(2.43,0.22)])
ZC = pchip([(-2.46,0.80),(-2.36,0.88),(-2.1,0.905),(-1.6,0.885),(-1.3,0.86),(-1.05,0.62),(-0.75,0.5),(0.55,0.5),(0.85,0.6),(1.02,0.72),(1.3,0.68),(1.8,0.6),(2.1,0.53),(2.3,0.46),(2.43,0.37)])
ZF = pchip([(-2.46,0.80),(-2.36,0.885),(-2.0,0.93),(-1.45,0.94),(-0.9,0.88),(-0.3,0.8),(0.5,0.76),(1.0,0.755),(1.5,0.79),(1.85,0.75),(2.1,0.66),(2.3,0.52),(2.43,0.38)])
ZM = pchip([(-2.46,0.5),(0,0.47),(2.0,0.42),(2.43,0.3)])  # shoulder (widest) height

def chaikin(pts, it):
    for _ in range(it):
        out = []
        n = len(pts)
        for i in range(n):
            a = pts[i]; b = pts[(i+1) % n]
            out.append((0.75*a[0]+0.25*b[0], 0.75*a[1]+0.25*b[1]))
            out.append((0.25*a[0]+0.75*b[0], 0.25*a[1]+0.75*b[1]))
        pts = out
    return pts

def resample(pts, n):
    seg = [math.dist(pts[i], pts[(i+1) % len(pts)]) for i in range(len(pts))]
    L = sum(seg); out = []; acc = 0.0; i = 0
    for k in range(n):
        target = L*k/n
        while acc + seg[i] < target:
            acc += seg[i]; i += 1
        t = (target-acc)/seg[i] if seg[i] else 0
        a = pts[i]; b = pts[(i+1) % len(pts)]
        out.append((a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t))
    return out

def section(x, N=128):
    w, zb, zc, zf, zm = W(x), ZB(x), ZC(x), ZF(x), ZM(x)
    zf = max(zf, zc)
    zm = min(zm, zb + 0.75*(zf-zb))
    wf = w - 0.14
    half = [(0.0, zb), (w*0.55, zb), (w-0.06, zb+0.02), (w-0.015, zb+0.09),
            (w, zm), (w-0.01, zm+0.6*(zf-zm)), (wf+0.06, zf-0.012), (wf, zf),
            (wf*0.55, zc+0.35*(zf-zc)), (0.0, zc)]
    # closed loop: right side (y<0) bottom->top, then left side top->bottom
    loop = [(-y, z) for (y, z) in half] + [(y, z) for (y, z) in reversed(half[1:-1])]
    loop = chaikin(loop, 4)
    # rotate start to the bottom-centre point for consistent ring correspondence
    # exact start: where the bottom edge crosses y=0 going toward -y
    n = len(loop)
    for i in range(n):
        a = loop[i]; b = loop[(i+1) % n]
        if a[0] >= 0 > b[0] and a[1] < zb + 0.05:
            t = a[0]/(a[0]-b[0])
            p = (0.0, a[1]+(b[1]-a[1])*t)
            loop = [p] + loop[i+1:] + loop[:i+1]
            break
    else:
        raise RuntimeError("no bottom crossing at x")
    return resample(loop, N)


NOSE_X, NOSE_D = 2.43, 0.045
MOUTH = dict(zc=0.29, hy=0.38, hz=0.046, r=0.046)
MOUTH_D = 0.065

def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x-e0)/(e1-e0)))
    return t*t*(3-2*t)

def mouth_sdf(y, z, hy=None, hz=None):
    m = MOUTH; hy = hy or m["hy"]; hz = hz or m["hz"]; r = m["r"]
    qx = abs(y)-hy+r; qz = abs(z-m["zc"])-hz+r
    return math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - r

def mouth_mask(y, z):
    return smoothstep(0.008, -0.004, mouth_sdf(y, z))

def nose_ring():
    return [(NOSE_X, y, z) for (y, z) in section(NOSE_X)]

def dome_x(y, z):
    """x of the (un-recessed) nose dome surface at (y, z)."""
    ring = nose_ring(); n = len(ring)
    cy = sum(p[1] for p in ring)/n; cz = sum(p[2] for p in ring)/n
    dy, dz = y-cy, z-cz; rp = math.hypot(dy, dz)
    if rp < 1e-9: return NOSE_X + NOSE_D
    ang = math.atan2(dz, dy); best = None
    for i in range(n):
        a = ring[i]; b = ring[(i+1) % n]
        ax, az = a[1]-cy, a[2]-cz; bx, bz = b[1]-cy, b[2]-cz
        # ray (cos, sin)*t intersect segment a->b
        c, s_ = math.cos(ang), math.sin(ang)
        den = c*(bz-az) - s_*(bx-ax)
        if abs(den) < 1e-12: continue
        t = (ax*(bz-az) - az*(bx-ax))/den
        u = (ax*s_ - az*c)/den
        if t > 0 and -1e-9 <= u <= 1+1e-9:
            best = t if best is None else min(best, t)
    sc = min(1.0, rp/best)
    return NOSE_X + NOSE_D*math.sqrt(max(0.0, 1-sc*sc))

def slab_obj(path, hy, hz, front_off, thick, ny=72, nz=10):
    """Closed thin slab following the recessed mouth floor, front face at floor+front_off."""
    zc = MOUTH["zc"]
    ys = [-hy + 2*hy*i/ny for i in range(ny+1)]
    def half(y):
        e = abs(y) - (hy - hz)
        return hz if e <= 0 else max(0.004, math.sqrt(max(hz*hz - e*e, 0.0)))
    floor = lambda y, z: dome_x(y, z) - MOUTH_D
    V = []; F = []
    def idx(side, i, k): return side*(ny+1)*(nz+1) + i*(nz+1) + k
    for side, off in ((0, front_off), (1, front_off-thick)):
        for y in ys:
            h = half(y)
            for k in range(nz+1):
                z = zc - h + 2*h*k/nz
                V.append((floor(y, z)+off, y, z))
    for i in range(ny):
        for k in range(nz):
            a, b, c, d = idx(0,i,k), idx(0,i+1,k), idx(0,i+1,k+1), idx(0,i,k+1)
            F += [(a, b, c), (a, c, d)]
            a, b, c, d = idx(1,i,k), idx(1,i+1,k), idx(1,i+1,k+1), idx(1,i,k+1)
            F += [(a, c, b), (a, d, c)]
    def strip(pairs):
        for (p0, p1) in pairs:
            F.append((idx(0,*p0), idx(1,*p0), idx(1,*p1))); F.append((idx(0,*p0), idx(1,*p1), idx(0,*p1)))
    strip([((i,0),(i+1,0)) for i in range(ny)])
    strip([((i+1,nz),(i,nz)) for i in range(ny)])
    strip([((0,k+1),(0,k)) for k in range(nz)])
    strip([((ny,k),(ny,k+1)) for k in range(nz)])
    with open(path, "w") as f:
        for v in V: f.write("v %.5f %.5f %.5f\n" % v)
        for fc in F: f.write("f %d %d %d\n" % (fc[0]+1, fc[1]+1, fc[2]+1))
    print("wrote", path, len(V), "verts", len(F), "faces")

def grille_fins(path, hy=0.366, hz=0.036, pitch=0.024, t=0.0035, depth=0.022, front_off=0.028):
    """Crosshatch grille: vertical fins + 3 horizontal bars, each a small closed box on the mouth floor."""
    zc = MOUTH["zc"]; V = []; F = []
    def half(y):
        e = abs(y) - (hy - hz)
        return hz if e <= 0 else max(0.0, math.sqrt(max(hz*hz - e*e, 0.0)))
    def boxv(x0, x1, y0, y1, z0, z1):
        b = len(V)
        for x in (x0, x1):
            for y in (y0, y1):
                for z in (z0, z1): V.append((x, y, z))
        # vertex index = b + ix*4 + iy*2 + iz
        q = lambda ix, iy, iz: b + ix*4 + iy*2 + iz
        for quad in [(q(0,0,0),q(0,1,0),q(0,1,1),q(0,0,1)), (q(1,0,0),q(1,0,1),q(1,1,1),q(1,1,0)),
                     (q(0,0,0),q(0,0,1),q(1,0,1),q(1,0,0)), (q(0,1,0),q(1,1,0),q(1,1,1),q(0,1,1)),
                     (q(0,0,0),q(1,0,0),q(1,1,0),q(0,1,0)), (q(0,0,1),q(0,1,1),q(1,1,1),q(1,0,1))]:
            a, b2, c, d = quad; F.append((a, b2, c)); F.append((a, c, d))
    floor = lambda y, z: dome_x(y, z) - MOUTH_D
    n = int(2*hy/pitch)
    fy = []
    for i in range(n+1):
        y = -hy + 0.012 + i*(2*hy-0.024)/n
        h = half(y) - 0.004
        if h < 0.006: continue
        xf = floor(y, zc) + front_off
        boxv(xf-depth, xf, y-t/2, y+t/2, zc-h, zc+h)
        fy.append(y)
    # horizontal bars: one short segment per cell, between neighbouring fins (no overlap)
    for k in (-1, 0, 1):
        z = zc + k*hz*0.55
        for y0, y1 in zip(fy[:-1], fy[1:]):
            ya, yb = y0+t/2+0.0003, y1-t/2-0.0003
            ym = (ya+yb)/2
            if abs(z-zc) > half(ym)-0.008: continue
            xf = floor(ym, z) + front_off - 0.003
            boxv(xf-depth+0.006, xf, ya, yb, z-t/2, z+t/2)
    with open(path, "w") as f:
        for v in V: f.write("v %.5f %.5f %.5f\n" % v)
        for fc in F: f.write("f %d %d %d\n" % (fc[0]+1, fc[1]+1, fc[2]+1))
    print("wrote", path, len(V), "verts", len(F), "faces")

def main(path):
    xs = []
    x0, x1 = -2.46, 2.43
    n = 90
    for i in range(n+1):
        t = i/n
        t = 0.5-0.5*math.cos(math.pi*t)  # denser at the ends
        xs.append(x0+(x1-x0)*t)
    rings = []
    for x in xs:
        rings.append([(x, y, z) for (y, z) in section(x)])
    # shrink the end rings toward their centroid to round the nose and tail
    def shrink(ring, s):
        cy = sum(p[1] for p in ring)/len(ring); cz = sum(p[2] for p in ring)/len(ring)
        return [(p[0], cy+(p[1]-cy)*s, cz+(p[2]-cz)*s) for p in ring]
    # elliptical domes close the nose and tail; contours evenly spaced so the
    # front face has enough vertices to sculpt the intake mouth into it
    MF, MR = 30, 12
    front_extra = [(NOSE_D*math.sqrt(1-(1-k/(MF+0.6))**2), 1-k/(MF+0.6)) for k in range(1, MF+1)]
    rear_extra = [(0.06*math.sqrt(1-(1-k/(MR+0.6))**2), 1-k/(MR+0.6)) for k in range(1, MR+1)]
    fr = rings[-1]; rr = rings[0]
    n_main = len(rings)
    for dx, s in front_extra:
        r = shrink(fr, s); rings.append([(p[0]+dx, p[1], p[2]) for p in r])
    for dx, s in rear_extra:
        r = shrink(rr, s); rings.insert(0, [(p[0]-dx, p[1], p[2]) for p in r])
    # sculpt the intake mouth: push dome vertices back inside the mouth outline
    first_dome = len(rear_extra) + n_main
    for j in range(first_dome, len(rings)):
        rings[j] = [(p[0]-MOUTH_D*mouth_mask(p[1], p[2]), p[1], p[2]) for p in rings[j]]
    N = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = []
    for j in range(len(rings)-1):
        for i in range(N):
            a = j*N+i; b = j*N+(i+1) % N; c = (j+1)*N+(i+1) % N; d = (j+1)*N+i
            faces.append((a, d, c)); faces.append((a, c, b))
    # caps
    def cap(ring_idx, flip):
        ring = rings[ring_idx]
        cx = sum(p[0] for p in ring)/N; cy = sum(p[1] for p in ring)/N; cz = sum(p[2] for p in ring)/N
        verts.append((cx, cy, cz)); c = len(verts)-1
        base = ring_idx*N
        for i in range(N):
            a = base+i; b = base+(i+1) % N
            faces.append((c, b, a) if not flip else (c, a, b))
    cap(0, True)
    cap(len(rings)-1, False)
    with open(path, "w") as f:
        f.write("# Forma GT body\n")
        for v in verts: f.write("v %.5f %.5f %.5f\n" % v)
        for fc in faces: f.write("f " + " ".join(str(i+1) for i in fc) + "\n")
    print("wrote", path, len(verts), "verts", len(faces), "faces")

if __name__ == "__main__":
    main(sys.argv[1])
    d = os.path.dirname(os.path.abspath(sys.argv[1]))
    slab_obj(os.path.join(d, "grille_back.obj"), 0.372, 0.04, 0.002, 0.004, ny=96)
    grille_fins(os.path.join(d, "grille_mesh.obj"))
