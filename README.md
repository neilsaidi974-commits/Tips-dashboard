# Tip Dashboard — SYSTEM style

3 fichiers :
- `Tip Dashboard System.html` — point d'entrée
- `system-style.css` — styles complets
- `system-app.jsx` — composants React

## Utilisation

Place les 3 fichiers dans un même dossier puis ouvre `Tip Dashboard System.html` dans un navigateur. Babel transpile le JSX au runtime — aucun build nécessaire.

## Structure

- **App** — gère l'onglet courant + état des services
- **TopBar** — titre + pill XP + onglets Aujourd'hui/Historique
- **TodayView** — formulaire + bloc-liste de la semaine en cours
- **HistoryView** — stats + filtres + groupes par semaine repliables
- **ServiceBlock** — la carte pastel tintée (le composant principal)
- **SummaryBar** — sticky bottom 3 colonnes (semaine, mardi, vendredi)

## Logique métier

- Reversements : 3% commis + 1% bar (constantes `RATE_COMMIS`, `RATE_BAR`)
- Net = CB + espèces − reversements
- Virement mardi : services mer→sam ; virement vendredi : services dim→mar
- Tint par jour : Sam/Dim=weekend (vert), Ven=projet (pêche), Lun/Mar=obligation (bleu), Mer/Jeu=rythme (lavande)
