// Banc isolé. Le jeu ne dépend pas du module three/webgpu. Même trajet,
// matériaux, résolution et éclairage pour les deux moteurs de rendu.
import { Color, DirectionalLight, DoubleSide, Fog, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MapRoute } from '../../data/mapTypes.ts';
import { promenade } from '../../drive/scene/littoral.ts';

const info = document.querySelector('output')!;
const gpu = new URLSearchParams(location.search).get('api') === 'gpu';
const base = import.meta.env.BASE_URL+'assets/maps/miami-beach/';

async function banc() {
  const renderer = gpu ? new (await import('three/webgpu')).WebGPURenderer() : new WebGLRenderer();
  if ('backend' in renderer) {
    await renderer.init();
    // Le repli de Three.js en WebGL 2 fausserait la comparaison.
    if (!('isWebGPUBackend' in renderer.backend)) {
      renderer.dispose();
      throw Error('WebGPU indisponible sur ce navigateur. Repli WebGL écarté de la mesure.');
    }
  }
  renderer.setSize(640,360,false);
  info.before(renderer.domElement);
  const api = gpu ? 'WebGPU' : 'WebGL 2';
  info.textContent = api+' · chargement';
  const route: MapRoute = await (await fetch(base+'route.json')).json();
  const parc = route.promenade!;
  const scene = new Scene();
  scene.background = new Color(0x9cdbfc);
  scene.fog = new Fog(0xbde2eb,55,225);
  const sun = new DirectionalLight(0xffedcd,2.4);
  sun.position.set(6,5,-2);
  scene.add(sun,new HemisphereLight(0xd5f3ff,0xdabba1,1.7));
  const loader = new GLTFLoader();
  const couleurs: Record<string,number> = {chaussee:0x575258, marquage:0xfff1de, accotement:0xbbad97, terrain:0x778958, mur:0xe9c5ab, toit:0xc19685, eau:0x36afdc, fenetre:0x456479, voie:0x786e67};
  const mobilier = new MeshStandardMaterial({vertexColors:true,side:DoubleSide});
  for (const chunk of route.chunks.filter(c=>c.to>240 && c.from<975)) {
    const {scene:group} = await loader.loadAsync(base+chunk.file);
    group.position.set(...chunk.origin);
    group.traverse(o=>{
      if (o instanceof Mesh) o.material = new MeshStandardMaterial({ color:couleurs[o.material.name] ?? 0xd9d4cd, side:DoubleSide });
    });
    const plage = promenade(chunk,parc);
    if (plage) group.add(new Mesh(plage,mobilier));
    scene.add(group);
  }
  const camera = new PerspectiveCamera(60,640/360,0.12,245);
  const [tx,tz] = parc.direction;
  const [x,y,z] = parc.origine;
  const intervalles: number[] = [];
  let dernier = 0;
  info.textContent = api+' · mesure en cours';
  for(let i=-16;i<=120;i++) {
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    const s = 244+500*Math.max(i,0)/120-parc.repere;
    camera.position.set(x+s*tx,y+1.67,z+s*tz);
    camera.lookAt(x+(s+9)*tx+tz*3,y+1.7,z+(s+9)*tz-tx*3);
    renderer.render(scene,camera);
    const maintenant = performance.now();
    if (i>0) intervalles.push(maintenant-dernier);
    dernier = maintenant;
  }
  intervalles.sort((a,b)=>a-b);
  const pct = (p:number) => intervalles[Math.ceil(p*intervalles.length)-1]!.toFixed(1);
  info.textContent = api+' · 640 × 360 · 120 intervalles après préchauffage\nMédiane '+pct(0.5)+' ms · 95ᵉ percentile '+pct(0.95)+' ms';
  info.dataset.etat = 'termine';
}
banc().catch(e=>{ info.textContent = String(e); info.dataset.etat = 'erreur'; });
