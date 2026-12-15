// Les coordonnées viennent du corps au repos, avant la pose du squelette.
// Les bords de la visière et de l'encre traversent les triangles sans escalier.
import { Color, Vector4, type MeshStandardMaterial, type Vector3 } from 'three';
import type { DriverCatalogue } from '../data/conducteur.ts';

const CASQUE = /* glsl */ `
  vec3 p = vRepos - vec3(0.0, pmbRepere.w, 0.0);
  float aa = clamp(length(fwidth(p))*0.48, 0.0007, 0.012);
  float cote = abs(p.z);
  float bande = abs(cote-0.034);
  float liseres = 1.0-smoothstep(0.005-aa,0.005+aa,bande);
  float joint = abs(p.y+0.052-0.09*p.x);
  float gomme = 1.0-smoothstep(0.005-aa,0.005+aa,joint);
  vec3 coque = mix(pmbClair, vec3(0.018,0.033,0.056), max(gomme,liseres));
  coque = mix(coque,vec3(0.78,0.13,0.025),1.0-smoothstep(0.002-aa,0.002+aa,abs(cote-0.047)));
  // Écran fumé cintré et joint noir autour du hublot.
  float centre = 0.102-0.028*max(p.x,0.0);
  float ouverture = 0.042 + 0.13*max(p.x,0.0);
  vec2 coin = vec2(0.033-p.x,abs(p.y-centre)-ouverture)+0.026;
  float d = length(max(coin,0.0))+min(max(coin.x,coin.y),0.0)-0.026;
  float verre = 1.0-smoothstep(-aa,aa,d);
  float cadre = 1.0-smoothstep(0.008-aa,0.008+aa,d);
  vec3 reflet = mix(pmbSombre,vec3(0.025,0.084,0.133),smoothstep(0.055,0.151,p.y));
  diffuseColor.rgb = mix(mix(coque,vec3(0.009),cadre),reflet,verre);
  // Axe circulaire de la visière et grille sous le menton.
  float rayon = length(p.xy-vec2(0.027,0.097));
  float axe = 1.0-smoothstep(0.017-aa,0.017+aa,rayon);
  float bague = 1.0-smoothstep(0.002-aa,0.002+aa,abs(rayon-0.012));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.019+0.43*bague),axe);
  float prise = max(abs(p.y-0.011)-0.009,abs(cote-0.033)-0.022);
  diffuseColor.rgb *= 1.0-0.93*step(0.09,p.x)*(1.0-smoothstep(-aa,aa,prise));
  roughnessFactor = mix(0.19,0.068,verre);
  metalnessFactor = 0.52*verre+0.37*axe;
`;

const BRAS = /* glsl */ `
  if (vMotif > 0.5) {
    vec3 bras = vec3(vRepos.x,vRepos.y,abs(vRepos.z))-pmbRepere.xyz;
    float u = (0.06-bras.y)/0.642;
    float angle = atan(bras.x,bras.z);
    float onde = u*5.2 + 0.26*sin(2.0*angle+8.17*u) + 0.13*sin(5.0*angle);
    float dent = 0.27*pow(max(0.0,sin(4.0*angle+9.0*u)),3.0);
    float largeur = clamp(fwidth(onde)*0.55,0.016,0.45);
    float t = fract(onde);
    float ruban = abs(t-0.31)-0.18-dent*0.43;
    float trait = abs(t-0.79)-0.047;
    float motif = 1.0-smoothstep(-largeur,largeur,min(ruban,trait));
    motif = mix(motif,0.54,smoothstep(0.22,0.45,largeur));
    motif *= smoothstep(0.035,0.064,u)*(1.0-smoothstep(0.88,0.9,u));
    motif += 1.0-smoothstep(0.015,0.024,abs(u-0.925));
    diffuseColor.rgb = mix(pmbClair,pmbSombre,0.89*motif);
  }
`;

// Couture latérale et plis de compression autour du genou. Le détail du
// fil s’efface dès que la couture tient dans un seul pixel.
const JEAN = /* glsl */ `
  if (vMotif > 0.5) {
    vec3 p = vRepos;
    float aa = max(0.001, length(fwidth(p))*0.5);
    float genou = p.y + 0.45;
    float x = p.x - 0.008*smoothstep(-0.2,0.12,genou) + 0.005*sin(21.0*p.y);
    float plis = sin(98.0*genou + sin(34.0*p.y)*2.1 + 29.0*p.x);
    float compression = exp(-12.0*abs(genou+0.07)) + 0.58*exp(-19.0*abs(genou+0.34));
    float face = smoothstep(-0.064,0.067,p.x);
    vec3 toile = mix(vec3(0.017,0.032,0.078),vec3(0.085,0.153,0.274),face);
    toile += vec3(0.11,0.14,0.18)*exp(-17.0*abs(genou))*face;
    float couture = 1.0-smoothstep(0.005-aa,0.005+aa,abs(x));
    float fil = 1.0-smoothstep(0.001-aa,0.001+aa,abs(abs(x)-0.007));
    float fin = 1.0-smoothstep(0.003,0.014,aa);
    toile *= (1.0-0.58*couture*fin)*(1.0+plis*compression*0.52*fin);
    diffuseColor.rgb = mix(toile,vec3(0.43,0.24,0.084),fil*fin*0.82);
    roughnessFactor = 0.87;
  }
`;

export function detailsPilote(material: MeshStandardMaterial, pass: string, c: DriverCatalogue, epaule: Vector3, tete: Vector3): void {
  if (pass !== 'brillant' && pass !== 'peau' && pass !== 'tissu') return;
  const casque = pass === 'brillant';
  material.customProgramCacheKey = () => 'pilote-' + pass;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pmbRepere = { value: new Vector4(epaule.x,epaule.y,Math.abs(epaule.z),tete.y) };
    shader.uniforms.pmbClair = { value: new Color(c.colors[casque ? 'paint_casque' : 'paint_peau']) };
    shader.uniforms.pmbSombre = { value: new Color(c.colors[casque ? 'paint_visiere' : 'paint_encre']) };
    const vars = 'varying vec3 vRepos;\n' + (casque ? '' : 'varying float vMotif;\n');
    shader.vertexShader = vars + (casque ? '' : 'attribute float pmbMotif;\n') +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRepos = position;\n' + (casque ? '' : 'vMotif = pmbMotif;'));
    shader.fragmentShader = vars + 'uniform vec4 pmbRepere;\nuniform vec3 pmbClair;\nuniform vec3 pmbSombre;\n' +
      shader.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (casque ? CASQUE : pass === 'tissu' ? JEAN : BRAS));
  };
}
