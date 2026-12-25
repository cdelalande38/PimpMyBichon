// Les scènes de l'histoire à l'écran : l'intro (Intro.tsx), l'ouverture et la fin d'une saison (`Tableaux`). Un seul hôte,
// monté une fois par src/app/App.tsx ; le panneau de la carrière demande la scène (src/state/histoire.ts).

import { useState, type CSSProperties } from 'react';
import { HISTOIRE, neonDe, type Tableau } from '../../data/histoire.ts';
import { cleScene } from '../../jeu/histoire.ts';
import { jouerScene, useHistoire } from '../../state/histoire.ts';
import { useJeu } from '../../state/jeu.ts';
import { Bulle } from './Bulle.tsx';
import { Cadre, Decor, usePrechargement } from './Cadre.tsx';
import { Intro } from './Intro.tsx';

function Tableaux({ nom, tableaux, fin, neon, onFin }: { nom: string; tableaux: readonly Tableau[]; fin: string; neon: string; onFin: () => void }) {
  const [index, setIndex] = useState(0);
  usePrechargement(tableaux.map((t) => t.decor));
  const tableau = tableaux[index];
  if (!tableau) return null;
  const dernier = index === tableaux.length - 1;
  const suivant = () => (dernier ? onFin() : setIndex(index + 1));
  return (
    <Cadre nom={nom} className="tableaux" style={{ '--neon': neon } as CSSProperties} onSuivant={suivant} onPasser={onFin}>
      {/* Même décor d'un tableau à l'autre : l'image et son zoom continuent, seule la bulle change. */}
      <Decor key={tableau.decor} id={tableau.decor} />
      <div className="tableaux-bas">
        <div className="tableaux-bulle" key={index} aria-live="polite">
          <Bulle replique={tableau} />
        </div>
        <div className="tableaux-actes">
          <ol className="tuto-points" aria-hidden="true">
            {tableaux.map((t, i) => (
              <li key={t.texte} data-on={i <= index || undefined} />
            ))}
          </ol>
          <button type="button" className="btn cta" data-avancer onClick={suivant}>
            {dernier ? fin : 'Suivant'}
          </button>
        </div>
      </div>
    </Cadre>
  );
}

export function Histoire() {
  const scene = useHistoire((state) => state.scene);
  if (!scene) return null;
  const finir = () => {
    useJeu.getState().marquerVue(scene);
    jouerScene(null);
  };
  if (scene.type === 'intro') return <Intro onFin={finir} />;
  const ouverture = scene.type === 'ouverture';
  return (
    <Tableaux
      key={cleScene(scene)}
      nom={ouverture ? 'Ouverture de la saison' : 'Fin de la saison'}
      tableaux={HISTOIRE.saisons[scene.saison]?.[scene.type] ?? []}
      fin={ouverture ? 'C’est parti' : 'Continuer'}
      neon={neonDe(scene.saison)}
      onFin={finir}
    />
  );
}
