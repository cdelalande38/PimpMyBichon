# Feuillages du jeu, modélisés puis photographiés à plat : lumière (creux sombres), relief, découpe.
# nice -n 10 blender -b --factory-startup --python feuillage.py -- <platane|montagne|riviera> <dossier>   →  lumiere.png et relief.png
# puis : python3 -I texture.py <dossier> public/assets/shared/feuillage/<planche>.webp (versionné : GitHub n'a pas Blender)
# Une case de 512 pixels mesure 2 unités. platane : touffe, rameau. riviera : pin vu de côté, pin vu de dessous.
# montagne : épicéa entier sur deux cases de haut à gauche ; touffe de hêtre en haut à droite, rameau en bas à droite.
import bpy, math, random, sys, time
from mathutils import Matrix, Vector
PLANCHE, SORTIE = sys.argv[sys.argv.index('--') + 1:][:2]
random.seed(7)
R = random.uniform
verts, faces, teintes = [], [], []
case, limite = (0, 0), .74  # centre et rayon de la case en cours : rien ne déborde sur la voisine

def platane():
    """Feuille à cinq lobes dentés, pétiole à l'origine, pointe vers +Y, largeur proche de 1."""
    pts = []
    lobes = [(-112, .50), (-56, .80), (0, 1.0), (56, .80), (112, .50)]
    for i, (a, r) in enumerate(lobes):
        for da, k in ((-17, .62), (-10, .80), (-7, .74), (0, 1), (7, .74), (10, .80), (17, .62)):
            pts.append((a + da, r * k))
        if i < 4:
            pts.append(((a + lobes[i + 1][0]) / 2, .40))
    return (0, .22), [(math.sin(math.radians(a)) * r * .62, .22 + math.cos(math.radians(a)) * r * .62) for a, r in pts]

def hetre():
    """Feuille ovale à bord ondulé et pointe courte."""
    bord = [(.31 * math.sin(math.pi * t ** .85) ** .8 * (1 + .07 * math.sin(t * 40)), .06 + t) for t in (.02, .1, .2, .32, .45, .58, .7, .82, .92)]
    return (0, .5), [(-x, y) for x, y in bord] + [(0, 1.1)] + [(x, y) for x, y in reversed(bord)]

def plume():
    """Ramille d'épicéa : un peigne d'aiguilles."""
    bord = []
    for k in range(9):
        t = k / 9; w = .22 * (1 - t) ** .6
        bord += [(.05, t + .02), (w, t + .13)]
    return (0, .45), [(-x, y) for x, y in bord] + [(0, 1.1)] + [(x, y) for x, y in reversed(bord)]

FORMES = {f.__name__: f() for f in (platane, hetre, plume)}

def dedans(p):
    """Dans la case, à bord irrégulier : une touffe n'est jamais un disque."""
    x, z = p.x - case[0], p.z - case[1]; a = math.atan2(z, x)
    return math.hypot(x, z) < min(.88, limite * (1 + .10 * math.sin(3 * a + 1) + .07 * math.sin(7 * a + 2) + .04 * math.sin(13 * a)))

def feuille(base, axe, face, taille, forme, coupe=True, pli=(.10, .38), courbe=(-.25, .35), ton=(.34, .62)):
    """base : attache ; axe : vers la pointe ; face : normale voulue."""
    c = base + axe.normalized() * taille * .6
    if coupe and not dedans(c): return
    y = axe.normalized(); z = (face - y * face.dot(y)).normalized(); x = y.cross(z)
    m = Matrix((x, y, z)).transposed(); coeur, tour = FORMES[forme]
    pli, courbe, t = R(*pli), R(*courbe), R(*ton); i0 = len(verts); n = len(tour)
    for k, (px, py) in enumerate([coeur] + tour):
        verts.append(base + m @ Vector((px, py, pli * abs(px) - courbe * py * py)) * taille)
        teintes.append(t * (1.06 if k else .86))
    faces.extend((i0, i0 + 1 + k, i0 + 2 + k) for k in range(n - 1)); faces.append((i0, i0 + n, i0 + 1))

def tige(a, b, r):
    d = (b - a).normalized(); u = d.orthogonal().normalized(); v = d.cross(u); i0 = len(verts)
    for p, rr in ((a, r), (b, r * .6)):
        for k in range(4):
            verts.append(p + (u * math.cos(k * math.pi / 2) + v * math.sin(k * math.pi / 2)) * rr); teintes.append(.16)
    for k in range(4):
        faces.append((i0 + k, i0 + (k + 1) % 4, i0 + 4 + (k + 1) % 4, i0 + 4 + k))

def rameau(p, d, longueur, rayon, niveau, forme, taille, pas=.085):
    """Pousse courbe ; feuilles alternes, rameaux secondaires. La caméra regarde vers +Y ; Z est la hauteur."""
    n = max(3, round(longueur / pas)); pas_ = longueur / n
    for k in range(n):
        d = (d + Vector((R(-.16, .16), R(-.16, .16), R(-.13, .15)))).normalized()
        q = p + d * pas_
        if not dedans(q): return
        tige(p, q, rayon * (1 - .6 * k / n))
        t = k / n
        if niveau > 0 and k > 0 and k % 2 == 0:
            cote = -1 if (k // 2) % 2 else 1
            e = (d + Vector((cote * d.z, R(-.9, .5), -cote * d.x)) * R(.7, 1.2)).normalized()
            rameau(q, e, longueur * R(.38, .6) * (1 - .35 * t), rayon * .55, niveau - 1, forme, taille, pas)
        if t > .12 or niveau == 0:
            for cote in (-1, 1):
                if R(0, 1) < .12: continue
                axe = d * R(.2, .8) + Vector((cote * d.z, R(-.5, .3), -cote * d.x)) * R(.5, 1) + Vector((0, 0, R(-.55, .1)))
                feuille(q + axe.normalized() * .02, axe, Vector((R(-.55, .55), -1, R(.0, .95))), R(*taille), forme)
        p = q
    feuille(p, d, Vector((R(-.3, .3), -1, R(.1, .8))), R(*taille), forme)

def touffe(cx, cz, forme, taille, pas, coeur):
    """Bouquet plein et rond."""
    global case, limite; case, limite = (cx, cz), .74
    for k in range(24):
        a = math.radians(15 * k + R(-6, 6))
        rameau(Vector((cx + R(-.12, .12), R(-.1, .35), cz + R(-.16, .08))), Vector((math.sin(a), R(-.55, .35), math.cos(a))), R(.58, .80), .013, 1, forme, taille, pas)
    for k in range(coeur):  # le cœur, où toutes les pousses se rejoignent
        a, d = R(0, 6.283), R(.02, .34)
        feuille(Vector((cx + math.cos(a) * d, R(-.45, -.1), cz + math.sin(a) * d)), Vector((math.cos(a), R(-.3, .1), math.sin(a) - .3)), Vector((R(-.5, .5), -1, R(0, .9))), R(*taille), forme)

def etale(cx, cz, forme, taille, pas):
    """Rameau qui part du bas de la case, bord plus lâche."""
    global case, limite; case, limite = (cx, cz), .90
    for k in range(15):
        a = math.radians(-88 + 176 * k / 14 + R(-6, 6))
        rameau(Vector((cx + R(-.05, .05), R(-.1, .25), cz - .78)), Vector((math.sin(a) * .8, R(-.4, .3), math.cos(a) + .25)), R(.85, 1.5) * (1 - .42 * abs(math.sin(a))), .016, 1, forme, taille, pas)

def epicea(cx):
    """Arbre entier, 4 unités de haut, dans l'enveloppe des plans du jeu (largeur × (1 − 0,92 × hauteur))."""
    tige(Vector((cx, 0, -2)), Vector((cx, 0, 1.86)), .045)
    etages = 25
    for k in range(etages * 13):
        # Des étages séparés, de plus en plus serrés vers la flèche, et des branches de longueurs inégales : un bord déchiqueté.
        e = k // 13
        v = .10 + .87 * (e / (etages - 1)) ** .9 + R(-.008, .008)
        large = .95 * (1 - v) ** .92 * (.84 + .16 * math.sin(e * 2.3))
        a = k * 2.39996
        l = large * (R(.50, .80) if k % 3 else R(.88, 1.04)) + .012
        dehors = Vector((math.cos(a), math.sin(a), 0)); cote = Vector((-math.sin(a), math.cos(a), 0))
        pied = Vector((cx, 0, -2 + 4 * v)); n = max(2, round(l / .042)); tombe = R(.45, .70); p = pied
        for i in range(1, n + 1):
            t = i / n
            q = pied + dehors * l * t + Vector((0, 0, l * (-tombe * t + .30 * t * t)))
            tige(p, q, .008 * (1 - .6 * t))
            for s in (-1, 1):
                axe = dehors * R(.4, .9) + cote * s * R(.3, 1) + Vector((0, 0, R(-1.0, -.25)))
                feuille(q, axe, Vector((R(-.3, .3), R(-.9, -.2), 1)) + dehors * .5, min(.6 * l + .03, .075 + .12 * (1 - t) * (1 - v) + .05 * (1 - v)) * R(.8, 1.25), 'plume', False, (-.5, -.1), (0, .3), (.28, .58))
            p = q
        feuille(p, dehors + Vector((0, 0, R(-.3, .15))), Vector((0, -.5, 1)), min(.5 * l + .03, .08 + .08 * (1 - v)), 'plume', False, (-.3, 0), (0, .2), (.45, .68))
    for k in range(4):  # la flèche
        feuille(Vector((cx, 0, 1.76 + .035 * k)), Vector((R(-.25, .25), R(-.3, .3), 1)), Vector((0, -1, 0)), .08, 'plume', False)

def pinceau(base, axe, longueur, n=34):
    """Touffe d'aiguilles au bout d'une ramille."""
    axe = axe.normalized(); u = axe.orthogonal().normalized(); v = axe.cross(u); ton = R(.30, .62)
    for _ in range(n):
        a, o = R(0, 6.283), math.radians(R(8, 82)); d = axe * math.cos(o) + (u * math.cos(a) + v * math.sin(a)) * math.sin(o)
        w = d.cross(Vector((R(-.3, .3), -1, R(-.3, .3)))).normalized() * .0062; i0 = len(verts)
        verts.extend((base - w, base + w, base + d * longueur * R(.75, 1.1))); teintes.extend((ton * .7, ton * .7, ton * 1.1)); faces.append((i0, i0 + 1, i0 + 2))

def pin(cx, dessous):
    """Bouquet de pin parasol : un dôme à fond plat (de côté), ou un disque (de dessous)."""
    pied = Vector((cx, 0, 0 if dessous else -.5))
    for k in range(620):
        a = R(0, 6.283); r = math.sqrt(R(0, 1)); y = R(-.5, .5)
        if dessous: p = Vector((cx + .78 * r * math.cos(a) * (1 + .1 * math.sin(5 * a)), y * .5, .78 * r * math.sin(a) * (1 + .1 * math.cos(3 * a)))); axe = (p - pied) + Vector((0, -.35, .12))
        else:
            x = math.cos(a) * r; haut = math.sqrt(max(0, 1 - x * x)); h = haut * R(.0, 1) ** .6
            p = Vector((cx + .80 * x, y * .8, -.42 + .86 * h * (1 + .10 * math.sin(x * 9 + 1)))); axe = Vector((x * .8, y - .2, .55 + .5 * h))
        pinceau(p, axe, R(.085, .125))
        if k % 14 == 0:
            m = pied.lerp(p, .55) + Vector((R(-.04, .04), 0, R(-.06, .02))); tige(pied, m, .018); tige(m, p, .010)

if PLANCHE == 'platane':
    TAILLE = (1024, 512); touffe(-1, 0, 'platane', (.135, .205), .085, 70); etale(1, 0, 'platane', (.135, .205), .085)
elif PLANCHE == 'montagne':
    TAILLE = (1024, 1024); epicea(-1); touffe(1, 1, 'hetre', (.105, .155), .050, 170); etale(1, -1, 'hetre', (.095, .145), .052)
else:
    TAILLE = (1024, 512); pin(-1, False); pin(1, True)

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
r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = *TAILLE, 100
r.film_transparent = True; r.threads_mode = 'FIXED'; r.threads = 6
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'
sc.view_settings.view_transform = 'Raw'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2
me.materials.append(None)
for nom, relief, spp in (('lumiere', False, 96), ('relief', True, 32)):
    me.materials[0] = matiere(nom, relief); sc.cycles.samples = spp; r.filepath = f'{SORTIE}/{nom}.png'
    t0 = time.time(); bpy.ops.render.render(write_still=True); print('MESURE', nom, round(time.time() - t0, 1), 's', len(faces), 'faces')
