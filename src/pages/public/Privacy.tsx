// Politique de confidentialité (loi marocaine n° 09-08 relative à la protection des personnes physiques à l'égard du
// traitement des données à caractère personnel). Les durées de conservation sont celles appliquées par le site ;
// le numéro de déclaration / d'autorisation CNDP est à renseigner par Ardentia dans les paramètres (cndp_ref).
import { openConsent } from '@/lib/analytics'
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

      <H>Mesure d'audience (Google Analytics 4)</H>
      <p><strong>Uniquement si vous l'acceptez</strong> dans le bandeau « Mesure d'audience », le site utilise Google Analytics 4 (Google Ireland Ltd) pour compter les visites et savoir quelles pages et fonctions sont utilisées (fiches, téléchargement des cartes, vidéos, filtres). Finalité : mesure d'audience, pour améliorer le site. Aucune publicité, aucun remarketing, aucun croisement avec un compte Google : les signaux publicitaires sont désactivés.</p>
      <ul>
        <li>Données transmises : pages vues (adresse sans paramètres, titre), type d'appareil et de navigateur, ville ou pays approximatifs, et des informations sans nom (compétition, équipe, type de carte ou de vidéo). Jamais de nom de joueur, d'e-mail, de téléphone ni d'identifiant d'administrateur. L'administration du site n'est jamais mesurée.</li>
        <li>Cookies déposés après accord : <strong>_ga</strong> et <strong>_ga_&lt;ID&gt;</strong> (identifiant aléatoire de navigateur). Conservation des données dans Google Analytics : <strong>14 mois</strong>.</li>
        <li>Si vous refusez, rien n'est chargé ni envoyé à Google. Votre choix est gardé 6 mois ; vous pouvez le changer à tout moment avec le lien <button type="button" onClick={openConsent} className="text-neon underline">Gérer les cookies</button> en bas de chaque page (un refus supprime les cookies _ga).</li>
        <li>Les données peuvent être traitées hors du Maroc (serveurs de Google).</li>
      </ul>

      <H>Cookies et stockage local</H>
      <p>En dehors de la mesure d'audience acceptée ci-dessus, le site n'utilise ni publicité ni traceur tiers. Le stockage local du navigateur sert uniquement au fonctionnement : données de la ligue mises en cache, choix de saison, annonces fermées, choix concernant les cookies, vote déjà effectué et, pour les administrateurs, la session de connexion.</p>

      <H>Inscriptions à la Challenge Cup</H>
      <p>Le formulaire d'inscription recueille : nom et prénom, entreprise, poste, e-mail, téléphone, nombre d'équipes et de joueurs, et votre message, puis le pack choisi et la date de téléchargement de la brochure. Ces données servent uniquement à traiter votre inscription et à vous recontacter, avec votre accord. Elles ne sont <strong>jamais publiées</strong> et ne sont lisibles que par les administrateurs connectés. L'adresse IP n'est pas conservée en clair : une empreinte chiffrée sert seulement à bloquer les envois abusifs. Après l'envoi, vous recevez un lien personnel valable 30 jours pour choisir ou changer votre pack : ce lien n'ouvre que votre inscription et n'affiche ni votre e-mail ni votre téléphone.</p>

      <H>Déclarations d'accident et de blessure</H>
      <p>En cas d'accident ou de blessure pendant un match, une déclaration est établie pour l'assurance des joueurs inscrits (AtlantaSanad, Art. 2.10 du règlement) : nom, numéro de CIN, équipe, circonstances, partie du corps touchée, soins et transport, témoins, et éventuellement un certificat médical. Ces données de santé ne sont <strong>jamais publiées</strong> ni envoyées au site public : elles sont enregistrées chiffrées, consultables seulement par les super-administrateurs et les responsables accidents désignés, et transmises à l'assureur et à Ardentia uniquement sur action d'un administrateur. Chaque consultation, modification et envoi est inscrit dans un journal.</p>

      <H>Durées de conservation</H>
      <ul>
        <li>Résultats, statistiques et palmarès : conservés pour l'historique de la ligue.</li>
        <li>Pièces d'identité et justificatifs d'emploi : jusqu'à la fin de la saison concernée, puis supprimés au plus tard 12 mois après.</li>
        <li>Identifiants de vote : 12 mois.</li>
        <li>Déclarations d'accident et leurs pièces jointes : durée réglée par Ardentia (par défaut 60 mois après la clôture du dossier), puis suppression.</li>
        <li>Journal des actions des administrateurs : 24 mois.</li>
        <li>Mesure d'audience (Google Analytics, si acceptée) : 14 mois ; choix concernant les cookies : 6 mois.</li>
      </ul>

      <H>Hébergement et sécurité</H>
      <p>Les données sont hébergées chez des prestataires techniques, avec accès chiffré (HTTPS), règles d'accès par rôle et journal des actions. Ces prestataires peuvent être situés hors du Maroc.</p>

      <H>Vos droits</H>
      <p>Conformément à la loi n° 09-08, vous disposez d'un droit d'accès, de rectification et d'opposition pour des motifs légitimes, y compris pour retirer votre photo ou demander l'anonymisation de votre nom. Écrivez à <a className="text-neon underline" href={`mailto:${o.email}`}>{o.email}</a>. Vous pouvez aussi saisir la CNDP (Commission nationale de contrôle de la protection des données à caractère personnel, www.cndp.ma).</p>
    </div>
  )
}
