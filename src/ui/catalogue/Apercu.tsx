// Petites vues de série produites par tools/captures/catalogue.mjs. Incluses dans le précache,
// sans ouvrir les GLB ni télécharger tous les fonds de chargement pour parcourir le menu.
const vues = import.meta.glob<string>('./*.webp', { eager: true, import: 'default', query: '?url' });

export function Apercu({ type, id }: { type: 'lieu' | 'garage'; id?: string }) {
  const src = vues[`./${type}-${id}.webp`];
  return src ? <img className="apercu" src={src} alt="" draggable={false} /> : null;
}
