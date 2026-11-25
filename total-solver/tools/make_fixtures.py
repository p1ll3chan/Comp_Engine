"""Regenerate tests/fixtures/pyfea.json by running the original Python solvers in All_Solvers_Dir.

Only cases where the originals are valid are recorded (horizontal 2D beams; 3D frames).
Usage: python3 tools/make_fixtures.py
"""
import contextlib, io, json, sys, types
from pathlib import Path
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2] / 'All_Solvers_Dir'
for name in ('matplotlib', 'matplotlib.pyplot', 'mpl_toolkits', 'mpl_toolkits.mplot3d'):
    try:
        __import__(name)
    except ImportError:
        m = types.ModuleType(name); m.Axes3D = None; sys.modules[name] = m
sys.path[:0] = [str(ROOT / 'PyFEA-2D'), str(ROOT / 'PyFEA-3D')]
import fea_solver as f2, fea_solver_3d as f3

out = {}
with contextlib.redirect_stdout(io.StringIO()):
    s, n = f2.create_simply_supported_beam(4.0, 200e9, 1e-4, .01, 20)
    s.apply_point_load(n[7], force_v=-10000, moment=2500); s.solve()
    out['beam2d'] = [[k.displacement_v, k.rotation] for k in n]
    s, n = f3.create_3d_frame(4, 3, 2.5, 200e9, 80e9, .02, 8e-5, 5e-5, 1.5e-4)
    s.apply_3d_load(n['top_101'], force_x=-2000, force_y=-8000, force_z=-1500, moment_z=900); s.solve_3d()
    out['frame3d'] = [k.get_displacements().tolist() for k in s.nodes]
    out['frame3d_members'] = [[s.nodes.index(e.node_i), s.nodes.index(e.node_j)] for e in s.elements]
    out['frame3d_xyz'] = [[k.x, k.y, k.z] for k in s.nodes]
    out['frame3d_forces'] = [s.elements[k].get_element_forces(s.U_global)['local_forces'].tolist() for k in range(len(s.elements))]
path = Path(__file__).resolve().parents[1] / 'tests/fixtures/pyfea.json'
path.write_text(json.dumps(out))
