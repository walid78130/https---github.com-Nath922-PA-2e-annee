import { useState } from "react";

import { profileApi } from "../services/api";

interface TutorialOverlayProps {
  isProfessional?: boolean;
  onDone: () => void;
}

interface TutorialStep {
  kicker: string;
  title: string;
  body: string;
  highlights: string[];
  primary: string;
  secondary: string;
}

const particulierSteps: TutorialStep[] = [
  {
    kicker: "Accueil",
    title: "Votre tableau de bord particulier",
    body: "L'accueil rassemble vos actions en cours, votre score, les notifications importantes et les acces rapides vers les modules utiles.",
    highlights: [
      "Suivre vos annonces, demandes de depot, inscriptions et paiements.",
      "Reprendre une action la ou vous l'avez laissee.",
      "Voir les alertes de validation, de planning et de documents.",
    ],
    primary: "A verifier en premier",
    secondary: "Les notifications et les statuts vous indiquent ce qui attend une action de votre part.",
  },
  {
    kicker: "Annonces",
    title: "Deposer un objet ou consulter les offres",
    body: "La page annonces sert a proposer un don, une vente ou une demande de reemploi. Les annonces passees par validation restent coherentes et visibles uniquement quand elles sont pretes.",
    highlights: [
      "Ajouter un titre, une description, un prix si besoin, une categorie et des images.",
      "Suivre l'etat de validation par l'administrateur.",
      "Modifier ou consulter vos annonces depuis votre espace.",
    ],
    primary: "Pour un particulier",
    secondary: "L'objectif est de donner une seconde vie aux objets et materiaux sans passer par un parcours professionnel.",
  },
  {
    kicker: "Depots",
    title: "Organiser vos depots en conteneur",
    body: "Les depots permettent de demander un passage ou une mise en conteneur, puis de suivre leur validation et leur recuperation.",
    highlights: [
      "Creer une demande avec les informations de lieu, volume et disponibilite.",
      "Attendre la validation avant traitement operationnel.",
      "Retrouver les codes et statuts utiles quand le depot est accepte.",
    ],
    primary: "Point important",
    secondary: "Les depots non valides ne doivent pas etre consideres comme planifies.",
  },
  {
    kicker: "Evenements",
    title: "S'inscrire aux ateliers et suivre le planning",
    body: "Les evenements, ateliers et formations disponibles sont affiches avec leur date. Une inscription n'est possible que si l'evenement n'est pas passe.",
    highlights: [
      "Consulter les places et les informations pratiques.",
      "S'inscrire aux evenements futurs uniquement.",
      "Retrouver vos inscriptions dans le planning.",
    ],
    primary: "Regle appliquee",
    secondary: "Le site bloque les inscriptions aux evenements deja passes pour garder un planning fiable.",
  },
  {
    kicker: "Catalogue",
    title: "Commander des services et payer",
    body: "Le catalogue regroupe les services disponibles. Vous pouvez creer un paiement pour un service, ou regrouper plusieurs elements dans un seul paiement Stripe.",
    highlights: [
      "Choisir les services adaptes a votre besoin.",
      "Regrouper plusieurs paiements en attente avant de valider.",
      "Annuler un paiement programme tant qu'il n'est pas finalise.",
    ],
    primary: "Apres paiement",
    secondary: "Les paiements annules disparaissent de la liste active pour ne garder que les operations utiles.",
  },
  {
    kicker: "Communaute",
    title: "Projets, conseils et forum",
    body: "Ces pages servent a documenter vos realisations, trouver des conseils d'upcycling et echanger avec la communaute.",
    highlights: [
      "Creer ou suivre vos projets personnels.",
      "Lire les conseils publies et valides.",
      "Poser une question ou repondre dans les forums.",
    ],
    primary: "Bon usage",
    secondary: "Les contenus communautaires restent moderes pour conserver des echanges utiles et propres.",
  },
  {
    kicker: "Compte",
    title: "Profil, documents et notifications",
    body: "Votre profil centralise vos informations, vos documents, vos factures et les messages envoyes par l'equipe.",
    highlights: [
      "Mettre a jour vos coordonnees et vos informations de compte.",
      "Consulter les documents et justificatifs generes.",
      "Retrouver les notifications lues et non lues.",
    ],
    primary: "Fin du tutoriel",
    secondary: "Vous pourrez utiliser le site normalement apres cette etape.",
  },
];

const professionalSteps: TutorialStep[] = [
  {
    kicker: "Accueil pro",
    title: "Piloter votre activite professionnelle",
    body: "L'accueil professionnel regroupe les indicateurs utiles pour traiter vos offres, depots, evenements, contrats, paiements et notifications.",
    highlights: [
      "Identifier rapidement les validations et actions en attente.",
      "Acceder aux pages operationnelles depuis la navigation.",
      "Suivre les informations importantes envoyees par l'administration.",
    ],
    primary: "Vue prioritaire",
    secondary: "Le tableau de bord doit vous servir de point de controle quotidien.",
  },
  {
    kicker: "Marketplace",
    title: "Publier et gerer vos offres",
    body: "La page annonces devient un espace de gestion d'offres professionnelles pour proposer des materiaux, lots, prestations ou opportunites de reemploi.",
    highlights: [
      "Creer une offre detaillee avec categorie, prix, disponibilite et images.",
      "Suivre la validation admin avant publication.",
      "Garder une offre coherente avec votre stock ou vos capacites.",
    ],
    primary: "Pour un professionnel",
    secondary: "Les annonces sont pensees comme des offres exploitables par des clients ou partenaires.",
  },
  {
    kicker: "Depots & scan",
    title: "Traiter les depots valides",
    body: "Les demandes de depot validees peuvent etre suivies, controlees et confirmees avec les codes associes.",
    highlights: [
      "Visualiser les depots a prendre en charge.",
      "Confirmer une recuperation ou une reception avec le code prevu.",
      "Eviter de traiter une demande qui n'a pas encore ete validee.",
    ],
    primary: "Logique operationnelle",
    secondary: "La validation admin sert de point de depart avant toute action terrain.",
  },
  {
    kicker: "Evenements",
    title: "Formations, ateliers et planning pro",
    body: "Les evenements et le planning permettent de suivre vos inscriptions, formations, interventions et rendez-vous. Les evenements passes ne sont plus ouverts a l'inscription.",
    highlights: [
      "Consulter les ateliers et formations a venir.",
      "S'inscrire uniquement aux evenements encore disponibles.",
      "Retrouver les dates confirmees dans le planning.",
    ],
    primary: "Regle appliquee",
    secondary: "Un evenement passe reste consultable si besoin, mais il ne doit plus creer de nouvelle inscription.",
  },
  {
    kicker: "Catalogue",
    title: "Services, paiements et facturation",
    body: "Le catalogue donne acces aux services payants. La page paiements permet de payer un ou plusieurs elements avec Stripe et de gerer les paiements programmes.",
    highlights: [
      "Selectionner plusieurs paiements en attente pour lancer un paiement groupe.",
      "Annuler un paiement programme avant finalisation.",
      "Consulter les documents et factures associes aux operations terminees.",
    ],
    primary: "Affichage simplifie",
    secondary: "Les paiements annules sont retires de la liste active pour garder une vision claire.",
  },
  {
    kicker: "Espace pro",
    title: "Contrats, abonnements et publicite",
    body: "L'espace professionnel rassemble les services reserves aux comptes pro : suivi commercial, abonnements, contrats, publicites et informations de facturation.",
    highlights: [
      "Consulter les elements contractuels lies a votre compte.",
      "Retrouver les services professionnels disponibles.",
      "Suivre les demandes commerciales ou administratives.",
    ],
    primary: "Acces dedie",
    secondary: "Cette section n'apparait que pour les comptes professionnels ou artisans.",
  },
  {
    kicker: "Compte",
    title: "Conseils, forum, profil et notifications",
    body: "Les pages communautaires et votre profil completent le parcours : veille, entraide, informations d'entreprise, documents et messages.",
    highlights: [
      "Participer aux forums avec un contexte professionnel.",
      "Lire ou proposer des conseils utiles au reemploi.",
      "Maintenir vos informations de compte a jour.",
    ],
    primary: "Fin du tutoriel",
    secondary: "Une fois termine, le guide ne s'affichera plus automatiquement pour ce compte.",
  },
];

export default function TutorialOverlay({ isProfessional = false, onDone }: TutorialOverlayProps) {
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const steps = isProfessional ? professionalSteps : particulierSteps;
  const current = steps[index];
  const isLastStep = index === steps.length - 1;

  async function finish() {
    setSaving(true);
    try {
      await profileApi.markTutorialSeen();
    } catch {
      // Le tutoriel reste purement front si l'API est indisponible.
    } finally {
      setSaving(false);
      onDone();
    }
  }

  return (
    <div className="tutorial-overlay" role="dialog" aria-modal="true">
      <div className="tutorial-card">
        <div className="tutorial-card__header">
          <div>
            <p className="tutorial-card__eyebrow">Tutoriel UpcycleConnect</p>
            <p className="tutorial-card__kicker">{current.kicker}</p>
          </div>
          <span className="tutorial-step-count">
            Etape {index + 1}/{steps.length}
          </span>
        </div>

        <div className="tutorial-card__body">
          <h2>{current.title}</h2>
          <p>{current.body}</p>

          <ul className="tutorial-list">
            {current.highlights.map((highlight) => (
              <li key={highlight}>{highlight}</li>
            ))}
          </ul>

          <div className="tutorial-callout">
            <strong>{current.primary}</strong>
            <span>{current.secondary}</span>
          </div>
        </div>

        <div className="tutorial-progress" aria-label="Progression du tutoriel">
          {steps.map((step, stepIndex) => (
            <span
              key={step.title}
              className={stepIndex === index ? "tutorial-dot tutorial-dot--active" : "tutorial-dot"}
            />
          ))}
        </div>

        <div className="tutorial-card__footer">
          <button className="button button--ghost" type="button" onClick={finish} disabled={saving}>
            Passer
          </button>

          <div className="button-row">
            {index > 0 ? (
              <button
                className="button button--ghost"
                type="button"
                onClick={() => setIndex(index - 1)}
                disabled={saving}
              >
                Precedent
              </button>
            ) : null}

            {!isLastStep ? (
              <button
                className="button button--accent"
                type="button"
                onClick={() => setIndex(index + 1)}
                disabled={saving}
              >
                Suivant
              </button>
            ) : (
              <button className="button button--accent" type="button" onClick={finish} disabled={saving}>
                {saving ? "Validation..." : "Terminer"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
