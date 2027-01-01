# Deux bouquets de feuilles de platane, modélisés puis photographiés à plat : lumière (creux sombres), relief, découpe.
# nice -n 10 blender -b --factory-startup --python platane.py -- <dossier>   →  lumiere.png et relief.png (1024 × 512, 16 bits)
# puis : python3 -I texture.py <dossier> public/assets/shared/feuillage/platane.webp (versionné : GitHub n'a pas Blender)
import bpy, math, random, sys, time
from mathutils import Matrix, Vector
SORTIE = sys.argv[sys.argv.index('--') + 1]
random.seed(7)
R = random.uniform

def contour():
    """Feuille à cinq lobes dentés, pétiole à l'origine, pointe vers +Y, largeur proche de 1."""
    pts = []
    lobes = [(-112, .50), (-56, .80), (0, 1.0), (56, .80), (112, .50)]
    for i, (a, r) in enumerate(lobes):
        for da, k in ((-17, .62), (-10, .80), (-7, .74), (0, 1), (7, .74), (10, .80), (17, .62)):
            pts.append((a + da, r * k))
        if i < 4:
            pts.append(((a + lobes[i + 1][0]) / 2, .40))
    return [(math.sin(math.radians(a)) * r * .62, .22 + math.cos(math.radians(a)) * r * .62) for a, r in pts]

FORME = contour()
verts, faces, teintes = [], [], []

def feuille(base, axe, face, taille):
    """base : attache ; axe : vers la pointe ; face : normale voulue."""
    cx = -1 if base.x < 0 else 1; c = base + axe.normalized() * taille * .6
    if (c.x - cx) ** 2 + c.z ** 2 > .80 ** 2: return  # rien ne déborde sur le bouquet voisin
    y = axe.normalized(); z = (face - y * face.dot(y)).normalized(); x = y.cross(z)
    m = Matrix((x, y, z)).transposed()
    pli, courbe, t = R(.10, .38), R(-.25, .35), R(.34, .62)
    i0 = len(verts)
    for px, py in [(0, .22)] + FORME:
        verts.append(base + m @ Vector((px, py, pli * abs(px) - courbe * py * py)) * taille)
        teintes.append(t * (.86 if (px, py) == (0, .22) else 1.06))
    n = len(FORME)
    for k in range(n - 1):
        faces.append((i0, i0 + 1 + k, i0 + 2 + k))
    faces.append((i0, i0 + n, i0 + 1))

def tige(a, b, r):
    d = (b - a).normalized(); u = d.orthogonal().normalized(); v = d.cross(u); i0 = len(verts)
    for p, rr in ((a, r), (b, r * .6)):
        for k in range(4):
            verts.append(p + (u * math.cos(k * math.pi / 2) + v * math.sin(k * math.pi / 2)) * rr); teintes.append(.16)
    for k in range(4):
        faces.append((i0 + k, i0 + (k + 1) % 4, i0 + 4 + (k + 1) % 4, i0 + 4 + k))

def rameau(p, d, longueur, rayon, niveau, cx):
    """Pousse courbe ; feuilles alternes, rameaux secondaires. La caméra regarde vers +Y ; Z est la hauteur."""
    n = max(3, round(longueur / .085)); pas = longueur / n
    for k in range(n):
        d = (d + Vector((R(-.16, .16), R(-.16, .16), R(-.13, .15)))).normalized()
        q = p + d * pas
        tige(p, q, rayon * (1 - .6 * k / n))
        t = k / n
        if niveau > 0 and k > 0 and k % 2 == 0:
            cote = -1 if (k // 2) % 2 else 1
            e = (d + Vector((cote * d.z, R(-.9, .5), -cote * d.x)) * R(.7, 1.2)).normalized()
            rameau(q, e, longueur * R(.38, .6) * (1 - .35 * t), rayon * .55, niveau - 1, cx)
        if t > .12 or niveau == 0:
            for cote in (-1, 1):
                if R(0, 1) < .12: continue
                lat = Vector((cote * d.z, R(-.5, .3), -cote * d.x))
                axe = d * R(.2, .8) + lat * R(.5, 1) + Vector((0, 0, R(-.55, .1)))
                face = Vector((R(-.55, .55), -1, R(.0, .95)))
                s = R(.135, .205)
                feuille(q + axe.normalized() * .02, axe, face, s)
        p = q
    feuille(p, d, Vector((R(-.3, .3), -1, R(.1, .8))), R(.12, .18))

# Bouquet de gauche : touffe pleine et ronde. Bouquet de droite : rameau étalé, bord plus lâche.
for k in range(24):
    a = math.radians(15 * k + R(-6, 6))
    rameau(Vector((-1 + R(-.12, .12), R(-.1, .35), R(-.16, .08))), Vector((math.sin(a), R(-.55, .35), math.cos(a))), R(.58, .80), .013, 1, -1)
# Le cœur de la touffe ronde, où toutes les pousses se rejoignent.
for k in range(70):
    a, d = R(0, 6.283), R(.02, .34)
    feuille(Vector((-1 + math.cos(a) * d, R(-.45, -.1), math.sin(a) * d)), Vector((math.cos(a), R(-.3, .1), math.sin(a) - .3)), Vector((R(-.5, .5), -1, R(0, .9))), R(.14, .2))
for k in range(15):
    a = math.radians(-88 + 176 * k / 14 + R(-6, 6))
    rameau(Vector((1 + R(-.05, .05), R(-.1, .25), -.78)), Vector((math.sin(a) * .8, R(-.4, .3), math.cos(a) + .25)), R(.85, 1.5) * (1 - .42 * abs(math.sin(a))), .016, 1, 1)

me = bpy.data.meshes.new('bouquets'); me.from_pydata(verts, [], faces)
at = me.attributes.new('teinte', 'FLOAT', 'POINT'); at.data.foreach_set('value', teintes)
sc = bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
sc.collection.objects.link(bpy.data.objects.new('bouquets', me))

def matiere(nom, relief):
    m = bpy.data.materials.new(nom); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new
    out = N('ShaderNodeOutputMaterial')
    if relief:
        # Normale dans le repère de l'image (x à droite, y en haut, z vers l'œil), ramenée dans [0, 1].
        g = N('ShaderNodeNewGeometry'); s = N('ShaderNodeSeparateXYZ'); c = N('ShaderNodeCombineXYZ'); e = N('ShaderNodeEmission')
        L(g.outputs['Normal'], s.inputs[0])
        neg = N('ShaderNodeMath'); neg.operation = 'MULTIPLY'; neg.inputs[1].default_value = -1; L(s.outputs['Y'], neg.inputs[0])
        L(s.outputs['X'], c.inputs[0]); L(s.outputs['Z'], c.inputs[1]); L(neg.outputs[0], c.inputs[2])
        v = N('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = (.5, .5, .5); v.inputs[2].default_value = (.5, .5, .5)
        L(c.outputs[0], v.inputs[0]); L(v.outputs[0], e.inputs['Color']); L(e.outputs[0], out.inputs['Surface'])
    else:
        a = N('ShaderNodeAttribute'); a.attribute_name = 'teinte'
        d = N('ShaderNodeBsdfDiffuse'); t = N('ShaderNodeBsdfTranslucent'); x = N('ShaderNodeMixShader'); x.inputs[0].default_value = .18
        L(a.outputs['Color'], d.inputs['Color']); L(a.outputs['Color'], t.inputs['Color'])
        L(d.outputs[0], x.inputs[1]); L(t.outputs[0], x.inputs[2]); L(x.outputs[0], out.inputs['Surface'])
    return m

w = bpy.data.worlds.new('ciel'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
so = bpy.data.objects.new('dessus', bpy.data.lights.new('dessus', 'SUN')); so.data.energy = 2.6; so.data.angle = 1.2
so.rotation_euler = (math.radians(38), 0, math.radians(-12)); sc.collection.objects.link(so)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4
cam.location = (0, -6, 0); cam.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(cam); sc.camera = cam
r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1024, 512, 100
r.film_transparent = True; r.threads_mode = 'FIXED'; r.threads = 6
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'
sc.view_settings.view_transform = 'Raw'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2
me.materials.append(None)
for nom, relief, spp in (('lumiere', False, 96), ('relief', True, 32)):
    me.materials[0] = matiere(nom, relief); sc.cycles.samples = spp; r.filepath = f'{SORTIE}/{nom}.png'
    t0 = time.time(); bpy.ops.render.render(write_still=True); print('MESURE', nom, round(time.time() - t0, 1), 's', len(faces), 'faces')
