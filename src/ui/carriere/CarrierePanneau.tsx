// Panneau de la carrière (vague U, contrat entre lots : export nommé, sans propriété obligatoire). Le menu
// de la sortie l'affiche quand le joueur choisit « Carrière » (lot « entree », étape « Mode »).
//
// Vague V, les saisons (demande du 18 novembre 2026 : « Il faudra une suite a ce mode carrière »), en trois
// niveaux du dock (src/state/dock.ts : la saison, puis le rendez-vous, chacun un niveau `element` ; « Retour »
// remonte d'un niveau, le fil dit « Carrière › Saison 1 › 3. Le bord de mer ») :
// - l'accueil : la saison en cours en tête (« Saison 2 · 3 sur 12 »), ses cases, la fiche du rendez-vous
//   courant (src/ui/carriere/FicheRendezVous.tsx), puis la liste des saisons pour revoir une saison bouclée ;
// - une saison : ses rendez-vous, chacun réussi ou non, sa médaille et son record ;
// - un rendez-vous : sa fiche, son résultat, et « Y aller » (le courant) ou « Rejouer » (un réussi, pour la
//   médaille ou le temps ; la prime n'est versée qu'une fois).
// Le bouton d'action est collé en bas, sous le pouce et toujours entier : il part avec TOUT imposé.

import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { MEDAILLES } from '../../data/courses.ts';
import { SAISONS, type RendezVous, type Saison } from '../../data/carriere.ts';
import { formatPoints } from '../../data/drift.ts';
import { HISTOIRE, neonDe } from '../../data/histoire.ts';
import { secondesRodeo } from '../../data/rodeo.ts';
import { formatChrono } from '../../drive/depart.ts';
import { modelPresent, resolveVehicle, VEHICLES } from '../../data/vehicles.ts';
import { useBuilds } from '../../state/builds.ts';
import { Apercu } from '../catalogue/Apercu.tsx';
import { familleRequise, indexCourant, saisonBouclee, saisonOuverte, vehiculePermis, type ProgressionCarriere, type ResultatRendezVous } from '../../jeu/carriere.ts';
import type { Medaille } from '../../jeu/contrat.ts';
import { lettreDe, sceneAJouer, type Scene } from '../../jeu/histoire.ts';
import { useDock } from '../../state/dock.ts';
import { jouerScene, useHistoire } from '../../state/histoire.ts';
import { useJeu } from '../../state/jeu.ts';
import { LettreNeon } from '../histoire/Enseigne.tsx';
import { sortirSurRendezVous } from './actions.ts';
import { Padlock } from '../paint/Padlock.tsx';
import { avertissementFamille, epreuveSpeciale, FicheRendezVous } from './FicheRendezVous.tsx';
import { useCarriere } from './useCarriere.ts';
import './carriere.css';

const NOM_MEDAILLE: Readonly<Record<Medaille, string>> = Object.fromEntries(MEDAILLES.map((m) => [m.id, m.label])) as Record<Medaille, string>;

/** Un rendez-vous, une lettre de l'enseigne : réussi (allumée), courant (elle respire), à venir (éteinte). Une saison qui n'en a pas douze garde ses cases. */
function Jalons({ saison, progression, courant }: { saison: Saison; progression: ProgressionCarriere; courant: RendezVous | null }) {
  const reussis = saison.rendezVous.filter((rdv) => progression.resultats[rdv.id]?.reussi).length;
  const total = saison.rendezVous.length;
  return (
    <ol
      className="carriere-jalons"
      data-enseigne={lettreDe(1, total) ? '' : undefined}
      style={{ '--neon': neonDe(saison.id) } as CSSProperties}
      role="progressbar"
      aria-label="Rendez-vous réussis"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={reussis}
      aria-valuetext={`${reussis} sur ${total}`}
    >
      {saison.rendezVous.map((rdv, i) => {
        const lettre = lettreDe(i + 1, total);
        return (
          <li key={rdv.id} data-etat={progression.resultats[rdv.id]?.reussi ? 'reussi' : rdv === courant ? 'courant' : 'a-venir'}>
            {lettre && <LettreNeon lettre={lettre} />}
          </li>
        );
      })}
    </ol>
  );
}

/** « record 1:05.7 », au drift « record 12 450 points », en rodéo au centième ; `null` sans course finie. */
function recordDe(rdv: RendezVous, r: ResultatRendezVous): string | null {
  if (rdv.format === 'drift') return r.meilleurScore ? `record ${formatPoints(r.meilleurScore)}` : null;
  if (r.meilleurTemps === null) return null;
  return `record ${rdv.format === 'rodeo' ? secondesRodeo(r.meilleurTemps) : formatChrono(r.meilleurTemps * 1000)}`;
}

/** « Saison 2 · Les choses sérieuses » */
function nomSaison(index: number, saison: Saison): string {
  return `Saison ${index + 1} · ${saison.titre}`;
}

/** Bouton d'action collé en bas. */
function Action({ rdv, numero, total, label, aide }: { rdv: RendezVous; numero: number; total: number; label: string; aide: string }) {
  const famille = familleRequise(rdv);
  const actuel = resolveVehicle(useBuilds((state) => state.current));
  const select = useBuilds((state) => state.select);
  if (!vehiculePermis(rdv, actuel)) {
    const choix = VEHICLES.filter((v) => vehiculePermis(rdv, v) && modelPresent(v) !== false);
    return (
      <div className="carriere-go carriere-choix" role="group" aria-label={avertissementFamille(rdv, actuel.id) ?? undefined}>
        {choix.length === 0 && (
          <p className="carriere-note" role="status">
            Aucun véhicule compatible installé.
          </p>
        )}
        {choix.map((v) => (
          <button key={v.id} type="button" className="carriere-modele" data-vehicle={v.id} onClick={() => select(v.id)}>
            <Apercu type="garage" id={v.id} />
            <span>{v.name}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="carriere-go">
      <button
        type="button"
        className="btn cta carriere-sortir"
        aria-label={label}
        aria-describedby="carriere-sortir-aide"
        onClick={() => sortirSurRendezVous(rdv, numero, total)}
      >
        <span>{label}</span>
        <small id="carriere-sortir-aide">{famille || rdv.vehicule ? `${actuel.name} · ${rdv.titre}` : aide}</small>
      </button>
    </div>
  );
}

/** Les saisons, une rangée chacune : bouclée, en cours, ou fermée (avec ce qui l'ouvre). */
function ListeSaisons({ progression }: { progression: ProgressionCarriere }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    // Repliées (vague X, C8 de l'audit des menus) : la fiche du rendez-vous et « Jouer » tiennent à l'écran sans
    // une première ligne de la liste coupée dessous ; un appui sur « Les saisons » déplie la liste.
    <section className="carriere-saisons" aria-label="Les saisons">
      <button
        type="button"
        className="carriere-sous-titre carriere-saisons-bouton"
        aria-expanded={ouvert}
        aria-controls="carriere-saisons-liste"
        onClick={() => setOuvert(!ouvert)}
      >
        Les saisons
      </button>
      <ul id="carriere-saisons-liste" className="carriere-lignes" hidden={!ouvert}>
        {SAISONS.map((saison, i) => {
          const ouverte = saisonOuverte(progression, SAISONS, i);
          const bouclee = saisonBouclee(progression, saison);
          const reussis = saison.rendezVous.filter((rdv) => progression.resultats[rdv.id]?.reussi).length;
          const ors = saison.rendezVous.filter((rdv) => progression.resultats[rdv.id]?.medaille === 'or').length;
          const etat = bouclee
            ? `Bouclée · ${ors} en or sur ${saison.rendezVous.length}`
            : ouverte
              ? `En cours · ${reussis} sur ${saison.rendezVous.length}`
              : `Fermée : boucle d’abord la saison ${i}`;
          return (
            <li key={saison.id}>
              <button
                type="button"
                className="carriere-ligne"
                data-saison={saison.id}
                data-etat={bouclee ? 'bouclee' : ouverte ? 'en-cours' : 'fermee'}
                disabled={!ouverte}
                onClick={() => useDock.getState().push({ kind: 'element', element: saison.id, libelle: `Saison ${i + 1}` })}
              >
                <span className="carriere-ligne-texte">
                  <b>{nomSaison(i, saison)}</b>
                  <small>{etat}</small>
                </span>
                {ouverte ? (
                  <span className="carriere-ligne-fleche" aria-hidden="true">
                    ›
                  </span>
                ) : (
                  <Padlock open={false} className="carriere-cadenas" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Revoir une scène de l'histoire. */
function Revoir({ scene, children }: { scene: Scene; children: string }) {
  if (scene.type !== 'intro' && !HISTOIRE.saisons[scene.saison]?.[scene.type].length) return null;
  return (
    <button type="button" className="btn carriere-revoir" onClick={() => jouerScene(scene)}>
      {children}
    </button>
  );
}

/** Une saison : ses rendez-vous, réussis ou non, avec leur médaille et leur record. */
function VueSaison({ index, progression }: { index: number; progression: ProgressionCarriere }) {
  const saison = SAISONS[index]!;
  const carriere = SAISONS.flatMap((s) => s.rendezVous);
  const courant = carriere[indexCourant(progression, carriere)] ?? null;
  return (
    <div className="carriere-corps">
      <header className="carriere-tete">
        <span className="carriere-surtitre">Saison {index + 1}</span>
        <span className="carriere-compte">
          {saisonBouclee(progression, saison)
            ? 'Bouclée'
            : `${saison.rendezVous.filter((rdv) => progression.resultats[rdv.id]?.reussi).length} sur ${saison.rendezVous.length}`}
        </span>
      </header>
      <h3 className="carriere-saison-titre">{saison.titre}</h3>
      <p className="carriere-note">{saison.sousTitre}</p>
      <div className="carriere-revoirs">
        <Revoir scene={{ type: 'ouverture', saison: saison.id }}>Revoir l’ouverture</Revoir>
        {saisonBouclee(progression, saison) && <Revoir scene={{ type: 'fin', saison: saison.id }}>Revoir la fin</Revoir>}
      </div>
      <ul className="carriere-lignes" aria-label={`Les rendez-vous de la saison ${index + 1}`}>
        {saison.rendezVous.map((rdv, i) => {
          const r = progression.resultats[rdv.id];
          const etat = r?.reussi ? 'reussi' : rdv === courant ? 'courant' : 'a-venir';
          const suite = r?.reussi ? ['Réussi', recordDe(rdv, r)] : [etat === 'courant' ? 'À faire maintenant' : 'Après le précédent'];
          return (
            <li key={rdv.id}>
              <button
                type="button"
                className="carriere-ligne"
                data-rendez-vous={rdv.id}
                data-etat={etat}
                onClick={() => useDock.getState().push({ kind: 'element', element: rdv.id, libelle: `${i + 1}. ${rdv.titre}` })}
              >
                <span className="carriere-ligne-numero">{i + 1}</span>
                <span className="carriere-ligne-texte">
                  <b>{rdv.titre}</b>
                  <small>
                    {[epreuveSpeciale(rdv), ...suite].filter(Boolean).join(' · ')}
                  </small>
                </span>
                {r?.medaille ? (
                  <span className="carriere-medaille" data-medaille={r.medaille}>
                    {NOM_MEDAILLE[r.medaille]}
                  </span>
                ) : (
                  r?.reussi && <span className="carriere-medaille">Fait</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Un rendez-vous choisi dans sa saison : sa fiche, son résultat, et l'action qu'il permet. */
function VueRendezVous({ index, rdv, progression }: { index: number; rdv: RendezVous; progression: ProgressionCarriere }) {
  const saison = SAISONS[index]!;
  const numero = saison.rendezVous.indexOf(rdv) + 1;
  const total = saison.rendezVous.length;
  const carriere = SAISONS.flatMap((s) => s.rendezVous);
  const ouvert = carriere.indexOf(rdv) <= indexCourant(progression, carriere);
  const r = progression.resultats[rdv.id];
  return (
    <>
      <div className="carriere-corps">
        {r?.reussi && (
          <p className="carriere-resultat">
            Réussi{r.medaille ? `, ${NOM_MEDAILLE[r.medaille].toLowerCase()}` : ''}
            {recordDe(rdv, r) && ` · ${recordDe(rdv, r)}`} · prime déjà touchée
          </p>
        )}
        <FicheRendezVous panneau rdv={rdv} numero={numero} total={total} />
        {!ouvert && <p className="carriere-note">Réussis d’abord les rendez-vous d’avant : celui-ci t’attend.</p>}
      </div>
      {ouvert && (
        <Action
          rdv={rdv}
          numero={numero}
          total={total}
          label={r?.reussi ? 'Rejouer' : 'Y aller'}
          aide={r?.reussi ? 'Pour faire mieux · tout est imposé' : `Rendez-vous ${numero} · tout est imposé`}
        />
      )}
    </>
  );
}

export function CarrierePanneau() {
  const carriere = useCarriere();
  const progression = useJeu((state) => state.carriere);
  const levels = useDock((state) => state.levels);
  const vues = useJeu((state) => state.histoire);
  const scene = useHistoire((state) => state.scene);
  // L'histoire se joue en arrivant ici, une scène après l'autre, avant que l'écran ne se peigne.
  useLayoutEffect(() => {
    if (carriere.hydrated && !scene) jouerScene(sceneAJouer(vues, progression, SAISONS));
  }, [carriere.hydrated, scene, vues, progression]);
  if (!carriere.hydrated) return <p className="carriere-note">Ta carrière se relit…</p>;
  if (carriere.total === 0 || !carriere.saison) return <p className="carriere-note">Pas de carrière dans cette version : les courses libres t’attendent.</p>;
  // Les niveaux sous l'étape : la saison choisie, puis le rendez-vous choisi (une saison fermée ne s'ouvre pas).
  const saisonId = levels[1]?.kind === 'element' ? levels[1].element : null;
  const rdvId = levels[2]?.kind === 'element' ? levels[2].element : null;
  const index = SAISONS.findIndex((s) => s.id === saisonId);
  if (index >= 0 && saisonOuverte(progression, SAISONS, index)) {
    const rdv = SAISONS[index]!.rendezVous.find((x) => x.id === rdvId);
    return (
      <section className="carriere" aria-label={`Carrière, saison ${index + 1}`} data-vue={rdv ? 'rendez-vous' : 'saison'}>
        {rdv ? <VueRendezVous index={index} rdv={rdv} progression={progression} /> : <VueSaison index={index} progression={progression} />}
      </section>
    );
  }
  const { courant, numero, total, reussis, saison, saisonNumero } = carriere;
  return (
    <section className="carriere" aria-label="Carrière" data-etat={courant ? 'en-cours' : 'bouclee'} data-vue="accueil">
      <div className="carriere-corps">
        <header className="carriere-tete">
          <span className="carriere-surtitre">
            Saison {saisonNumero} · {courant ? `${numero} sur ${total}` : 'bouclée'}
          </span>
          <span className="carriere-compte">
            {reussis} sur {total} réussi{reussis > 1 ? 's' : ''}
          </span>
          <span className="carriere-saison-nom">{saison.titre}</span>
        </header>
        <Jalons saison={saison} progression={progression} courant={courant} />
        {courant ? (
          <FicheRendezVous panneau rdv={courant} numero={numero} total={total} />
        ) : (
          <div className="carriere-bouclee">
            <h3>Carrière bouclée</h3>
            <p>Toutes les saisons sont réussies. Chapeau. Une suite viendra ; d’ici là, rejoue tes épreuves pour l’or et tes records.</p>
          </div>
        )}
        <ListeSaisons progression={progression} />
        {HISTOIRE.intro.length > 0 && <Revoir scene={{ type: 'intro' }}>Revoir l’intro</Revoir>}
      </div>
      {courant && <Action rdv={courant} numero={numero} total={total} label="Jouer" aide={`Rendez-vous ${numero} · ${courant.titre}`} />}
    </section>
  );
}
