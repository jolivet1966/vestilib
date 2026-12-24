export default function CGVPage() {
  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="bg-[#073590] px-4 pt-10 pb-6">
        <div className="max-w-lg md:max-w-2xl mx-auto">
          <p className="text-[#F5C84A] text-xs font-semibold uppercase tracking-wider mb-1">Vestilib</p>
          <h1 className="text-white text-2xl font-black">Conditions Générales de Vente</h1>
          <p className="text-white/50 text-sm mt-1">Version du 24 décembre 2026</p>
        </div>
      </div>

      <div className="max-w-lg md:max-w-2xl mx-auto px-4 md:px-8 py-6 md:py-10 space-y-6">

        <Section titre="1. Éditeur et objet">
          <p>La plateforme VESTILIB (ci-après « la Plateforme ») est éditée par Jean-Luc Jolivet, entrepreneur dont l'activité est exercée dans le cadre de la couveuse d'entreprises ALTITUDE (association déclarée, SIREN 424 845 949, 3 rue Pagesy, 34000 Montpellier). Responsable de la publication : Jean-Luc Jolivet.</p>
          <p className="mt-2">Les présentes Conditions Générales de Vente (CGV) régissent les relations contractuelles entre la Plateforme et toute personne, physique ou morale, utilisant ses services en qualité de client ou d'hôte (ci-après « l'Utilisateur »).</p>
          <p className="mt-2">VESTILIB est une plateforme de mise en relation permettant aux utilisateurs de déposer temporairement leurs affaires personnelles (bagages, vêtements, équipements) auprès de particuliers ou professionnels référencés (les « hôtes »).</p>
        </Section>

        <Section titre="2. Inscription et compte utilisateur">
          <p>L'accès aux services VESTILIB nécessite la création d'un compte. L'Utilisateur s'engage à fournir des informations exactes et à les maintenir à jour. Toute inscription est réservée aux personnes majeures (18 ans et plus).</p>
          <p className="mt-2">L'Utilisateur est seul responsable de la confidentialité de ses identifiants de connexion.</p>
        </Section>

        <Section titre="3. Description du service">
          <p>VESTILIB met en relation des clients souhaitant déposer des effets personnels avec des hôtes proposant un espace de stockage temporaire. VESTILIB agit en qualité d'intermédiaire et n'est pas partie au contrat de dépôt conclu entre le client et l'hôte.</p>
          <p className="mt-2">Les prestations disponibles (type de dépôt, durée) sont affichées sur la page de profil de chaque hôte. Le tarif de chaque prestation est fixé par VESTILIB, par article déposé, et affiché avant la validation de la réservation.</p>
          <p className="mt-2">VESTILIB met à disposition la Plateforme, encaisse les paiements via Stripe, retient les fonds jusqu'au dépôt et verse leur part aux hôtes dans les conditions décrites aux articles 6 et 7.</p>
        </Section>

        <Section titre="4. Réservation et paiement">
          <p>Selon le choix de l'hôte, la réservation est immédiate ou soumise à sa validation : dans ce second cas, le client reçoit un lien de paiement une fois sa demande acceptée. Une réservation peut être effectuée jusqu'à 7 jours avant la date de la prestation.</p>
          <p className="mt-2">Le paiement fait d'abord l'objet d'une autorisation sur la carte du client. La réservation est effective après cette autorisation, et le client reçoit un code de réservation unique par email. Le montant est ensuite encaissé 48 h avant la prestation. Pour une réservation effectuée moins de 48 h avant la prestation, le montant est encaissé immédiatement.</p>
          <p className="mt-2">Si le montant ne peut pas être encaissé, le client en est informé par email et doit renouveler son opération pour valider sa réservation.</p>
          <p className="mt-2">Les prix affichés sont en euros toutes taxes comprises (TTC). Sur le montant payé par le client, 70 % reviennent à l'hôte et 30 % à VESTILIB au titre de sa commission.</p>
          <p className="mt-2">Le paiement est sécurisé et traité par Stripe. VESTILIB ne conserve aucune donnée bancaire.</p>
        </Section>

        <Section titre="5. Annulation">
          <p>Toute annulation doit être effectuée plus de 48 h avant la prestation. En cas d'annulation plus de 48 h avant la prestation, l'autorisation de paiement est annulée, la carte du client n'est pas débitée et l'annulation est sans frais.</p>
          <p className="mt-2">À moins de 48 h de la prestation, l'annulation n'est plus possible : la réservation est ferme, définitive et non remboursable. Ces règles s'appliquent aux clients et aux hôtes.</p>
        </Section>

        <Section titre="6. Dépôt et versement à l'hôte">
          <p>Le client dispose d'un code de dépôt à 6 chiffres, consultable dans son espace. Lors de la remise des affaires, il le communique à l'hôte, qui le saisit sur la Plateforme à partir du jour de la prestation. Cette saisie valide le dépôt et déclenche le versement de la part de l'hôte.</p>
          <p className="mt-2">Jusqu'à cette validation, les fonds sont retenus par VESTILIB. En l'absence de signalement, la part de l'hôte est versée automatiquement 7 jours après la date de la prestation. Les virements vers le compte bancaire de l'hôte suivent ensuite les délais de Stripe.</p>
        </Section>

        <Section titre="7. Absence et signalements">
          <p>Si l'hôte est absent, le client peut le signaler sur la Plateforme à partir du jour de la prestation. Le versement à l'hôte est alors suspendu. VESTILIB examine la situation et décide, au vu des éléments dont elle dispose, de rembourser le client ou de verser l'hôte. La saisie par l'hôte du code de dépôt valide du client lève la suspension.</p>
          <p className="mt-2">Si le client ne s'est pas présenté, l'hôte peut le déclarer sur la Plateforme le jour de la prestation ou le lendemain. Le client en est informé et peut contester cette déclaration jusqu'au sixième jour suivant la date de la prestation inclus, en contactant VESTILIB.</p>
          <p className="mt-2">Pour tout autre problème, le client contacte VESTILIB aux coordonnées indiquées à l'article 11.</p>
        </Section>

        <Section titre="8. Responsabilités">
          <p>L'hôte s'engage à assurer la garde des effets déposés avec soin. VESTILIB ne peut être tenu responsable des pertes, vols ou dommages survenus pendant la période de dépôt.</p>
          <p className="mt-2">Le client s'engage à ne pas déposer d'objets illicites, dangereux, périssables ou de valeur exceptionnelle sans déclaration préalable.</p>
          <p className="mt-2">VESTILIB ne saurait être tenu responsable des dommages indirects résultant de l'utilisation de la plateforme.</p>
        </Section>

        <Section titre="9. Données personnelles">
          <p>Les données personnelles collectées sont traitées conformément à notre Politique de Confidentialité, accessible depuis votre espace profil. Conformément au RGPD, vous disposez d'un droit d'accès, de rectification et de suppression de vos données.</p>
        </Section>

        <Section titre="10. Propriété intellectuelle et droit applicable">
          <p>L'ensemble des contenus présents sur la plateforme VESTILIB (logo, textes, design, code) sont protégés par le droit de la propriété intellectuelle. Toute reproduction sans autorisation est interdite.</p>
          <p className="mt-2">Les présentes CGV sont soumises au droit français. Tout litige sera soumis aux tribunaux français compétents.</p>
        </Section>

        <Section titre="11. Contact">
          <p>Pour toute question relative aux présentes CGV, vous pouvez nous contacter par email à l'adresse vestilib.contact@gmail.com ou via la messagerie disponible sur la plateforme.</p>
        </Section>

        <div className="text-center pt-4">
          <p className="text-xs text-gray-400">© 2026 VESTILIB — Tous droits réservés</p>
        </div>
      </div>
    </div>
  )
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
      <h2 className="text-sm font-bold text-[#073590] mb-3">{titre}</h2>
      <div className="text-xs text-gray-600 leading-relaxed">{children}</div>
    </div>
  )
}