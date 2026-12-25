// L'intro de la carrière, 18 secondes puis le titre, tout en DOM, SVG et CSS par-dessus la vraie scène du garage :
// le noir et le rideau de fer ; le rideau qui monte sur le garage dans la pénombre ; l'enseigne qui grésille et
// s'éteint ; cinq lieux en coupes franches ; la bande qui défile ; l'enseigne qui se rallume et « C'est parti ».
// Rien que transform et opacity : le navigateur anime sans redessiner. « Moins de mouvement » : six tableaux fixes, que
// l'on avance à la main. Les textes viennent de public/assets/carriere/histoire.json.

import { useEffect, useState, type CSSProperties } from 'react';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import { jouerSonInterface, sonsInterface } from '../../audio/sfx/interface.ts';
import { ADVERSAIRES } from '../../data/adversaires.ts';
import type { SonInterface } from '../../data/bruitages.ts';
import { HISTOIRE, neonDe, type TempsIntro } from '../../data/histoire.ts';
import { mapById } from '../../data/maps.ts';
import { Apercu } from '../catalogue/Apercu.tsx';
import { Bulle } from './Bulle.tsx';
import { EnseigneDeuxLignes } from './Enseigne.tsx';
import { Cadre, Decor, usePrechargement } from './Cadre.tsx';
import './intro.css';

/** Durée de chaque temps, en ms ; le titre attend l'appui. */
const DUREES: Readonly<Record<TempsIntro, number>> = { noir: 3200, garage: 4000, enseigne: 4000, cartes: 4000, bande: 3300, titre: Infinity };
/** L'enseigne du titre est entière à ce moment-là (intro.css, `intro-allume`) : le son des bonnes nouvelles. */
const ENSEIGNE_ENTIERE_MS = 1900;
/** Les sons calés sur les animations d'intro.css (tools/sons/intro.mjs les monte : à refaire si une durée change). */
const SONS: Partial<Record<TempsIntro, SonInterface>> = { garage: 'rideau', enseigne: 'neon-meurt', titre: 'neon-prend' };

const CARTES = HISTOIRE.intro.flatMap((t) => t.cartes);
/** Trois rangées de la même bande, décalées, qui se croisent (deux en paysage). */
const RANGEES = [0, 4, 7].map((d) => [...ADVERSAIRES.slice(d), ...ADVERSAIRES.slice(0, d)]);

export function Intro({ onFin }: { onFin: () => void }) {
  const [index, setIndex] = useState(0);
  const fixe = useMediaQuery('(prefers-reduced-motion: reduce)');
  const temps = HISTOIRE.intro[index];
  const decor = temps?.decor;
  const dernier = index === HISTOIRE.intro.length - 1;
  usePrechargement(CARTES);

  useEffect(() => {
    if (fixe || !decor || dernier) return;
    const timer = window.setTimeout(() => setIndex(index + 1), DUREES[decor]);
    return () => window.clearTimeout(timer);
  }, [fixe, decor, dernier, index]);

  useEffect(() => sonsInterface.precharger(), []);

  // Un son par temps, coupé avec lui ; les tableaux fixes n'ont que celui du titre.
  useEffect(() => {
    const son = decor && SONS[decor];
    const arret = new AbortController();
    if (son && !fixe) jouerSonInterface(son, arret.signal);
    const timer = decor === 'titre' ? window.setTimeout(() => jouerSonInterface('gain'), fixe ? 0 : ENSEIGNE_ENTIERE_MS) : undefined;
    return () => {
      arret.abort();
      window.clearTimeout(timer);
    };
  }, [decor, fixe]);

  if (!temps) return null;
  const suivant = () => {
    // Sur le titre, seul le bouton finit : un appui de trop ne doit pas l'emporter.
    if (!dernier) setIndex(index + 1);
  };
  return (
    <Cadre nom="L’intro de la carrière" className={`intro intro-${temps.decor}`} style={{ '--neon': neonDe() } as CSSProperties} onSuivant={suivant} onPasser={onFin}>
      {(decor === 'noir' || decor === 'garage') && (
        <>
          <div className="intro-penombre" />
          <div className="intro-rideau">
            <div className="intro-rideau-ombre" />
            <div className="intro-rideau-nuit" />
          </div>
          <div className="intro-rai" />
        </>
      )}
      {decor === 'enseigne' && (
        <div className="intro-mur">
          <div className="intro-lueur" />
          <EnseigneDeuxLignes className="intro-meurt" />
        </div>
      )}
      {decor === 'cartes' && (
        <div className="intro-lieux">
          {CARTES.map((id, i) => (
            <div key={id} className="intro-lieu" style={{ '--i': i } as CSSProperties}>
              <Decor id={id} />
              <b>{mapById(id)?.name.split(',')[0]}</b>
            </div>
          ))}
        </div>
      )}
      {decor === 'bande' && (
        <div className="intro-defile">
          {RANGEES.map((rangee, r) => (
            <div key={r} className="intro-rangee">
              {rangee.map((a) => (
                <span key={a.id} className="intro-tuile" style={{ '--qui': a.couleur } as CSSProperties}>
                  <Apercu type="garage" id={a.vehicule} />
                  <b>{a.nom}</b>
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="intro-bandeaux" aria-hidden="true" />
      {decor === 'titre' ? (
        <div className="intro-affiche">
          <EnseigneDeuxLignes className="intro-allume" />
          <h2>La carrière</h2>
          <Bulle replique={temps} />
          <button type="button" className="btn cta" data-avancer onClick={onFin}>
            C’est parti
          </button>
        </div>
      ) : (
        <div className="intro-texte" key={index} aria-live="polite">
          <Bulle replique={temps} />
          {fixe && (
            <button type="button" className="btn cta" data-avancer onClick={suivant}>
              Suivant
            </button>
          )}
        </div>
      )}
    </Cadre>
  );
}
