export interface ThemeDef {
  id: string
  label: string
  /** Couleurs de la pastille d'aperçu : fond, accent. */
  swatch: [string, string]
}

/** Les valeurs de chaque thème sont dans styles/themes.css ([data-theme="…"]). */
export const THEMES: ThemeDef[] = [
  { id: 'sombre', label: 'Sombre', swatch: ['#16181d', '#7c8cff'] },
  { id: 'clair', label: 'Clair', swatch: ['#f6f7f9', '#4f5bd5'] },
  { id: 'empire', label: 'Vert empire & beige', swatch: ['#f3ecdc', '#1f5a3d'] },
  { id: 'bordeaux', label: 'Bordeaux & violet', swatch: ['#1c1018', '#b3364f'] },
  { id: 'marin', label: 'Bleu marin & turquoise', swatch: ['#0d1b2e', '#2ec4b6'] },
  { id: 'spanish', label: 'Orange & jaune', swatch: ['#fff8e6', '#e8590c'] },
]

export const DEFAULT_THEME = 'sombre'
