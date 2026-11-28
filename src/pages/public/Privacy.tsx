// Politique de confidentialité (loi marocaine n° 09-08 relative à la protection des personnes physiques à l'égard du
// traitement des données à caractère personnel). Les durées de conservation sont celles appliquées par le site ;
// le numéro de déclaration / d'autorisation CNDP est à renseigner par Ardentia dans les paramètres (cndp_ref).
import { PageHeader } from '@/components/league/Bits'
import { useLeague } from '@/hooks/useLeague'
import { useData } from '@/hooks/useData'

export default function Privacy() {
  const L = useLeague(), o = L.organizer
  const { settings } = useData()
  const cndp = (settings as { cndp_ref?: string }).cndp_ref?.trim()
  const H = ({ children }: { children: string }) => <h2 className="title-caps mt-8 text-2xl">{children}</h2>
  return (
    <div className="mx-auto max-w-3xl leading-relaxed text-muted-foreground [&_li]:mt-1.5 [&_p]:mt-3 [&_strong]:text-white [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <PageHeader title="Confidentialité" subtitle="Protection des données personnelles — loi n° 09-08" />
      <p>Le site {L.name} est édité par <strong>{o.name}</strong>, organisateur de la ligue, responsable du traitement des données décrites ci-dessous{cndp ? <> (déclaration CNDP n° {cndp})</> : null}.</p>

      <H>Données publiées</H>
      <ul>
        <li>Joueurs : nom, prénom, photo, numéro, poste, entreprise / équipe et statistiques sportives (buts, passes, cartons, XP, badges, récompenses).</li>
        <li>Équipes : nom, logo, entreprise, effectif et résultats.</li>
        <li>Matchs : scores, buteurs, passeurs, cartons, compositions et homme du match.</li>
      </ul>
      <p>Ces informations sont publiées pour l'organisation et le suivi de la compétition, à laquelle chaque joueur s'inscrit par l'intermédiaire de son entreprise.</p>

      <H>Données jamais publiées</H>
      <p>Date de naissance, CIN, téléphone, e-mail, justificatifs d'emploi, coordonnées des contacts d'équipe, notes internes et signatures des feuilles de match, ainsi que l'identité des administrateurs et opérateurs de saisie. Elles sont stockées à part et lisibles uniquement par les administrateurs connectés de la ligue.</p>

      <H>Vote de l'homme du match</H>
      <p>Pour limiter à un vote par personne, un identifiant aléatoire est enregistré dans votre navigateur et avec votre vote. Il ne permet pas de vous identifier et n'est jamais publié ; seul le total des votes l'est.</p>

      <H>Cookies et stockage local</H>
      <p>Le site n'utilise ni publicité ni traceur tiers. Le stockage local du navigateur sert uniquement au fonctionnement : données de la ligue mises en cache, choix de saison, annonces fermées, vote déjà effectué et, pour les administrateurs, la session de connexion.</p>

      <H>Durées de conservation</H>
      <ul>
        <li>Résultats, statistiques et palmarès : conservés pour l'historique de la ligue.</li>
        <li>Pièces d'identité et justificatifs d'emploi : jusqu'à la fin de la saison concernée, puis supprimés au plus tard 12 mois après.</li>
        <li>Identifiants de vote : 12 mois.</li>
        <li>Journal des actions des administrateurs : 24 mois.</li>
      </ul>

      <H>Hébergement et sécurité</H>
      <p>Les données sont hébergées chez des prestataires techniques (Supabase pour la base de données, Vercel pour le site), avec accès chiffré (HTTPS), règles d'accès par rôle et journal des actions. Ces prestataires peuvent être situés hors du Maroc.</p>

      <H>Vos droits</H>
      <p>Conformément à la loi n° 09-08, vous disposez d'un droit d'accès, de rectification et d'opposition pour des motifs légitimes, y compris pour retirer votre photo ou demander l'anonymisation de votre nom. Écrivez à <a className="text-neon underline" href={`mailto:${o.email}`}>{o.email}</a>. Vous pouvez aussi saisir la CNDP (Commission nationale de contrôle de la protection des données à caractère personnel, www.cndp.ma).</p>
    </div>
  )
}
