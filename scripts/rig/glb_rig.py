"""Build a rigged JET GLB: body + wheel_front + wheel_rear + kickstand, pivots at real axles.
Segmentation = connected components per material, classified by radial containment around axle."""
import sys, json, trimesh, numpy as np
from trimesh.graph import connected_component_labels
src, dst, report = sys.argv[1], sys.argv[2], sys.argv[3]
sc = trimesh.load(src, force='scene', process=False)
AX = {'wheel_front': (np.array([-0.435, 0.142]), 0.1425), 'wheel_rear': (np.array([0.435, 0.118]), 0.1185)}
ZMAX = 0.056
groups = {k: [] for k in ['body', 'wheel_front', 'wheel_rear', 'kickstand']}
log = {k: [] for k in groups}
for node in sc.graph.nodes_geometry:
    T, gname = sc.graph[node]
    g = sc.geometry[gname].copy(); g.apply_transform(T)
    lab_mesh = g.copy(); lab_mesh.merge_vertices(merge_tex=True, merge_norm=True)
    labels = connected_component_labels(lab_mesh.face_adjacency, node_count=len(lab_mesh.faces))
    assign = np.empty(len(g.faces), dtype=object)
    for lab in np.unique(labels):
        fidx = np.nonzero(labels == lab)[0]
        v = g.vertices[np.unique(g.faces[fidx])]
        cls = 'body'
        for k, (c, r) in AX.items():
            d = np.linalg.norm(v[:, :2] - c, axis=1)
            if d.max() <= r and np.abs(v[:, 2]).max() <= ZMAX:
                cls = k
        # kickstand: low, on -z side, between wheels
        b0, b1 = v.min(0), v.max(0)
        if cls == 'body' and b1[1] < 0.19 and b0[2] < -0.085 and b1[2] < -0.05 and -0.12 < b0[0] and b1[0] < 0.0 and len(fidx) > 50:
            cls = 'kickstand'
        assign[fidx] = cls
        if cls != 'body': log[cls].append({'mat': gname, 'faces': int(len(fidx)), 'min': b0.round(3).tolist(), 'max': b1.round(3).tolist()})
    for cls in groups:
        fidx = np.nonzero(assign == cls)[0]
        if len(fidx):
            sub = g.submesh([fidx], append=True, repair=False)
            sub.visual.material = g.visual.material
            groups[cls].append((gname, sub))
out = trimesh.Scene()
pivots = {}
for cls, items in groups.items():
    if cls.startswith('wheel'):
        c, r = AX[cls]; piv = np.array([c[0], c[1], 0.0])
    elif cls == 'kickstand' and items:
        allv = np.vstack([m.vertices for _, m in items]); i = allv[:, 1].argmax(); piv = allv[i].copy()
    else:
        piv = np.zeros(3)
    pivots[cls] = piv.round(4).tolist()
    M = trimesh.transformations.translation_matrix(piv)
    for j, (gname, m) in enumerate(items):
        m = m.copy(); m.apply_translation(-piv)
        out.add_geometry(m, node_name=f'{cls}__{j}', geom_name=f'{cls}__{gname}', parent_node_name=None, transform=M)
out.export(dst, include_normals=True)
json.dump({'pivots': pivots, 'radius': {k: v[1] for k, v in AX.items()}, 'axis': 'z', 'forward': '-x', 'parts': log}, open(report, 'w'), indent=1)
print({k: sum(len(m.faces) for _, m in v) for k, v in groups.items()}, pivots)
