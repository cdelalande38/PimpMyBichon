// Sonde de réflexion mobile (§ 8, « sonde de réflexion mobile pour la caisse ») : une cubemap
// rendue depuis le véhicule, une face par image (ou toutes les `every` images), pour étaler le coût ;
// la conversion en environnement filtré (PMREM) se fait d'elle-même quand la sixième face est
// posée (needsPMREMUpdate). Le véhicule, la pluie et les faisceaux en sont masqués.

import { CubeCamera, HalfFloatType, WebGLCubeRenderTarget, type Camera, type Object3D, type Scene, type Vector3, type WebGLRenderer } from 'three';
import { NO_MIRROR_LAYER, PROBE_ONLY_LAYER } from '../../render/layers.ts';

// Garder le ciel (+Y, peu de géométrie) pour l’image du filtrage PMREM.
// Le miroir standard partage ses images avec les faces −X, −Y et +Z.
// Chaque caméra continue d’écrire dans sa propre face de la texture.
const ORDRE_FACES = [1, 0, 3, 5, 4, 2] as const;

export class MovingProbe {
  readonly target: WebGLCubeRenderTarget;
  private readonly cube: CubeCamera;
  private phase = 0;
  private frame = 0;
  /** Ce qui se voyait avant la passe : un rival masqué pour la caméra le reste après elle. */
  private readonly vus: boolean[] = [];

  constructor(size: number, far: number) {
    this.target = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: false });
    this.cube = new CubeCamera(0.5, far, this.target);
    for (const child of this.cube.children) {
      child.layers.enable(NO_MIRROR_LAYER);
      child.layers.enable(PROBE_ONLY_LAYER);
    }
  }

  private renderFace(gl: WebGLRenderer, scene: Scene): void {
    const face = ORDRE_FACES[this.phase]!;
    const camera = this.cube.children[face] as Camera;
    gl.setRenderTarget(this.target, face);
    gl.render(scene, camera);
    this.phase = (this.phase + 1) % ORDRE_FACES.length;
    if (this.phase === 0) this.target.texture.needsPMREMUpdate = true;
  }

  /** Après un pas par image, réserver les pas 1, 3, 5 (ou 1, 4) au miroir.
   * Au sixième pas, la phase revient à zéro et Three filtre le cube entier. */
  miroirDu(periode: 2 | 3): boolean {
    return this.phase % periode === 1;
  }

  /** Rend la face suivante (ou les six si `all`) depuis `position`, `hidden` masqués le temps du rendu. */
  step(gl: WebGLRenderer, scene: Scene, position: Vector3, hidden: readonly Object3D[], every: number, all = false): void {
    this.frame += 1;
    if (!all && this.frame % every !== 0) return;
    if (this.cube.coordinateSystem !== gl.coordinateSystem) {
      this.cube.coordinateSystem = gl.coordinateSystem;
      this.cube.updateCoordinateSystem();
    }
    if (this.phase === 0 || all) {
      this.cube.position.copy(position);
      this.cube.updateMatrixWorld(true);
    }
    const previous = gl.getRenderTarget();
    const previousFace = gl.getActiveCubeFace();
    const previousLevel = gl.getActiveMipmapLevel();
    for (let i = 0; i < hidden.length; i += 1) {
      const objet = hidden[i] as Object3D;
      this.vus[i] = objet.visible;
      objet.visible = false;
    }
    if (all) {
      this.phase = 0;
      for (let i = 0; i < ORDRE_FACES.length; i += 1) this.renderFace(gl, scene);
    } else this.renderFace(gl, scene);
    for (let i = 0; i < hidden.length; i += 1) (hidden[i] as Object3D).visible = this.vus[i] as boolean;
    gl.setRenderTarget(previous, previousFace, previousLevel);
  }

  dispose(): void {
    this.target.dispose();
  }
}
