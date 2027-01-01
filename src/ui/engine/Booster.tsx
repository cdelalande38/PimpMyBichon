// Volet « Niveau » de l'entrée Booster : cinq niveaux, un gros bouton pour monter au suivant, et trois barres qui disent
// ce qu'on gagne. Une barre pleine : le véhicule le plus rapide du garage, que chacun rattrape au dernier niveau
// (src/data/boost.ts). Un niveau payé vaut pour tous les véhicules ; on redescend quand on veut.

import { useMemo, useState } from 'react';
import { CIBLE, NIVEAUX_BOOST, niveauBoost, POSTE_BOOST } from '../../data/boost.ts';
import { articleParId } from '../../data/boutique.ts';
import { articlePrep } from '../../data/enginePrep.ts';
import type { Build, VehicleManifest } from '../../data/vehicleTypes.ts';
import { PLUS_RAPIDE } from '../../data/vehicles.ts';
import { possedeDans } from '../../jeu/achats.ts';
import { useBuilds } from '../../state/builds.ts';
import { useJeu } from '../../state/jeu.ts';
import { Achat } from '../jeu/Achat.tsx';
import { dollars } from '../jeu/libelles.ts';
import { Jauge, mesures } from '../moteur/Jauges.tsx';
import { Padlock } from '../paint/Padlock.tsx';

/** Accélération moyenne (m/s²) du plus rapide, de 0 à 100 km/h : la barre pleine. */
const ACCELERATION = 100 / 3.6 / (mesures(PLUS_RAPIDE).cent ?? 4);

export function Booster({ vehicle, build }: { vehicle: VehicleManifest; build: Build | undefined }) {
  const setPart = useBuilds((state) => state.setPart);
  const acquis = useJeu((state) => state.articles);
  const [achat, setAchat] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const niveau = niveauBoost(build);
  const suivant = NIVEAUX_BOOST[niveau];
  const ici = useMemo(() => mesures(vehicle, build), [vehicle, build]);
  const apres = useMemo(() => mesures(vehicle, { ...build, parts: { ...build?.parts, [POSTE_BOOST]: `n${Math.min(NIVEAUX_BOOST.length, niveau + 1)}` } }), [vehicle, build, niveau]);

  const article = (n: number) => articleParId(articlePrep(POSTE_BOOST, `n${n}`));
  const acquisJusqua = (n: number) => n === 0 || possedeDans({ articles: acquis }, article(n)?.id ?? '');
  const monter = (n: number) => {
    setAchat(false);
    setMessage(null);
    setPart(vehicle.id, POSTE_BOOST, n > 0 ? `n${n}` : null);
  };
  const aPayer = suivant !== undefined && !acquisJusqua(niveau + 1);
  const articleSuivant = article(niveau + 1);

  return (
    <div className="booster" data-testid="booster" data-niveau={niveau}>
      <div className="booster-rail" role="group" aria-label="Niveau du véhicule">
        {[0, ...NIVEAUX_BOOST.map((_, i) => i + 1)].map((n) => (
          <button
            key={n}
            type="button"
            className="booster-cran"
            data-atteint={n <= niveau ? '' : undefined}
            aria-pressed={n === niveau}
            aria-label={n === 0 ? 'De série' : `${NIVEAUX_BOOST[n - 1]!.label}, ${NIVEAUX_BOOST[n - 1]!.nom}${acquisJusqua(n) ? '' : `, verrouillé : ${NIVEAUX_BOOST[n - 1]!.prix} dollars`}`}
            disabled={!acquisJusqua(n)}
            onClick={() => monter(n)}
          >
            <span>{n === 0 ? 'Série' : n}</span>
            {!acquisJusqua(n) && <Padlock open={false} className="engine-lock" />}
          </button>
        ))}
      </div>

      <section className="perf-moteur" aria-label="Ce que tu gagnes" aria-live="polite">
        <div className="perf-entete">
          <b>{suivant ? `Ce que le niveau ${niveau + 1} apporte` : 'Niveau maximum'}</b>
          <span>Barre pleine : {PLUS_RAPIDE.name}</span>
        </div>
        <dl>
          <Jauge nom="Vitesse" valeur={apres.pointe} avant={ici.pointe} unite="km/h" plafond={CIBLE.topKmh} />
          {apres.cent && ici.cent && <Jauge nom="0–100 km/h" valeur={apres.cent} avant={ici.cent} unite="s" precision={1} plafond={ACCELERATION} inverse />}
          <Jauge nom="Tenue de route" valeur={apres.adherence} avant={ici.adherence} unite="m/s²" precision={1} plafond={CIBLE.grip} />
        </dl>
      </section>

      {suivant && !achat && (
        <button type="button" className="btn cta booster-monter" onClick={() => (aPayer ? setAchat(true) : monter(niveau + 1))}>
          <b>Passer au niveau {niveau + 1}</b>
          <small>{suivant.nom} · {aPayer ? dollars(suivant.prix) : 'déjà payé'}</small>
        </button>
      )}
      {!suivant && <p className="engine-note">Tu es à hauteur du plus rapide du garage. Pour aller encore plus vite&nbsp;: «&nbsp;Réglages&nbsp;» et «&nbsp;Nitro&nbsp;».</p>}
      {achat && suivant && aPayer && articleSuivant && (
        <Achat
          article={articleSuivant}
          nom={`le niveau ${niveau + 1}`}
          fait={`Niveau ${niveau + 1} monté. Il est à toi pour tous tes véhicules.`}
          onClose={() => setAchat(false)}
          onDone={(text) => {
            monter(niveau + 1);
            setMessage(text);
          }}
        />
      )}
      {message && <p className="engine-message" role="status">{message}</p>}
    </div>
  );
}
