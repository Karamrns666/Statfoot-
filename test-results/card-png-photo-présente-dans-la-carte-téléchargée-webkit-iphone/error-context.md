# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: card-png.spec.mjs >> photo présente dans la carte téléchargée
- Location: e2e/card-png.spec.mjs:16:1

# Error details

```
Error: photo (maillot rouge) dans le PNG

expect(received).toBeGreaterThan(expected)

Expected: > 800
Received:   696
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - banner [ref=f2e4]:
      - generic [ref=f2e5]:
        - link "MBL — Morocco Business League, accueil" [ref=f2e6]:
          - /url: /
          - generic [ref=f2e7]: MBL
        - generic [ref=f2e9]:
          - link "Inscription Challenge Cup 2027" [ref=f2e10]:
            - /url: /challenge-cup-2027/inscription
            - generic [ref=f2e11]: Inscription
            - generic [ref=f2e12]: Challenge Cup 2027
          - button "Menu" [ref=f2e13] [cursor=pointer]
    - main [ref=f2e15]:
      - generic [ref=f2e16]:
        - generic [ref=f2e18]:
          - generic [ref=f2e19]:
            - button "Test Carte photo — retourner la carte" [ref=f2e20] [cursor=pointer]:
              - generic [ref=f2e21]:
                - generic [ref=f2e23]:
                  - generic [ref=f2e24]:
                    - generic [ref=f2e25]: Silver
                    - generic [ref=f2e29]: Recrue
                  - generic [ref=f2e30]:
                    - generic [aria-hidden]: C
                    - generic [aria-hidden]:
                      - generic: TC
                    - generic [ref=f2e31]:
                      - generic [ref=f2e32]: "0"
                      - generic [ref=f2e33]: XP
                  - generic [ref=f2e35]:
                    - generic [ref=f2e36]: Test
                    - generic [ref=f2e37]: Carte photo
                    - generic [ref=f2e39]:
                      - generic [ref=f2e40]: Atelier Vert Rabat
                      - generic "Nouveau" [ref=f2e42]
                  - img "Atelier Vert Rabat" [ref=f2e47]
                  - generic [ref=f2e48]:
                    - generic [ref=f2e49]:
                      - generic [ref=f2e50]: "0"
                      - generic [ref=f2e51]: MJ
                    - generic [ref=f2e52]:
                      - generic [ref=f2e53]: "0"
                      - generic [ref=f2e54]: BUT
                    - generic "Passes décisives" [ref=f2e55]:
                      - generic [ref=f2e56]: "0"
                      - generic [ref=f2e57]: PAS
                    - generic "Cartons jaunes" [ref=f2e58]:
                      - generic [ref=f2e59]: "0"
                      - generic [ref=f2e60]: CJ
                - generic [ref=f2e65]:
                  - generic [ref=f2e69]:
                    - generic [ref=f2e70]: Carte photo
                    - generic [ref=f2e71]: Test · Atelier Vert Rabat
                  - generic [ref=f2e72]:
                    - generic [ref=f2e73]: Statistiques
                    - generic [ref=f2e74]: 0XP
                  - generic [ref=f2e75]:
                    - generic [ref=f2e76]:
                      - term [ref=f2e77]:
                        - generic [ref=f2e78]: XP de la saison
                        - button [ref=f2e79]:
                          - generic [aria-hidden] [ref=f2e80]: i
                      - definition [ref=f2e81]: "0"
                    - generic [ref=f2e82]:
                      - term [ref=f2e83]:
                        - generic [ref=f2e84]: V / N / D
                      - definition [ref=f2e85]: 0 / 0 / 0
                    - generic [ref=f2e86]:
                      - term [ref=f2e87]:
                        - generic [ref=f2e88]: Buts
                      - definition [ref=f2e89]: "0"
                    - generic [ref=f2e90]:
                      - term [ref=f2e91]:
                        - generic [ref=f2e92]: Passes décisives
                      - definition [ref=f2e93]: "0"
                    - generic [ref=f2e94]:
                      - term [ref=f2e95]:
                        - generic [ref=f2e96]: Cartons J / R
                      - definition [ref=f2e97]: 0 / 0
                  - link [ref=f2e98]:
                    - /url: /joueurs/png_photo
                    - text: Voir la fiche
            - generic [ref=f2e99]:
              - button "Télécharger ma carte" [ref=f2e100] [cursor=pointer]
              - button "Partager" [ref=f2e104] [cursor=pointer]
            - generic [aria-hidden]:
              - generic:
                - generic:
                  - generic:
                    - generic:
                      - generic:
                        - generic: MBL
                        - generic: Morocco Business League
                    - generic: Organisé par
                  - generic: Atelier Vert Rabat · Saison 2026-2027
                  - generic:
                    - generic:
                      - generic:
                        - generic:
                          - generic:
                            - generic:
                              - generic:
                                - generic: Silver
                                - generic: Recrue
                              - generic:
                                - generic [aria-hidden]: C
                                - generic [aria-hidden]:
                                  - generic: TC
                                - generic:
                                  - generic: "0"
                                  - generic: XP
                              - generic:
                                - generic: Test
                                - generic: Carte photo
                                - generic: Atelier Vert Rabat
                              - generic:
                                - generic:
                                  - generic: "0"
                                  - generic: MJ
                                - generic:
                                  - generic: "0"
                                  - generic: BUT
                                - generic:
                                  - generic: "0"
                                  - generic: PAS
                                - generic:
                                  - generic: "0"
                                  - generic: CJ
          - generic [ref=f2e111]:
            - generic [ref=f2e112]:
              - generic [ref=f2e113]: Recrue · 1re saison
              - generic "Silver · 1 saison MBL" [ref=f2e114]:
                - generic [ref=f2e115]:
                  - text: Silver
                  - generic [ref=f2e118]: · 1 s.
            - heading "Test Carte photo" [level=1] [ref=f2e119]
            - generic [ref=f2e120]:
              - link [ref=f2e121]:
                - /url: /equipes/t26_avr
                - img "Atelier Vert Rabat" [ref=f2e122]
                - text: Atelier Vert Rabat
              - generic [ref=f2e123]: n°2
            - generic [ref=f2e124]:
              - generic [ref=f2e125]:
                - generic [ref=f2e126]:
                  - text: XP saison
                  - 'button "XP saison : définition" [ref=f2e127]':
                    - generic [aria-hidden] [ref=f2e128]: i
                - generic [ref=f2e129]: "0"
              - generic [ref=f2e130]:
                - generic [ref=f2e131]: Rang joueurs
                - generic [ref=f2e132]: —
              - generic [ref=f2e133]:
                - generic [ref=f2e134]: Rang buteurs
                - generic [ref=f2e135]: —
                - generic [ref=f2e136]: 0 buts
              - generic [ref=f2e137]:
                - generic [ref=f2e138]:
                  - text: Badges
                  - 'button "Badges : définition" [ref=f2e139]':
                    - generic [aria-hidden] [ref=f2e140]: i
                - generic [ref=f2e141]: 0 / 22
        - generic [ref=f2e142]:
          - generic [ref=f2e143]:
            - generic [ref=f2e144]: Buts
            - generic [ref=f2e145]: "0"
          - generic [ref=f2e146]:
            - generic [ref=f2e147]: Passes décisives
            - generic [ref=f2e148]: "0"
          - generic [ref=f2e149]:
            - generic [ref=f2e150]: Matchs avec stats
            - generic [ref=f2e151]: "0"
          - generic [ref=f2e152]:
            - generic [ref=f2e153]: Série en cours
            - generic [ref=f2e156]: "0"
            - generic [ref=f2e157]: record 0 · matchs décisifs d'affilée
          - generic [ref=f2e158]:
            - generic [ref=f2e159]:
              - text: Meilleure note
              - 'button "Meilleure note : définition" [ref=f2e160]':
                - generic [aria-hidden] [ref=f2e161]: i
            - generic [ref=f2e162]: —
            - generic [ref=f2e163]: sur 10
        - generic [ref=f2e164]:
          - generic [ref=f2e165]:
            - generic [ref=f2e166]: Tirs
            - generic [ref=f2e167]: –
            - generic [ref=f2e168]: tirs non saisis
          - generic [ref=f2e169]:
            - generic [ref=f2e170]: Tirs cadrés
            - generic [ref=f2e171]: –
            - generic [ref=f2e172]: buts compris
          - generic [ref=f2e173]:
            - generic [ref=f2e174]: Précision
            - generic [ref=f2e175]: –
            - generic [ref=f2e176]: tirs cadrés / tirs
          - generic [ref=f2e177]:
            - generic [ref=f2e178]: Tirs par but
            - generic [ref=f2e179]: –
            - generic [ref=f2e180]: tirs nécessaires pour marquer
        - generic [ref=f2e181]:
          - generic [ref=f2e182]:
            - heading "Défis" [level=2] [ref=f2e183]
            - paragraph [ref=f2e188]: Objectifs calculés sur les 5 derniers matchs du joueur.
            - paragraph [ref=f2e189]: Les défis apparaissent après 2 matchs joués.
          - generic [ref=f2e190]:
            - heading "Défends ta place" [level=2] [ref=f2e191]
            - paragraph [ref=f2e201]: Pas encore classé cette saison.
          - generic [ref=f2e202]:
            - heading "Titres" [level=2] [ref=f2e203]
            - paragraph [ref=f2e210]: "Aucun titre pour l’instant. Prochain titre accessible : Joueur du mois, attribué chaque mois par la ligue."
        - generic [ref=f2e211]:
          - generic [ref=f2e213]:
            - heading "Collection de badges" [level=2] [ref=f2e214]
            - paragraph [ref=f2e216]: Touchez un badge pour voir sa condition exacte, ses paliers et qui l’a obtenu
          - generic [ref=f2e217]:
            - generic [ref=f2e218]:
              - img "0 badges débloqués sur 22" [ref=f2e219]:
                - generic [ref=f2e222]: 0%
              - generic [ref=f2e223]:
                - generic [ref=f2e224]: 0 / 22 badges
                - generic [ref=f2e225]:
                  - generic [ref=f2e226]: 0 commun
                  - generic [ref=f2e227]: · 0 rare
                  - generic [ref=f2e228]: · 0 épique
                  - generic [ref=f2e229]: · 0 légendaire
            - group "Filtrer par rareté" [ref=f2e230]:
              - button "Toutes raretés" [ref=f2e231] [cursor=pointer]
              - button "Légendaire" [ref=f2e232] [cursor=pointer]
              - button "Épique" [ref=f2e233] [cursor=pointer]
              - button "Rare" [ref=f2e234] [cursor=pointer]
              - button "Commun" [ref=f2e235] [cursor=pointer]
            - group "Filtrer par catégorie" [ref=f2e236]:
              - button "Toutes catégories" [ref=f2e237] [cursor=pointer]
              - button "Attaque" [ref=f2e238] [cursor=pointer]
              - button "Création" [ref=f2e239] [cursor=pointer]
              - button "Régularité" [ref=f2e240] [cursor=pointer]
              - button "Spécial" [ref=f2e241] [cursor=pointer]
              - generic [ref=f2e242]:
                - text: Trier
                - combobox "Trier" [ref=f2e243]:
                  - option "par rareté" [selected]
                  - option "par progression"
                  - option "par nom"
            - generic [ref=f2e244]:
              - button "Machine à buts (verrouillé) Machine à buts Légendaire · IV Marquer 20 buts 0 / 20" [ref=f2e245] [cursor=pointer]:
                - img "Machine à buts (verrouillé)" [ref=f2e246]:
                  - generic [ref=f2e272]: IV
                - generic [ref=f2e287]: Machine à buts
                - generic [ref=f2e288]: Légendaire · IV
                - generic [ref=f2e289]: Marquer 20 buts
                - generic [ref=f2e290]: 0 / 20
              - button "Architecte (verrouillé) Architecte Légendaire · IV Délivrer 20 passes décisives 0 / 20" [ref=f2e293] [cursor=pointer]:
                - img "Architecte (verrouillé)" [ref=f2e294]:
                  - generic [ref=f2e314]: IV
                - generic [ref=f2e329]: Architecte
                - generic [ref=f2e330]: Légendaire · IV
                - generic [ref=f2e331]: Délivrer 20 passes décisives
                - generic [ref=f2e332]: 0 / 20
              - button "Total football (verrouillé) Total football Légendaire · III 10 matchs avec au moins 1 but et 1 passe décisive 0 / 10" [ref=f2e335] [cursor=pointer]:
                - img "Total football (verrouillé)" [ref=f2e336]:
                  - generic [ref=f2e364]: III
                - generic [ref=f2e378]: Total football
                - generic [ref=f2e379]: Légendaire · III
                - generic [ref=f2e380]: 10 matchs avec au moins 1 but et 1 passe décisive
                - generic [ref=f2e381]: 0 / 10
              - button "Intouchable (verrouillé) Intouchable Légendaire · IV 10 matchs notés 8,0 ou plus 0 / 10" [ref=f2e384] [cursor=pointer]:
                - img "Intouchable (verrouillé)" [ref=f2e385]:
                  - generic [ref=f2e405]: IV
                - generic [ref=f2e420]: Intouchable
                - generic [ref=f2e421]: Légendaire · IV
                - generic [ref=f2e422]: 10 matchs notés 8,0 ou plus
                - generic [ref=f2e423]: 0 / 10
              - button "Finisseur (verrouillé) Finisseur Épique · III Marquer 10 buts 0 / 10" [ref=f2e426] [cursor=pointer]:
                - img "Finisseur (verrouillé)" [ref=f2e427]:
                  - generic [ref=f2e454]: III
                - generic [ref=f2e468]: Finisseur
                - generic [ref=f2e469]: Épique · III
                - generic [ref=f2e470]: Marquer 10 buts
                - generic [ref=f2e471]: 0 / 10
              - button "Maestro (verrouillé) Maestro Épique · III Délivrer 10 passes décisives 0 / 10" [ref=f2e474] [cursor=pointer]:
                - img "Maestro (verrouillé)" [ref=f2e475]:
                  - generic [ref=f2e494]: III
                - generic [ref=f2e508]: Maestro
                - generic [ref=f2e509]: Épique · III
                - generic [ref=f2e510]: Délivrer 10 passes décisives
                - generic [ref=f2e511]: 0 / 10
              - button "Double menace (verrouillé) Double menace Épique · II 5 matchs avec au moins 1 but et 1 passe décisive 0 / 5" [ref=f2e514] [cursor=pointer]:
                - img "Double menace (verrouillé)" [ref=f2e515]:
                  - generic [ref=f2e528]: II
                - generic [ref=f2e541]: Double menace
                - generic [ref=f2e542]: Épique · II
                - generic [ref=f2e543]: 5 matchs avec au moins 1 but et 1 passe décisive
                - generic [ref=f2e544]: 0 / 5
              - button "Patron (verrouillé) Patron Épique · III 8 matchs notés 7,5 ou plus 0 / 8" [ref=f2e547] [cursor=pointer]:
                - img "Patron (verrouillé)" [ref=f2e548]:
                  - generic [ref=f2e556]: C
                  - generic [ref=f2e560]: C
                  - generic [ref=f2e561]: III
                - generic [ref=f2e575]: Patron
                - generic [ref=f2e576]: Épique · III
                - generic [ref=f2e577]: 8 matchs notés 7,5 ou plus
                - generic [ref=f2e578]: 0 / 8
              - button "Badge secret (verrouillé) ??? Épique Badge secret" [ref=f2e581] [cursor=pointer]:
                - img "Badge secret (verrouillé)" [ref=f2e582]
                - generic [ref=f2e615]: "???"
                - generic [ref=f2e616]: Épique
                - generic [ref=f2e617]: Badge secret
              - button "Chasseur (verrouillé) Chasseur Épique Marquer 3 buts contre une équipe du top 3 0 / 3" [ref=f2e621] [cursor=pointer]:
                - img "Chasseur (verrouillé)" [ref=f2e622]
                - generic [ref=f2e645]: Chasseur
                - generic [ref=f2e646]: Épique
                - generic [ref=f2e647]: Marquer 3 buts contre une équipe du top 3
                - generic [ref=f2e648]: 0 / 3
              - button "Buteur confirmé (verrouillé) Buteur confirmé Rare · II Marquer 5 buts 0 / 5" [ref=f2e651] [cursor=pointer]:
                - img "Buteur confirmé (verrouillé)" [ref=f2e652]:
                  - generic [ref=f2e679]: II
                - generic [ref=f2e692]: Buteur confirmé
                - generic [ref=f2e693]: Rare · II
                - generic [ref=f2e694]: Marquer 5 buts
                - generic [ref=f2e695]: 0 / 5
              - button "Créateur (verrouillé) Créateur Rare · II Délivrer 5 passes décisives 0 / 5" [ref=f2e698] [cursor=pointer]:
                - img "Créateur (verrouillé)" [ref=f2e699]:
                  - generic [ref=f2e716]: II
                - generic [ref=f2e729]: Créateur
                - generic [ref=f2e730]: Rare · II
                - generic [ref=f2e731]: Délivrer 5 passes décisives
                - generic [ref=f2e732]: 0 / 5
              - button "Polyvalent (verrouillé) Polyvalent Rare · I 3 matchs avec au moins 1 but et 1 passe décisive 0 / 3" [ref=f2e735] [cursor=pointer]:
                - img "Polyvalent (verrouillé)" [ref=f2e736]:
                  - generic [ref=f2e761]: I
                - generic [ref=f2e773]: Polyvalent
                - generic [ref=f2e774]: Rare · I
                - generic [ref=f2e775]: 3 matchs avec au moins 1 but et 1 passe décisive
                - generic [ref=f2e776]: 0 / 3
              - button "Fiable (verrouillé) Fiable Rare · II 5 matchs notés 7,0 ou plus 0 / 5" [ref=f2e779] [cursor=pointer]:
                - img "Fiable (verrouillé)" [ref=f2e780]:
                  - generic [ref=f2e795]: II
                - generic [ref=f2e808]: Fiable
                - generic [ref=f2e809]: Rare · II
                - generic [ref=f2e810]: 5 matchs notés 7,0 ou plus
                - generic [ref=f2e811]: 0 / 5
              - button "Hat-trick (verrouillé) Hat-trick Rare Marquer 3 buts dans un match 0 / 1" [ref=f2e814] [cursor=pointer]:
                - img "Hat-trick (verrouillé)" [ref=f2e815]
                - generic [ref=f2e874]: Hat-trick
                - generic [ref=f2e875]: Rare
                - generic [ref=f2e876]: Marquer 3 buts dans un match
                - generic [ref=f2e877]: 0 / 1
              - button "Homme du match (verrouillé) Homme du match Rare Être élu homme du match 0 / 1" [ref=f2e880] [cursor=pointer]:
                - img "Homme du match (verrouillé)" [ref=f2e881]
                - generic [ref=f2e902]: Homme du match
                - generic [ref=f2e903]: Rare
                - generic [ref=f2e904]: Être élu homme du match
                - generic [ref=f2e905]: 0 / 1
              - button "En feu (verrouillé) En feu Rare Être décisif (but ou passe) 3 matchs de suite 0 / 3" [ref=f2e908] [cursor=pointer]:
                - img "En feu (verrouillé)" [ref=f2e909]
                - generic [ref=f2e930]: En feu
                - generic [ref=f2e931]: Rare
                - generic [ref=f2e932]: Être décisif (but ou passe) 3 matchs de suite
                - generic [ref=f2e933]: 0 / 3
              - button "Perfectionniste (verrouillé) Perfectionniste Rare Réussir les 3 défis d’une même journée 0 / 3" [ref=f2e936] [cursor=pointer]:
                - img "Perfectionniste (verrouillé)" [ref=f2e937]
                - generic [ref=f2e962]: Perfectionniste
                - generic [ref=f2e963]: Rare
                - generic [ref=f2e964]: Réussir les 3 défis d’une même journée
                - generic [ref=f2e965]: 0 / 3
              - button "Premier but (verrouillé) Premier but Commun · I Marquer 1 but 0 / 1" [ref=f2e968] [cursor=pointer]:
                - img "Premier but (verrouillé)" [ref=f2e969]:
                  - generic [ref=f2e992]: I
                - generic [ref=f2e1004]: Premier but
                - generic [ref=f2e1005]: Commun · I
                - generic [ref=f2e1006]: Marquer 1 but
                - generic [ref=f2e1007]: 0 / 1
              - button "Premier service (verrouillé) Premier service Commun · I Délivrer 1 passe décisive 0 / 1" [ref=f2e1010] [cursor=pointer]:
                - img "Premier service (verrouillé)" [ref=f2e1011]:
                  - generic [ref=f2e1034]: I
                - generic [ref=f2e1046]: Premier service
                - generic [ref=f2e1047]: Commun · I
                - generic [ref=f2e1048]: Délivrer 1 passe décisive
                - generic [ref=f2e1049]: 0 / 1
              - button "Solide (verrouillé) Solide Commun · I 3 matchs notés 7,0 ou plus 0 / 3" [ref=f2e1052] [cursor=pointer]:
                - img "Solide (verrouillé)" [ref=f2e1053]:
                  - generic [ref=f2e1066]: I
                - generic [ref=f2e1078]: Solide
                - generic [ref=f2e1079]: Commun · I
                - generic [ref=f2e1080]: 3 matchs notés 7,0 ou plus
                - generic [ref=f2e1081]: 0 / 3
              - button "Doublé (verrouillé) Doublé Commun Marquer 2 buts dans un match 0 / 1" [ref=f2e1084] [cursor=pointer]:
                - img "Doublé (verrouillé)" [ref=f2e1085]
                - generic [ref=f2e1130]: Doublé
                - generic [ref=f2e1131]: Commun
                - generic [ref=f2e1132]: Marquer 2 buts dans un match
                - generic [ref=f2e1133]: 0 / 1
          - paragraph [ref=f2e1136]: "26 badges au total, dont 4 réservés aux gardiens. Note sur 10 calculée à partir des actions du match : but +0,8 ; passe décisive +0,5 ; victoire +0,4, défaite −0,4 ; homme du match +0,5 ; carton jaune −0,4, rouge −1,5 ; gardien : arrêt +0,1, but encaissé −0,15, clean sheet +1. Le total part de 6 et se rapproche de 10 sans l’atteindre, pour départager les grosses performances. Note v2 (joueurs de champ, matchs à partir du 29/11/2026) : en plus, tir cadré non marqué +0,15 ; bonus de précision +0,3 avec au moins 3 tirs dont 60 % cadrés ; tir non cadré au-delà du 3e −0,05 ; total des tirs entre −0,3 et +0,8. Un match sans tirs saisis compte 0 (« tirs non saisis »), comme un joueur sans tir (« 0 tir »). Les matchs précédents gardent leur note v1. Le Match des capitaines ne débloque aucun badge."
        - generic [ref=f2e1137]:
          - heading "Détail de l’XP" [level=2] [ref=f2e1138]
          - table [ref=f2e1140]:
            - rowgroup [ref=f2e1141]:
              - row [ref=f2e1142]:
                - columnheader [ref=f2e1143]:
                  - button "Date" [ref=f2e1144] [cursor=pointer]:
                    - generic [aria-hidden] [ref=f2e1146]: ↑
                - columnheader [ref=f2e1147]:
                  - button "Adversaire" [ref=f2e1148] [cursor=pointer]
                - columnheader [ref=f2e1150]:
                  - button "B" [ref=f2e1151] [cursor=pointer]
                - columnheader [ref=f2e1153]:
                  - button "PD" [ref=f2e1154] [cursor=pointer]
                - columnheader [ref=f2e1156]:
                  - button "Import." [ref=f2e1157] [cursor=pointer]
                - columnheader [ref=f2e1159]:
                  - button "Résultat" [ref=f2e1160] [cursor=pointer]
                - columnheader [ref=f2e1162]:
                  - button "Sanctions" [ref=f2e1163] [cursor=pointer]
                - columnheader [ref=f2e1165]:
                  - button "Note" [ref=f2e1166] [cursor=pointer]
                - columnheader [ref=f2e1168]:
                  - button "XP" [ref=f2e1169] [cursor=pointer]
            - rowgroup
          - paragraph [ref=f2e1171]: Pas encore d’XP cette saison.
        - generic [ref=f2e1172]:
          - heading "Historique par saison" [level=2] [ref=f2e1173]
          - table [ref=f2e1175]:
            - rowgroup [ref=f2e1176]:
              - row [ref=f2e1177]:
                - columnheader [ref=f2e1178]:
                  - button "Saison" [ref=f2e1179] [cursor=pointer]:
                    - generic [aria-hidden] [ref=f2e1181]: ↓
                - columnheader [ref=f2e1182]:
                  - button "MJ" [ref=f2e1183] [cursor=pointer]
                - columnheader [ref=f2e1185]:
                  - button "Buts" [ref=f2e1186] [cursor=pointer]
                - columnheader [ref=f2e1188]:
                  - button "Passes" [ref=f2e1189] [cursor=pointer]
                - columnheader [ref=f2e1191]:
                  - button "XP" [ref=f2e1192] [cursor=pointer]
            - rowgroup [ref=f2e1194]:
              - row [ref=f2e1195]:
                - cell "Saison 2026-2027" [ref=f2e1196]
                - cell "0" [ref=f2e1197]
                - cell "0" [ref=f2e1198]
                - cell "0" [ref=f2e1199]
                - cell "0" [ref=f2e1200]
        - paragraph [ref=f2e1201]: Test Carte photo · XP calculé selon le barème de la saison, recalculé depuis les événements de match.
    - contentinfo [ref=f2e1202]:
      - generic [ref=f2e1203]:
        - generic [ref=f2e1204]:
          - img "Morocco Business League" [ref=f2e1205]
          - generic [ref=f2e1206]:
            - generic [ref=f2e1207]: Morocco Business League
            - paragraph [ref=f2e1208]: 1ère LIGUE DE FOOTBALL INTER‑ENTREPRISES AU MAROC
            - paragraph [ref=f2e1209]: الدوري الوطني للشركات لكرة القدم
            - link [ref=f2e1210]:
              - /url: https://www.ardentia.ma
              - text: Organisé par
              - img "Ardentia" [ref=f2e1211]
        - generic [ref=f2e1212]:
          - generic [ref=f2e1213]: Contact
          - link "contact@ardentia.ma" [ref=f2e1214]:
            - /url: mailto:contact@ardentia.ma
          - link "+212 6 60 63 11 27" [ref=f2e1218]:
            - /url: tel:+212660631127
          - link "39, Av Lalla Yaqout, 1er étage, Apt n°1, Casablanca" [ref=f2e1221]:
            - /url: https://www.google.com/maps/search/?api=1&query=39%2C%20Av%20Lalla%20Yaqout%2C%201er%20%C3%A9tage%2C%20Apt%20n%C2%B01%2C%20Casablanca
          - link "www.ardentia.ma" [ref=f2e1225]:
            - /url: https://www.ardentia.ma
          - generic [ref=f2e1229]:
            - link "WhatsApp" [ref=f2e1230]:
              - /url: https://wa.me/212660631127?text=Bonjour%2C%20je%20vous%20contacte%20depuis%20le%20site%20de%20la%20Morocco%20Business%20League.
            - link "Appeler" [ref=f2e1234]:
              - /url: tel:+212660631127
        - generic [ref=f2e1237]:
          - generic [ref=f2e1238]: Suivez-nous
          - list [ref=f2e1239]:
            - listitem [ref=f2e1240]:
              - link [ref=f2e1241]:
                - /url: https://www.instagram.com/morocco.business.league/
            - listitem [ref=f2e1247]:
              - link [ref=f2e1248]:
                - /url: https://www.instagram.com/ardentia.ma/
            - listitem [ref=f2e1254]:
              - link [ref=f2e1255]:
                - /url: https://www.linkedin.com/company/ardentia-agence/
          - generic [ref=f2e1260]:
            - link "Règlement" [ref=f2e1261]:
              - /url: /reglement
            - link "Discipline" [ref=f2e1262]:
              - /url: /discipline
            - link "Historique" [ref=f2e1263]:
              - /url: /historique
            - link "Pré-saison" [ref=f2e1264]:
              - /url: /pre-saison
            - link "Équipe type" [ref=f2e1265]:
              - /url: /equipe-type
            - link "Badges" [ref=f2e1266]:
              - /url: /badges
            - link "Glossaire" [ref=f2e1267]:
              - /url: /glossaire
            - link "Match des capitaines" [ref=f2e1268]:
              - /url: /match-des-capitaines
            - link "Média" [ref=f2e1269]:
              - /url: /media
            - link "Confidentialité" [ref=f2e1270]:
              - /url: /confidentialite
            - button "Gérer les cookies" [ref=f2e1271]
            - link "Espace admin" [ref=f2e1272]:
              - /url: /admin
      - generic [ref=f2e1273]: © 2026 Morocco Business League · organisée par Ardentia
    - complementary "Annonce" [ref=f2e1275]:
      - generic [ref=f2e1279]:
        - generic [ref=f2e1280]:
          - generic [ref=f2e1281]: INSCRIPTIONS OUVERTES
          - generic [ref=f2e1282]: ONE 2027 · 18 au 20 juin
        - link "Visiter le site ONE (nouvel onglet)" [ref=f2e1283]:
          - /url: https://one-entreprises.ma/
          - text: Visiter le site ONE
          - generic [ref=f2e1287]: (nouvel onglet)
      - button "Fermer l'annonce" [ref=f2e1288]
  - generic [ref=f2e1292]: Carte téléchargée
```

# Test source

```ts
  1  | // Carte joueur téléchargée (PNG 1080 × 1350) : la photo (détourée ou normale) doit y figurer, comme à l'écran ;
  2  | // sans photo, la silhouette. Photos servies comme celles du site, puis le PNG est analysé pixel par pixel.
  3  | import { expect, test } from '@playwright/test'
  4  | import fs from 'node:fs'
  5  | import path from 'node:path'
  6  | import { fileURLToPath } from 'node:url'
  7  | import { FROZEN } from './routes.mjs'
  8  | 
  9  | const dir = path.dirname(fileURLToPath(import.meta.url))
  10 | const PHOTO = fs.readFileSync(path.join(dir, 'fixtures/test-photo.jpg')) // maillot rouge (200, 40, 40)
  11 | const CUTOUT = fs.readFileSync(path.join(dir, 'fixtures/test-cutout.png')) // maillot bleu (30, 90, 200)
  12 | const KINDS = ['cutout', 'photo', 'none']
  13 | // le service worker du site prend les requêtes d'images avant l'interception de Playwright sous WebKit : bloqué ici
  14 | test.use({ serviceWorkers: 'block' })
  15 | 
  16 | test('photo présente dans la carte téléchargée', async ({ page }, info) => {
  17 |   test.setTimeout(120_000)
  18 |   await page.clock.setFixedTime(FROZEN)
  19 |   page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${info.project.name}] console ${m.type()}: ${m.text().slice(0, 200)}`) })
  20 |   page.on('pageerror', (e) => console.log(`[${info.project.name}] pageerror: ${e.message.slice(0, 200)}`))
  21 |   await page.route('**/test-photo.jpg', (r) => r.fulfill({ body: PHOTO, contentType: 'image/jpeg', headers: { 'Access-Control-Allow-Origin': '*' } }))
  22 |   await page.route('**/test-cutout.png', (r) => r.fulfill({ body: CUTOUT, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }))
  23 |   await page.goto('/')
  24 |   await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:Team'))
  25 |   await page.evaluate((kinds) => {
  26 |     const K = 'statfoot:v1:', get = (n) => JSON.parse(localStorage.getItem(K + n) || '[]')
  27 |     const teams = get('Team').filter((t) => t.season_id === 'season_2026'), players = get('Player')
  28 |     kinds.forEach((k, i) => players.push({ id: `png_${k}`, first_name: 'Test', last_name: `Carte ${k}`, number: i + 1, team_id: teams[i].id, season_ids: ['season_2026'], status: 'active', created_date: '2025-01-01T00:00:00Z', updated_date: '2025-01-01T00:00:00Z',
  29 |       ...(k === 'cutout' ? { photo_url: '/test-photo.jpg', photo_cutout_url: '/test-cutout.png', photo_cutout_source: '/test-photo.jpg' } : k === 'photo' ? { photo_url: '/test-photo.jpg', photo_card_mode: 'original' } : {}) }))
  30 |     localStorage.setItem(K + 'Player', JSON.stringify(players))
  31 |   }, KINDS)
  32 |   for (const k of KINDS) {
  33 |     await page.goto(`/joueurs/png_${k}`)
  34 |     const btn = page.getByRole('button', { name: /Télécharger ma carte/ })
  35 |     await btn.waitFor({ timeout: 20_000 })
  36 |     await page.waitForTimeout(1500)
  37 |     if (k === 'cutout') console.log(`[${info.project.name}] DIAG`, JSON.stringify(await page.evaluate(async () => {
  38 |       const out = { states: [...document.querySelectorAll('[data-photo-state]')].map((e) => e.getAttribute('data-photo-state')) }
  39 |       const step = async (name, fn) => { try { out[name] = await fn() } catch (e) { out[name] = 'ERREUR ' + (e && e.message || e) } }
  40 |       let img
  41 |       await step('load', () => new Promise((res, rej) => { img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => res(`${img.naturalWidth}x${img.naturalHeight}`); img.onerror = () => rej(new Error('onerror')); img.src = '/test-cutout.png' }))
  42 |       const c = document.createElement('canvas'); c.width = 200; c.height = 300
  43 |       await step('draw', () => { c.getContext('2d').drawImage(img, 0, 0, 200, 300); return 'ok' })
  44 |       await step('getImageData', () => { c.getContext('2d').getImageData(0, 0, 10, 10); return 'ok' })
  45 |       await step('toDataURL', () => c.toDataURL('image/png').length)
  46 |       await step('fetch', async () => { const r = await fetch('/test-cutout.png', { mode: 'cors', credentials: 'omit' }); return r.status + ' ' + r.headers.get('content-type') })
  47 |       return out
  48 |     })))
  49 |     // le téléchargement est intercepté : on récupère le PNG produit (lien <a download>)
  50 |     await page.evaluate(() => { window.__png = null; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__png = this.href; return } return o.call(this) } })
  51 |     await btn.click()
  52 |     await page.waitForFunction(() => !!window.__png, null, { timeout: 30_000 })
  53 |     const r = await page.evaluate(async () => {
  54 |       const im = new Image(); im.src = window.__png; await im.decode()
  55 |       const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight
  56 |       const x = c.getContext('2d'); x.drawImage(im, 0, 0)
  57 |       const d = x.getImageData(0, 0, c.width, c.height).data
  58 |       let red = 0, blue = 0
  59 |       for (let i = 0; i < d.length; i += 16) { const [R, G, B] = [d[i], d[i + 1], d[i + 2]]; if (R > 150 && G < 90 && B < 90) red++; if (B > 150 && R < 90 && G > 50 && G < 140) blue++ }
  60 |       // bandeau blanc du logo : lignes dont les pixels blancs s'étendent sur plus de 400 px (coins arrondis exclus)
  61 |       const rows = []
  62 |       for (let y = 0; y < c.height; y++) {
  63 |         let x0 = -1, x1 = -1, n = 0
  64 |         for (let xx = 0; xx < c.width; xx++) { const i = (y * c.width + xx) * 4; if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) { if (x0 < 0) x0 = xx; x1 = xx; n++ } }
  65 |         if (x1 - x0 > 400 && n > 120) rows.push({ y, w: x1 - x0 + 1 })
  66 |       }
  67 |       // plus longue suite de lignes consécutives
  68 |       let best = [], cur = []
  69 |       for (const r of rows) { if (cur.length && r.y !== cur.at(-1).y + 1) cur = []; cur.push(r); if (cur.length > best.length) best = cur.slice() }
  70 |       const bw = best.length ? Math.max(...best.map((r) => r.w)) : 0
  71 |       return { w: c.width, h: c.height, red, blue, url: c.toDataURL('image/png'), banner: { w: bw, h: best.length } }
  72 |     })
  73 |     fs.mkdirSync(`e2e/__screenshots__/${info.project.name}`, { recursive: true })
  74 |     fs.writeFileSync(`e2e/__screenshots__/${info.project.name}/carte-png-${k}.png`, Buffer.from(r.url.split(',')[1], 'base64'))
  75 |     await page.screenshot({ path: `e2e/__screenshots__/${info.project.name}/carte-ecran-${k}.png` })
  76 |     console.log(`[${info.project.name}] ${k}: ${r.w}×${r.h} rouge=${r.red} bleu=${r.blue}`)
  77 |     expect([r.w, r.h]).toEqual([1080, 1350])
  78 |     // bandeau du logo identique à l'écran et dans le PNG : la composition exportée (hors écran) et la carte affichée
  79 |     // ont la même géométrie (part de la largeur, rapport, position relative) et le même fichier de logo
  80 |     const geo = await page.evaluate(() => [...document.querySelectorAll('[data-card-banner]')].map((b) => {
  81 |       const card = b.closest('.pcard'); const rb = b.getBoundingClientRect(), rc = card.getBoundingClientRect()
  82 |       return { off: rb.left < -10000, part: rb.width / rc.width, ratio: rb.width / rb.height, top: (rb.top - rc.top) / rc.height, src: b.querySelector('img')?.getAttribute('src')?.slice(0, 60) }
  83 |     }))
  84 |     const screen = geo.find((g) => !g.off), exp = geo.find((g) => g.off)
  85 |     console.log(`[${info.project.name}] bandeau ${k}: écran ${JSON.stringify(screen)} · export ${JSON.stringify(exp)} · PNG ${r.banner.w}×${r.banner.h}`)
  86 |     expect(screen, 'bandeau du logo sur la carte affichée').toBeTruthy()
  87 |     expect(exp, 'bandeau du logo dans la carte exportée').toBeTruthy()
  88 |     expect(screen.part).toBeGreaterThan(0.72); expect(screen.part).toBeLessThan(0.8)
  89 |     // cadre de la carte en px fixes : la part varie de ~1 % entre une petite carte et la carte 1080 px
  90 |     expect(Math.abs(exp.part - screen.part)).toBeLessThan(0.025)
  91 |     expect(Math.abs(exp.ratio - screen.ratio)).toBeLessThan(0.15)
  92 |     expect(Math.abs(exp.top - screen.top)).toBeLessThan(0.02)
  93 |     expect(exp.src).toBe(screen.src)
  94 |     expect(r.banner.h, 'bandeau du logo visible dans le PNG').toBeGreaterThan(40)
  95 |     if (k === 'cutout') expect(r.blue, 'photo détourée (maillot bleu) dans le PNG').toBeGreaterThan(800)
> 96 |     if (k === 'photo') expect(r.red, 'photo (maillot rouge) dans le PNG').toBeGreaterThan(800)
     |                                                                           ^ Error: photo (maillot rouge) dans le PNG
  97 |   }
  98 | })
  99 | 
```