import sys, trimesh, numpy as np
sc = trimesh.load(sys.argv[1], force='scene')
print('scene bounds', sc.bounds.round(3))
for node in sc.graph.nodes_geometry:
    T, gname = sc.graph[node]
    g = sc.geometry[gname].copy(); g.apply_transform(T)
    g.merge_vertices()
    comps = g.split(only_watertight=False, repair=False)
    print(f'== {node} geom={gname} faces={len(g.faces)} comps={len(comps)} bounds={g.bounds.round(3).tolist()}')
    rows=[]
    for c in comps:
        b=c.bounds; ext=b[1]-b[0]; ctr=(b[0]+b[1])/2
        rows.append((len(c.faces),ctr.round(3).tolist(),ext.round(3).tolist()))
    rows.sort(key=lambda r:-r[0])
    for r in rows[:40]: print('  ',r)
