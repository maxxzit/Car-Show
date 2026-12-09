"""Shrink a Forma GLB export with KHR_mesh_quantization (pure Python, no dependencies).

Positions -> int16 (normalized), normals -> int8 (normalized), indices -> uint16 where possible.
Each mesh gets its own dequantization transform on a child node, so the parent node names
and transforms (door_r, rim_0, ...) stay exactly as Forma exported them.

usage: python src/optimize_glb.py in.glb out.glb
"""
import json, math, struct, sys
from array import array

CT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    d = open(path, 'rb').read()
    magic, ver, total = struct.unpack_from('<III', d, 0)
    assert magic == 0x46546C67, 'not a GLB'
    off, js, bin_ = 12, None, b''
    while off < total:
        ln, typ = struct.unpack_from('<II', d, off)
        chunk = d[off + 8: off + 8 + ln]
        if typ == 0x4E4F534A: js = json.loads(chunk)
        elif typ == 0x004E4942: bin_ = chunk
        off += 8 + ln
    return js, bin_


def read_acc(js, bin_, i):
    a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]
    fmt, size = CT[a['componentType']]; n = NC[a['type']]
    stride = bv.get('byteStride', size * n)
    base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = []
    for k in range(a['count']):
        out.append(struct.unpack_from('<' + fmt * n, bin_, base + k * stride))
    return out


def main(src, dst):
    js, bin_ = read_glb(src)
    out = bytearray(); views = []; accs = []

    def add_view(data, stride=None, target=None):
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
        if stride: v['byteStride'] = stride
        if target: v['target'] = target
        out.extend(data); views.append(v); return len(views) - 1

    def add_acc(view, ctype, count, typ, normalized=False, mn=None, mx=None):
        a = {'bufferView': view, 'componentType': ctype, 'count': count, 'type': typ}
        if normalized: a['normalized'] = True
        if mn is not None: a['min'] = mn; a['max'] = mx
        accs.append(a); return len(accs) - 1

    mesh_xf = {}
    for mi, mesh in enumerate(js['meshes']):
        prims = [(p, read_acc(js, bin_, p['attributes']['POSITION'])) for p in mesh['primitives']]
        lo = [min(v[c] for _, ps in prims for v in ps) for c in range(3)]
        hi = [max(v[c] for _, ps in prims for v in ps) for c in range(3)]
        ctr = [(lo[c] + hi[c]) / 2 for c in range(3)]
        h = [max((hi[c] - lo[c]) / 2, 1e-4) for c in range(3)]
        mesh_xf[mi] = (ctr, h)
        for p, ps in prims:
            n = len(ps)
            pos = bytearray(); qmn = [32767] * 3; qmx = [-32767] * 3
            for v in ps:
                q = [max(-32767, min(32767, round((v[c] - ctr[c]) / h[c] * 32767))) for c in range(3)]
                for c in range(3): qmn[c] = min(qmn[c], q[c]); qmx[c] = max(qmx[c], q[c])
                pos += struct.pack('<hhhh', q[0], q[1], q[2], 0)
            # min/max are stored as the raw integer values (what three.js and validators expect)
            p['attributes']['POSITION'] = add_acc(add_view(bytes(pos), 8, 34962), 5122, n, 'VEC3', True, qmn, qmx)
            if 'NORMAL' in p['attributes']:
                nr = bytearray()
                for v in read_acc(js, bin_, p['attributes']['NORMAL']):
                    w = [v[c] * h[c] for c in range(3)]          # normals in the squashed local frame
                    L = math.sqrt(sum(x * x for x in w)) or 1.0
                    q = [max(-127, min(127, round(x / L * 127))) for x in w]
                    nr += struct.pack('<bbbb', q[0], q[1], q[2], 0)
                p['attributes']['NORMAL'] = add_acc(add_view(bytes(nr), 4, 34962), 5120, n, 'VEC3', True)
            for k in [k for k in p['attributes'] if k not in ('POSITION', 'NORMAL')]:
                del p['attributes'][k]
            if 'indices' in p:
                idx = [t[0] for t in read_acc(js, bin_, p['indices'])]
                if max(idx) < 65535:
                    p['indices'] = add_acc(add_view(array('H', idx).tobytes(), None, 34963), 5123, len(idx), 'SCALAR')
                else:
                    p['indices'] = add_acc(add_view(array('I', idx).tobytes(), None, 34963), 5125, len(idx), 'SCALAR')

    # move each mesh onto a child node that carries the dequantization transform
    for node in list(js['nodes']):
        if 'mesh' not in node: continue
        mi = node.pop('mesh'); ctr, h = mesh_xf[mi]
        child = {'name': node.get('name', 'mesh') + '_geo', 'mesh': mi, 'translation': ctr, 'scale': h}
        js['nodes'].append(child)
        node.setdefault('children', []).append(len(js['nodes']) - 1)

    js['accessors'] = accs; js['bufferViews'] = views
    while len(out) % 4: out.append(0)
    js['buffers'] = [{'byteLength': len(out)}]
    for key in ('extensionsUsed', 'extensionsRequired'):
        js[key] = sorted(set(js.get(key, [])) | {'KHR_mesh_quantization'})
    jb = json.dumps(js, separators=(',', ':')).encode()
    jb += b' ' * ((4 - len(jb) % 4) % 4)
    glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(out))
    glb += struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
    open(dst, 'wb').write(glb)
    print(f'{src} -> {dst}: {len(glb)} bytes')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
