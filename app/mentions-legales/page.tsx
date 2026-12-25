export default function MentionsLegalesPage() {
  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="bg-[#073590] px-4 pt-10 pb-6">
        <div className="max-w-lg md:max-w-2xl mx-auto">
          <p className="text-[#F5C84A] text-xs font-semibold uppercase tracking-wider mb-1">Vestilib</p>
          <h1 className="text-white text-2xl font-black">Mentions légales</h1>
          <p className="text-white/50 text-sm mt-1">Version du 24 décembre 2026</p>
        </div>
      </div>

      <div className="max-w-lg md:max-w-2xl mx-auto px-4 md:px-8 py-6 md:py-10 space-y-6">

        <Section titre="1. Éditeur du site">
          <p>Le site VESTILIB (vestilib.fr) est édité par :</p>
          <p className="mt-2">
            Jean-Luc Jolivet<br/>
            Entrepreneur dont l'activité est exercée dans le cadre de la couveuse d'entreprises ALTITUDE<br/>
            Association déclarée ALTITUDE : 3 rue Pagesy, 34000 Montpellier<br/>
            SIREN : 424 845 949
          </p>
        </Section>

        <Section titre="2. Directeur de la publication">
          <p>Jean-Luc Jolivet</p>
        </Section>

        <Section titre="3. Hébergement">
          <p>Le site est hébergé par :</p>
          <p className="mt-2">
            Vercel Inc.<br/>
            340 S Lemon Ave #4133<br/>
            Walnut, CA 91789, États-Unis<br/>
            vercel.com
          </p>
        </Section>

        <Section titre="4. Contact">
          <p>Pour toute question, vous pouvez nous contacter par email à l'adresse vestilib.contact@gmail.com ou via la messagerie disponible sur la plateforme.</p>
        </Section>

        <Section titre="5. Propriété intellectuelle">
          <p>L'ensemble des contenus présents sur la plateforme VESTILIB (logo, textes, design, code) sont protégés par le droit de la propriété intellectuelle. Toute reproduction sans autorisation est interdite.</p>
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