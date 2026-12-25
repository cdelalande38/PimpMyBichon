// Les lettres de l'enseigne du garage en tubes de néon : les traits de src/data/neonAlphabet.ts (ceux de la vraie
// enseigne en 3D), dessinés en SVG. Chaque lettre a son verre éteint, toujours lisible, et son feu par-dessus, dans la
// couleur --neon : allumer, faire respirer ou grésiller une lettre ne change que l'opacité du feu.

import { type CSSProperties } from 'react';
import { MOTS_ENSEIGNE } from '../../data/histoire.ts';
import { NEON_ALPHABET, type NeonStroke } from '../../data/neonAlphabet.ts';
import './histoire.css';

const n = (x: number) => String(Math.round(x * 1000) / 1000);

/** Le tracé SVG d'un trait du cadratin (dans l'alphabet, y monte ; en SVG, il descend). */
export function traceSvg({ from, path, closed }: NeonStroke): string {
  const morceaux = path.map((segment) => {
    if ('line' in segment) return `L${n(segment.line[0])} ${n(1 - segment.line[1])}`;
    if ('cubic' in segment) {
      const [x1, y1, x2, y2, x, y] = segment.cubic;
      return `C${n(x1)} ${n(1 - y1)} ${n(x2)} ${n(1 - y2)} ${n(x)} ${n(1 - y)}`;
    }
    const [cx, cy, r, debut, fin] = segment.arc;
    const angle = (fin * Math.PI) / 180;
    return `A${n(r)} ${n(r)} 0 ${Math.abs(fin - debut) > 180 ? 1 : 0} ${fin > debut ? 0 : 1} ${n(cx + r * Math.cos(angle))} ${n(1 - cy - r * Math.sin(angle))}`;
  });
  return `M${n(from[0])} ${n(1 - from[1])}${morceaux.join('')}${closed ? 'Z' : ''}`;
}

/** Place du tube autour du trait, en fraction de la hauteur de capitale. */
const MARGE = 0.1;

export function LettreNeon({ lettre }: { lettre: string }) {
  const glyphe = NEON_ALPHABET[lettre];
  if (!glyphe) return null;
  const largeur = glyphe.width + 2 * MARGE;
  const boite = `${-MARGE} ${-MARGE} ${n(largeur)} ${1 + 2 * MARGE}`;
  const d = glyphe.strokes.map(traceSvg).join('');
  return (
    <span className="neon-lettre" style={{ width: `${n(largeur)}em` }} aria-hidden="true">
      <svg viewBox={boite} focusable="false">
        <path d={d} strokeWidth={0.13} className="neon-verre" />
        <path d={d} strokeWidth={0.075} className="neon-vide" />
      </svg>
      <svg viewBox={boite} focusable="false" className="neon-feu">
        <path d={d} strokeWidth={0.13} className="neon-gaz" />
        <path d={d} strokeWidth={0.05} className="neon-coeur" />
      </svg>
    </span>
  );
}

/** L'enseigne entière sur deux lignes, comme au mur du garage ; `--i` : le rang de la lettre, pour les cascades. */
export function EnseigneDeuxLignes({ className }: { className?: string }) {
  const [pimp, my, bichon] = MOTS_ENSEIGNE;
  let rang = 0;
  const mot = (m: string) => (
    <span className="enseigne-mot" key={m}>
      {[...m].map((lettre, i) => (
        <span key={i} className="enseigne-lettre" style={{ '--i': rang++ } as CSSProperties}>
          <LettreNeon lettre={lettre} />
        </span>
      ))}
    </span>
  );
  return (
    <div className={`enseigne ${className ?? ''}`} aria-hidden="true">
      <div className="enseigne-haut">
        {mot(pimp)}
        {mot(my)}
      </div>
      <div className="enseigne-bas">{mot(bichon)}</div>
    </div>
  );
}
