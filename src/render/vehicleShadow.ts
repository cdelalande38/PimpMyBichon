// Ombre de contact du véhicule : celle de ContactShadows (drei 10.7), mêmes passes, même plan, même
// flou, même opacité, mais sa caméra d'ombre ne voit que le véhicule. Celle de drei rendait toute la
// scène : elle gardait au sol l'empreinte sombre, à bord net, du mobilier voisin (quad, table basse,
// tabouret), même une fois retiré de l'image par la coupe caméra, et changeait selon ce qui était
// visible à l'instant de sa première image (revue d, D1). Elle n'était jamais libérée (revue d, m5).
// Ici, les pièces du véhicule sont reprises dans une scène à part (mêmes géométries, mêmes
// matériaux, mêmes positions dans la pièce) : rien d'autre n'y entre, et la scène du garage, ses
// lumières et son état de rendu ne sont pas touchés. Seul écart voulu avec drei : la profondeur est
// testée (shadowDepthMaterial), d'où une ombre identique d'un chargement à l'autre.
// Ajout de la vague i : un halo large et doux autour de l'empreinte. Les réglages de drei ne
// débordaient que de 10 à 20 cm autour de l'empreinte du véhicule : à hauteur d'œil, presque tout
// tombait sous la caisse ou sur le sol qui reflète déjà la caisse sombre, et seule la bande de sol
// vue sous le bas de caisse, côté opposé, changeait à l'écran (mêmes relevés à 8d46b53, 85dfa63 et
// 9227b57). Le halo assombrit le sol clair autour des pneus et des bouts du véhicule ; le cœur net
// sous les pneus reste celui de drei.
// Ajout du lot vitrine : la tache d'appui. Le cœur de drei suit la hauteur du véhicule entier : un pneu
// qui touche le sol n'y pesait pas plus qu'un plancher à vingt centimètres, et la caisse semblait
// flotter (une moto n'avait presque pas d'ombre). Ce qui est à moins de `contact.height` du sol fait
// maintenant une seconde empreinte, sombre et serrée. Tout se calcule une fois, avec l'ombre.

import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';

/** Réglages de l'ombre (ceux de l'ancien appel à ContactShadows, BenchCar.tsx). */
export const VEHICLE_SHADOW = {
  /** Plan d'ombre : longueur et largeur du véhicule multipliées par ces facteurs. */
  spread: [2.5, 3] as const,
  blur: 2.2,
  opacity: 0.88,
  resolution: 512,
  /** Seconde passe de flou, plus fine (drei : `smooth`). */
  smooth: true,
  color: '#000000',
  /**
   * Halo autour de l'empreinte : rayon du flou en mètres (deux passes, la seconde de moitié),
   * force (part de l'opacité du cœur) et résolution de ses cibles (flou large : peu de texels).
   */
  halo: { radius: 0.6, strength: 1, resolution: 128 },
  /**
   * Tache d'appui : hauteur au-dessus du sol (en mètres) où elle s'éteint, rayon de son flou en
   * mètres, force et résolution de ses cibles.
   */
  contact: { height: 0.2, radius: 0.2, strength: 0.94, resolution: 256 },
  /** Bord minimal du plan d'ombre autour du véhicule, en mètres : le halo ne doit pas y être coupé. */
  margin: 0.95,
} as const;

export interface ShadowSize {
  /** Côtés du plan d'ombre, en mètres (longueur sur x, largeur sur z dans le repère du véhicule). */
  width: number;
  depth: number;
  /** Hauteur vue par la caméra d'ombre, depuis le sol : celle du véhicule. */
  far: number;
}

/**
 * Taille du plan d'ombre d'un véhicule posé (demi-longueur, demi-largeur, hauteur) : celle de drei
 * (facteurs `spread`), élargie s'il le faut pour laisser `margin` de chaque côté (moto étroite).
 */
export function shadowSize(measure: { halfLength: number; halfWidth: number; height: number }): ShadowSize {
  const { spread, margin } = VEHICLE_SHADOW;
  return {
    width: Math.max(measure.halfLength * spread[0], 2 * (measure.halfLength + margin)),
    depth: Math.max(measure.halfWidth * spread[1], 2 * (measure.halfWidth + margin)),
    far: measure.height,
  };
}

/** Empreinte de ce qui touche presque le sol, tirée de la profondeur (alpha : 1 − hauteur / portée). */
const CONTACT_SHADER = {
  uniforms: { tDiffuse: { value: null }, scale: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float scale;
    varying vec2 vUv;
    void main() {
      gl_FragColor = vec4( 0.0, 0.0, 0.0, max( 0.0, 1.0 - ( 1.0 - texture2D( tDiffuse, vUv ).a ) * scale ) );
    }`,
};

/**
 * Réunion : le plus sombre du cœur et du halo (adouci et pesé par sa force), puis la tache d'appui,
 * qui éteint sa part de ce qui reste.
 */
const COMBINE_SHADER = {
  uniforms: { tCore: { value: null }, tHalo: { value: null }, tContact: { value: null }, strength: { value: 1 }, contact: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tCore;
    uniform sampler2D tHalo;
    uniform sampler2D tContact;
    uniform float strength;
    uniform float contact;
    varying vec2 vUv;
    void main() {
      vec4 core = texture2D( tCore, vUv );
      // Courbe adoucie (h · (2 − h)) : le halo pèse près de l'empreinte, sa traîne reste faible.
      float halo = texture2D( tHalo, vUv ).a;
      float body = max( core.a, halo * ( 2.0 - halo ) * strength );
      float foot = texture2D( tContact, vUv ).a;
      gl_FragColor = vec4( core.rgb, 1.0 - ( 1.0 - body ) * ( 1.0 - foot * ( 2.0 - foot ) * contact ) );
    }`,
};

/**
 * Scène de rendu de l'ombre : une reprise de chaque pièce visible de `caster`, sur sa géométrie et
 * son matériau (empruntés, jamais libérés ici), à sa place dans la pièce (matrices du monde à jour).
 * Tout s'y dessine avec `depth` : la scène ne sert qu'à l'ordre de dessin, le même que dans la scène
 * entière (rang, transparence, matériau, distance, puis ordre de création).
 */
export function shadowCasters(caster: Object3D, depth: MeshDepthMaterial): Scene {
  const scene = new Scene();
  scene.overrideMaterial = depth;
  caster.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    const proxy = new Mesh(object.geometry, object.material);
    proxy.matrixAutoUpdate = false;
    proxy.matrix.copy(object.matrixWorld);
    proxy.matrixWorld.copy(object.matrixWorld);
    proxy.layers.mask = object.layers.mask;
    proxy.renderOrder = object.renderOrder;
    proxy.frustumCulled = object.frustumCulled;
    scene.add(proxy);
  });
  return scene;
}

/**
 * Matériau de profondeur coloré de drei : sombre au pied du véhicule, s'efface vers le haut. Test de
 * profondeur actif, contrairement à drei : chaque texel garde la surface la plus proche du sol. Sans
 * lui, la dernière pièce dessinée l'emportait, et l'ordre de dessin suit le numéro des matériaux, que
 * le chargement du modèle attribue dans un ordre variable (textures asynchrones) : selon le
 * chargement, l'ombre venait du plancher ou de l'habitacle (revue d, « ombre qui varie »).
 */
function shadowDepthMaterial(color: string): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.depthTest = material.depthWrite = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms = { ...shader.uniforms, ucolor: { value: new Color(color) } };
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform vec3 ucolor;\n           void main() {\n          ');
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec4( vec3( 1.0 - fragCoordZ ), opacity );',
      'vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );',
    );
  };
  return material;
}

/**
 * Plan d'ombre et ses passes. `root` se pose dans le repère du véhicule, au sol (y = 0) : un groupe
 * tourné d'un quart de tour, avec le plan visible et la caméra orthographique qui regarde vers le
 * haut, comme dans drei. `render` refait la texture ; `dispose` libère tout ce qui a été créé ici.
 */
export class VehicleShadowRig {
  readonly root = new Group();
  readonly camera: OrthographicCamera;
  readonly plane: Mesh;
  private readonly target: WebGLRenderTarget;
  private readonly blurTarget: WebGLRenderTarget;
  /** Cibles du halo (basse résolution) ; l'ombre finale est dans `output`. */
  private readonly haloTarget: WebGLRenderTarget;
  private readonly haloBlurTarget: WebGLRenderTarget;
  /** Cibles de la tache d'appui. */
  private readonly contactTarget: WebGLRenderTarget;
  private readonly contactBlurTarget: WebGLRenderTarget;
  private readonly output: WebGLRenderTarget;
  private readonly contact = new ShaderMaterial(CONTACT_SHADER);
  private readonly combine = new ShaderMaterial(COMBINE_SHADER);
  private readonly size: ShadowSize;
  private readonly geometry: PlaneGeometry;
  private readonly depth: MeshDepthMaterial;
  private readonly horizontal = new ShaderMaterial(HorizontalBlurShader);
  private readonly vertical = new ShaderMaterial(VerticalBlurShader);
  private readonly blurPlane: Mesh;
  private readonly planeMaterial: MeshBasicMaterial;
  private readonly clearColor = new Color();

  /** @param versOeil ramène l'ombre vers l'œil de tant de mètres : sans cela, une bordure sous la caisse la couperait. */
  constructor(size: ShadowSize, versOeil?: { value: number }) {
    const { resolution, halo, contact } = VEHICLE_SHADOW;
    this.size = size;
    this.target = new WebGLRenderTarget(resolution, resolution);
    this.blurTarget = new WebGLRenderTarget(resolution, resolution);
    this.output = new WebGLRenderTarget(resolution, resolution, { depthBuffer: false });
    this.haloTarget = new WebGLRenderTarget(halo.resolution, halo.resolution, { depthBuffer: false });
    this.haloBlurTarget = new WebGLRenderTarget(halo.resolution, halo.resolution, { depthBuffer: false });
    this.contactTarget = new WebGLRenderTarget(contact.resolution, contact.resolution, { depthBuffer: false });
    this.contactBlurTarget = new WebGLRenderTarget(contact.resolution, contact.resolution, { depthBuffer: false });
    for (const item of [this.target, this.blurTarget, this.output, this.haloTarget, this.haloBlurTarget, this.contactTarget, this.contactBlurTarget]) item.texture.generateMipmaps = false;
    this.geometry = new PlaneGeometry(size.width, size.depth).rotateX(Math.PI / 2);
    this.blurPlane = new Mesh(this.geometry, this.horizontal);
    this.depth = shadowDepthMaterial(VEHICLE_SHADOW.color);
    this.horizontal.depthTest = this.vertical.depthTest = this.combine.depthTest = this.contact.depthTest = false;

    this.root.rotation.x = Math.PI / 2;
    this.planeMaterial = new MeshBasicMaterial({ transparent: true, map: this.output.texture, opacity: VEHICLE_SHADOW.opacity, depthWrite: false });
    if (versOeil) {
      this.planeMaterial.onBeforeCompile = (shader) => {
        shader.uniforms.uVersOeil = versOeil;
        shader.vertexShader = `uniform float uVersOeil;\n${shader.vertexShader}`.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n\tmvPosition.xyz *= max( 0.0, 1.0 - uVersOeil / max( length( mvPosition.xyz ), 0.5 ) );\n\tgl_Position = projectionMatrix * mvPosition;',
        );
      };
      this.planeMaterial.customProgramCacheKey = () => 'ombre-vers-oeil';
    }
    this.plane = new Mesh(this.geometry, this.planeMaterial);
    this.plane.scale.set(1, -1, 1);
    this.plane.rotation.set(-Math.PI / 2, 0, 0);
    this.camera = new OrthographicCamera(-size.width / 2, size.width / 2, size.depth / 2, -size.depth / 2, 0, size.far);
    this.root.add(this.plane, this.camera);
  }

  /**
   * Rend l'ombre de `caster` (le véhicule) : profondeur vue d'en dessous, la tache d'appui et son
   * flou, puis deux flous (le cœur), le halo tiré du cœur (deux flous larges, en basse résolution) et leur réunion. `world` est
   * la scène où vivent le véhicule et ce plan : ses matrices sont mises à jour d'abord, comme le
   * faisait le rendu de drei. La cible de profondeur part vide (transparente) à chaque rendu.
   */
  render(gl: WebGLRenderer, caster: Object3D, world: Object3D): void {
    world.updateMatrixWorld();
    const casters = shadowCasters(caster, this.depth);
    gl.getClearColor(this.clearColor);
    const clearAlpha = gl.getClearAlpha();
    gl.setRenderTarget(this.target);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, true);
    gl.setClearColor(this.clearColor, clearAlpha);
    gl.render(casters, this.camera);
    const { blurPlane, combine, contact } = this;
    blurPlane.visible = true;
    blurPlane.material = contact;
    (contact.uniforms.tDiffuse as { value: unknown }).value = this.target.texture;
    (contact.uniforms.scale as { value: number }).value = this.size.far / VEHICLE_SHADOW.contact.height;
    gl.setRenderTarget(this.contactTarget);
    gl.render(blurPlane, this.camera);
    const foot = VEHICLE_SHADOW.contact.radius / 4;
    this.blur(gl, this.contactTarget, this.contactBlurTarget, this.contactTarget, foot / this.size.width, foot / this.size.depth);
    this.blur(gl, this.target, this.blurTarget, this.target, VEHICLE_SHADOW.blur / 256, VEHICLE_SHADOW.blur / 256);
    if (VEHICLE_SHADOW.smooth) this.blur(gl, this.target, this.blurTarget, this.target, (VEHICLE_SHADOW.blur * 0.4) / 256, (VEHICLE_SHADOW.blur * 0.4) / 256);
    // Halo : le noyau du flou s'étend sur ± 4 pas ; rayon en mètres, ramené à chaque côté du plan.
    const { radius, strength } = VEHICLE_SHADOW.halo;
    const h = radius / 4 / this.size.width;
    const v = radius / 4 / this.size.depth;
    this.blur(gl, this.target, this.haloTarget, this.haloBlurTarget, h, v);
    this.blur(gl, this.haloBlurTarget, this.haloTarget, this.haloBlurTarget, h / 2, v / 2);
    blurPlane.visible = true;
    blurPlane.material = combine;
    (combine.uniforms.tCore as { value: unknown }).value = this.target.texture;
    (combine.uniforms.tHalo as { value: unknown }).value = this.haloBlurTarget.texture;
    (combine.uniforms.strength as { value: number }).value = strength;
    (combine.uniforms.tContact as { value: unknown }).value = this.contactTarget.texture;
    (combine.uniforms.contact as { value: number }).value = VEHICLE_SHADOW.contact.strength;
    gl.setRenderTarget(this.output);
    gl.render(blurPlane, this.camera);
    blurPlane.visible = false;
    gl.setRenderTarget(null);
  }

  /** Flou horizontal de `source` dans `between`, puis vertical dans `into` (pas en unités de texture). */
  private blur(gl: WebGLRenderer, source: WebGLRenderTarget, between: WebGLRenderTarget, into: WebGLRenderTarget, h: number, v: number): void {
    const { blurPlane, horizontal, vertical } = this;
    blurPlane.visible = true;
    blurPlane.material = horizontal;
    (horizontal.uniforms.tDiffuse as { value: unknown }).value = source.texture;
    (horizontal.uniforms.h as { value: number }).value = h;
    gl.setRenderTarget(between);
    gl.render(blurPlane, this.camera);
    blurPlane.material = vertical;
    (vertical.uniforms.tDiffuse as { value: unknown }).value = between.texture;
    (vertical.uniforms.v as { value: number }).value = v;
    gl.setRenderTarget(into);
    gl.render(blurPlane, this.camera);
    blurPlane.visible = false;
  }

  /** Programmes de l'ombre lancés d'avance, sans rien dessiner (ils se compilent en tâche de fond). */
  compile(gl: WebGLRenderer): void {
    const previous = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    try {
      // compile() prend les matériaux des objets, pas celui qui les remplace : un maillage porteur de
      // la profondeur, dans une scène sans lumières, comme celle des reprises au rendu.
      gl.compile(new Mesh(this.geometry, this.depth), this.camera, new Scene());
      this.blurPlane.material = this.horizontal;
      gl.compile(this.blurPlane, this.camera);
      this.blurPlane.material = this.vertical;
      gl.compile(this.blurPlane, this.camera);
      this.blurPlane.material = this.combine;
      gl.compile(this.blurPlane, this.camera);
      this.blurPlane.material = this.contact;
      gl.compile(this.blurPlane, this.camera);
    } finally {
      gl.setRenderTarget(previous);
    }
  }

  dispose(): void {
    this.target.dispose();
    this.blurTarget.dispose();
    this.output.dispose();
    this.haloTarget.dispose();
    this.haloBlurTarget.dispose();
    this.contactTarget.dispose();
    this.contactBlurTarget.dispose();
    this.contact.dispose();
    this.combine.dispose();
    this.geometry.dispose();
    this.depth.dispose();
    this.horizontal.dispose();
    this.vertical.dispose();
    this.planeMaterial.dispose();
  }
}
