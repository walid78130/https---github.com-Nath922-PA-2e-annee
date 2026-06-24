BDD PA 



DROP DATABASE IF EXISTS UpcycleConnect;
CREATE DATABASE UpcycleConnect
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
USE UpcycleConnect;

SET FOREIGN_KEY_CHECKS = 0;


-- BLOC 1 : INTERNATIONALISATION
-- Multilingue sans Google, sans modifier le code.
-- Ajouter une langue = INSERT dans langues + traductions. C'est tout.

CREATE TABLE langues (
    id         INT          AUTO_INCREMENT PRIMARY KEY,
    code       VARCHAR(10)  NOT NULL UNIQUE COMMENT 'ISO 639-1 : fr, en, de...',
    nom        VARCHAR(100) NOT NULL,
    actif      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE traductions (
    id        INT          AUTO_INCREMENT PRIMARY KEY,
    langue_id INT          NOT NULL,
    cle       VARCHAR(255) NOT NULL COMMENT 'ex: nav.accueil, btn.valider',
    valeur    TEXT         NOT NULL,
    UNIQUE KEY uq_lang_cle (langue_id, cle),
    FOREIGN KEY (langue_id) REFERENCES langues(id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- BLOC 2 : SITES & LOCAUX


CREATE TABLE sites (
    id            INT          AUTO_INCREMENT PRIMARY KEY,
    nom           VARCHAR(150) NOT NULL,
    adresse       VARCHAR(255) NOT NULL,
    ville         VARCHAR(100) NOT NULL,
    code_postal   VARCHAR(10),
    pays          VARCHAR(100) NOT NULL DEFAULT 'France',
    telephone     VARCHAR(20),
    email         VARCHAR(150),
    type          ENUM('siege','annexe','entrepot','datacenter','partenaire_etranger') NOT NULL,
    hors_schengen BOOLEAN      NOT NULL DEFAULT FALSE
                               COMMENT 'TRUE pour la Suisse : règles RGPD strictes',
    actif         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE salles (
    id       INT          AUTO_INCREMENT PRIMARY KEY,
    site_id  INT          NOT NULL,
    nom      VARCHAR(150) NOT NULL,
    type     ENUM('conference','atelier','bureau','box_individuel','stockage') NOT NULL,
    capacite INT UNSIGNED,
    actif    BOOLEAN      NOT NULL DEFAULT TRUE,
    FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- BLOC 3 : RÔLES & UTILISATEURS


CREATE TABLE roles (
    id          INT         AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(50) NOT NULL UNIQUE
                            COMMENT 'admin | salarie | professionnel | artisan | particulier',
    description TEXT
) ENGINE=InnoDB;

CREATE TABLE utilisateurs (
    id                  INT          AUTO_INCREMENT PRIMARY KEY,
    langue_id           INT          NOT NULL DEFAULT 1,
    nom                 VARCHAR(100) NOT NULL,
    prenom              VARCHAR(100) NOT NULL,
    email               VARCHAR(150) NOT NULL UNIQUE,
    mot_de_passe        VARCHAR(255) NOT NULL COMMENT 'Hachage bcrypt / argon2id',
    telephone           VARCHAR(20),
    adresse             VARCHAR(255),
    ville               VARCHAR(100),
    code_postal         VARCHAR(10),
    pays                VARCHAR(100) NOT NULL DEFAULT 'France',
    photo_profil        VARCHAR(255),
    actif               BOOLEAN      NOT NULL DEFAULT TRUE,
    email_verifie       BOOLEAN      NOT NULL DEFAULT FALSE,
    tutoriel_vu         BOOLEAN      NOT NULL DEFAULT FALSE
                                     COMMENT 'Overlay bloquant à la 1re connexion',
    stripe_customer_id  VARCHAR(100),
    onesignal_player_id VARCHAR(150),
    date_inscription    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    derniere_connexion  DATETIME,
    FOREIGN KEY (langue_id) REFERENCES langues(id)
) ENGINE=InnoDB;

-- N-N utilisateurs <-> rôles
CREATE TABLE utilisateurs_roles (
    utilisateur_id INT NOT NULL,
    role_id        INT NOT NULL,
    PRIMARY KEY (utilisateur_id, role_id),
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE,
    FOREIGN KEY (role_id)        REFERENCES roles(id)
) ENGINE=InnoDB;

-- Détails particuliers
CREATE TABLE particuliers (
    id                INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id    INT           NOT NULL UNIQUE,
    upcycling_score   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    kg_dechets_evites DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    co2_economise_kg  DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Organisations (pros / artisans / entreprises avec plusieurs collaborateurs)
CREATE TABLE organisations (
    id            INT          AUTO_INCREMENT PRIMARY KEY,
    nom           VARCHAR(200) NOT NULL,
    siret         VARCHAR(20)  UNIQUE,
    type_activite VARCHAR(150),
    site_web      VARCHAR(255),
    description   TEXT,
    logo          VARCHAR(255),
    valide        BOOLEAN      NOT NULL DEFAULT FALSE,
    valide_par    INT,
    valide_le     DATETIME,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (valide_par) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;

-- N-N utilisateurs <-> organisations
CREATE TABLE utilisateurs_organisations (
    utilisateur_id  INT      NOT NULL,
    organisation_id INT      NOT NULL,
    role_org        ENUM('proprietaire','collaborateur','comptable','commercial')
                             NOT NULL DEFAULT 'collaborateur',
    actif           BOOLEAN  NOT NULL DEFAULT TRUE,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (utilisateur_id, organisation_id),
    FOREIGN KEY (utilisateur_id)  REFERENCES utilisateurs(id) ON DELETE CASCADE,
    FOREIGN KEY (organisation_id) REFERENCES organisations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Détails salariés (animateurs, formateurs, temps partiels)
CREATE TABLE salaries (
    id             INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id INT          NOT NULL UNIQUE,
    site_id        INT,
    responsable_id INT,
    poste          VARCHAR(150),
    type_contrat   ENUM('temps_plein','temps_partiel') NOT NULL DEFAULT 'temps_partiel',
    date_embauche  DATE,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE,
    FOREIGN KEY (site_id)        REFERENCES sites(id),
    FOREIGN KEY (responsable_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 4 : ABONNEMENTS & CONTRATS


CREATE TABLE types_abonnements (
    id              INT           AUTO_INCREMENT PRIMARY KEY,
    nom             VARCHAR(150)  NOT NULL,
    description     TEXT,
    prix_mensuel_ht DECIMAL(10,2) NOT NULL,
    taux_tva        DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    cible           ENUM('particulier','professionnel','artisan','entreprise') NOT NULL,
    fonctionnalites JSON,
    actif           BOOLEAN       NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE abonnements (
    id                     INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id         INT,
    organisation_id        INT,
    type_abonnement_id     INT          NOT NULL,
    date_debut             DATE         NOT NULL,
    date_fin               DATE,
    statut                 ENUM('actif','suspendu','expire','annule') NOT NULL DEFAULT 'actif',
    renouvellement_auto    BOOLEAN      NOT NULL DEFAULT TRUE,
    stripe_subscription_id VARCHAR(150),
    created_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_abo_owner CHECK (utilisateur_id IS NOT NULL OR organisation_id IS NOT NULL),
    CONSTRAINT chk_abo_dates CHECK (date_fin IS NULL OR date_fin >= date_debut),
    FOREIGN KEY (utilisateur_id)     REFERENCES utilisateurs(id),
    FOREIGN KEY (organisation_id)    REFERENCES organisations(id),
    FOREIGN KEY (type_abonnement_id) REFERENCES types_abonnements(id)
) ENGINE=InnoDB;

CREATE TABLE contrats (
    id              INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT,
    organisation_id INT,
    type            ENUM('abonnement','prestation','partenariat','publicite','autre') NOT NULL,
    titre           VARCHAR(200)  NOT NULL,
    date_debut      DATE          NOT NULL,
    date_fin        DATE,
    montant_ht      DECIMAL(10,2),
    taux_tva        DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    statut          ENUM('en_cours','termine','resilie','suspendu') NOT NULL DEFAULT 'en_cours',
    chemin_pdf      VARCHAR(255),
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_contrat_dates CHECK (date_fin IS NULL OR date_fin >= date_debut),
    FOREIGN KEY (utilisateur_id)  REFERENCES utilisateurs(id),
    FOREIGN KEY (organisation_id) REFERENCES organisations(id)
) ENGINE=InnoDB;


-- BLOC 5 : MATÉRIAUX & OBJETS


CREATE TABLE categories_objets (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(150) NOT NULL,
    description TEXT,
    icone       VARCHAR(100),
    parent_id   INT,
    FOREIGN KEY (parent_id) REFERENCES categories_objets(id)
) ENGINE=InnoDB;

CREATE TABLE etats_objets (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(100) NOT NULL,
    description TEXT
) ENGINE=InnoDB;

CREATE TABLE materiaux (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(150) NOT NULL UNIQUE,
    description TEXT,
    categorie   VARCHAR(100),
    recyclable  BOOLEAN      NOT NULL DEFAULT TRUE,
    actif       BOOLEAN      NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE objets (
    id               INT           AUTO_INCREMENT PRIMARY KEY,
    proprietaire_id  INT           NOT NULL,
    categorie_id     INT,
    etat_id          INT,
    nom              VARCHAR(200)  NOT NULL,
    description      TEXT,
    poids_kg         DECIMAL(10,3),
    dimensions       VARCHAR(100),
    localisation     VARCHAR(255),
    site_id          INT,
    projet_potentiel TEXT,
    quantite         INT           NOT NULL DEFAULT 1,
    statut           ENUM('disponible','reserve','en_conteneur',
                          'recupere','vendu','indisponible') NOT NULL DEFAULT 'disponible',
    created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (proprietaire_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (categorie_id)    REFERENCES categories_objets(id),
    FOREIGN KEY (etat_id)         REFERENCES etats_objets(id),
    FOREIGN KEY (site_id)         REFERENCES sites(id)
) ENGINE=InnoDB;

-- N-N objets <-> matériaux
CREATE TABLE objets_materiaux (
    objet_id    INT           NOT NULL,
    materiau_id INT           NOT NULL,
    poids_kg    DECIMAL(10,3),
    PRIMARY KEY (objet_id, materiau_id),
    FOREIGN KEY (objet_id)    REFERENCES objets(id) ON DELETE CASCADE,
    FOREIGN KEY (materiau_id) REFERENCES materiaux(id)
) ENGINE=InnoDB;

CREATE TABLE photos_objets (
    id         INT          AUTO_INCREMENT PRIMARY KEY,
    objet_id   INT          NOT NULL,
    chemin     VARCHAR(255) NOT NULL,
    principale BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (objet_id) REFERENCES objets(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Alertes priorisées (fonctionnalité premium)
CREATE TABLE alertes_collecte (
    id              INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT          NOT NULL,
    organisation_id INT,
    materiau_id     INT,
    categorie_id    INT,
    site_id         INT,
    mot_cles        VARCHAR(255),
    actif           BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id)  REFERENCES utilisateurs(id) ON DELETE CASCADE,
    FOREIGN KEY (organisation_id) REFERENCES organisations(id),
    FOREIGN KEY (materiau_id)     REFERENCES materiaux(id),
    FOREIGN KEY (categorie_id)    REFERENCES categories_objets(id),
    FOREIGN KEY (site_id)         REFERENCES sites(id)
) ENGINE=InnoDB;


-- BLOC 6 : ANNONCES
-- Contrainte : vente => prix obligatoire


CREATE TABLE annonces (
    id              INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT           NOT NULL,
    objet_id        INT,
    titre           VARCHAR(200)  NOT NULL,
    description     TEXT,
    type            ENUM('don','vente') NOT NULL,
    prix_ht         DECIMAL(10,2),
    statut          ENUM('en_attente','validee','refusee','expiree','cloturee')
                                  NOT NULL DEFAULT 'en_attente',
    motif_refus     TEXT,
    qr_code_path    VARCHAR(255),
    validee_par     INT,
    validee_le      DATETIME,
    date_expiration DATE,
    nb_vues         INT           NOT NULL DEFAULT 0,
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_annonce_prix CHECK (
        (type = 'vente' AND prix_ht IS NOT NULL AND prix_ht > 0)
        OR (type = 'don')
    ),
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (objet_id)       REFERENCES objets(id),
    FOREIGN KEY (validee_par)    REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 7 : CONTENEURS / BOX


CREATE TABLE conteneurs (
    id                   INT          AUTO_INCREMENT PRIMARY KEY,
    site_id              INT          NOT NULL,
    code_unique          VARCHAR(100) NOT NULL UNIQUE,
    nom                  VARCHAR(150),
    capacite_max         INT UNSIGNED,
    localisation_precise VARCHAR(255),
    actif                BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (site_id) REFERENCES sites(id)
) ENGINE=InnoDB;

CREATE TABLE demandes_depot (
    id                     INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id         INT          NOT NULL,
    objet_id               INT,
    conteneur_id           INT,
    description_objet      TEXT,
    statut                 ENUM('en_attente','validee','refusee',
                                'depot_effectue','recupere') NOT NULL DEFAULT 'en_attente',
    decision_check         ENUM('don','vente','refuse'),
    motif_refus            TEXT,
    code_barcode           VARCHAR(200) UNIQUE,
    code_ouverture         VARCHAR(50)  UNIQUE,
    code_ouverture_expire  DATETIME,
    code_ouverture_utilise DATETIME,
    code_barcode_scanne_le DATETIME,
    validee_par            INT,
    validee_le             DATETIME,
    date_depot             DATETIME,
    date_recuperation      DATETIME,
    recupere_par           INT,
    created_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (objet_id)       REFERENCES objets(id),
    FOREIGN KEY (conteneur_id)   REFERENCES conteneurs(id),
    FOREIGN KEY (validee_par)    REFERENCES utilisateurs(id),
    FOREIGN KEY (recupere_par)   REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 8 : PROJETS D'UPCYCLING


CREATE TABLE projets_upcycling (
    id                   INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id       INT           NOT NULL,
    titre                VARCHAR(200)  NOT NULL,
    description          TEXT,
    statut               ENUM('en_cours','termine','abandonne','en_attente_validation','publie','refuse')
                                       NOT NULL DEFAULT 'en_cours',
    impact_co2_kg        DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    kg_dechets_valorises DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    upcycling_score      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    mise_en_avant        BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;

CREATE TABLE objets_projet (
    projet_id INT NOT NULL,
    objet_id  INT NOT NULL,
    PRIMARY KEY (projet_id, objet_id),
    FOREIGN KEY (projet_id) REFERENCES projets_upcycling(id) ON DELETE CASCADE,
    FOREIGN KEY (objet_id)  REFERENCES objets(id)
) ENGINE=InnoDB;

CREATE TABLE etapes_projet (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    projet_id   INT          NOT NULL,
    ordre       SMALLINT     NOT NULL,
    titre       VARCHAR(200) NOT NULL,
    description TEXT,
    date_etape  DATETIME,
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (projet_id) REFERENCES projets_upcycling(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE photos_etapes (
    id         INT          AUTO_INCREMENT PRIMARY KEY,
    etape_id   INT          NOT NULL,
    chemin     VARCHAR(255) NOT NULL,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (etape_id) REFERENCES etapes_projet(id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- BLOC 9 : UPCYCLING SCORE


CREATE TABLE upcycling_scores (
    id                INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id    INT           NOT NULL,
    projet_id         INT,
    demande_depot_id  INT,
    type_action       ENUM('depot','projet','formation','evenement','achat') NOT NULL,
    points            DECIMAL(10,2) NOT NULL,
    kg_dechets_evites DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    co2_economise_kg  DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    created_at        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id)   REFERENCES utilisateurs(id),
    FOREIGN KEY (projet_id)        REFERENCES projets_upcycling(id),
    FOREIGN KEY (demande_depot_id) REFERENCES demandes_depot(id)
) ENGINE=InnoDB;


-- BLOC 10 : ÉVÉNEMENTS, FORMATIONS & CATALOGUE
-- Créés par les salariés, validés par un responsable
-- Contrainte : date_fin > date_debut


CREATE TABLE types_evenements (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(100) NOT NULL,
    description TEXT
) ENGINE=InnoDB;

CREATE TABLE evenements (
    id           INT           AUTO_INCREMENT PRIMARY KEY,
    createur_id  INT           NOT NULL,
    valideur_id  INT,
    type_id      INT           NOT NULL,
    site_id      INT,
    salle_id     INT,
    titre        VARCHAR(200)  NOT NULL,
    description  TEXT,
    prix_ht      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    taux_tva     DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    capacite_max INT UNSIGNED,
    date_debut   DATETIME      NOT NULL,
    date_fin     DATETIME      NOT NULL,
    en_ligne     BOOLEAN       NOT NULL DEFAULT FALSE,
    lien_visio   VARCHAR(255),
    image        VARCHAR(255),
    statut       ENUM('brouillon','en_attente_validation','valide',
                      'refuse','annule','termine') NOT NULL DEFAULT 'brouillon',
    valide_le    DATETIME,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_event_dates CHECK (date_fin > date_debut),
    FOREIGN KEY (createur_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (valideur_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (type_id)     REFERENCES types_evenements(id),
    FOREIGN KEY (site_id)     REFERENCES sites(id),
    FOREIGN KEY (salle_id)    REFERENCES salles(id)
) ENGINE=InnoDB;

CREATE TABLE catalogue_services (
    id              INT           AUTO_INCREMENT PRIMARY KEY,
    fournisseur_id  INT,
    nom             VARCHAR(200)  NOT NULL,
    description     TEXT,
    type            ENUM('service','formation','atelier','abonnement','autre') NOT NULL,
    prix_ht         DECIMAL(10,2),
    taux_tva        DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    actif           BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (fournisseur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 11 : COMMANDES & TRANSACTIONS


CREATE TABLE commandes (
    id              INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT           NOT NULL,
    organisation_id INT,
    statut          ENUM('panier','en_attente_paiement','payee',
                         'annulee','remboursee') NOT NULL DEFAULT 'panier',
    montant_ht      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    taux_tva        DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    montant_tva     DECIMAL(10,2) GENERATED ALWAYS AS
                                  (ROUND(montant_ht * taux_tva / 100, 2)) STORED,
    montant_ttc     DECIMAL(10,2) GENERATED ALWAYS AS
                                  (ROUND(montant_ht * (1 + taux_tva / 100), 2)) STORED,
    paiement_id     INT,
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id)  REFERENCES utilisateurs(id),
    FOREIGN KEY (organisation_id) REFERENCES organisations(id)
) ENGINE=InnoDB;

CREATE TABLE lignes_commande (
    id                 INT           AUTO_INCREMENT PRIMARY KEY,
    commande_id        INT           NOT NULL,
    type_article       ENUM('annonce','evenement','service','abonnement') NOT NULL,
    annonce_id         INT,
    evenement_id       INT,
    service_id         INT,
    abonnement_type_id INT,
    designation        VARCHAR(255)  NOT NULL COMMENT 'Libellé figé au moment de l achat',
    quantite           INT           NOT NULL DEFAULT 1,
    prix_unitaire_ht   DECIMAL(10,2) NOT NULL,
    taux_tva           DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    montant_ligne_ht   DECIMAL(10,2) GENERATED ALWAYS AS
                                     (ROUND(prix_unitaire_ht * quantite, 2)) STORED,
    created_at         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (commande_id)        REFERENCES commandes(id) ON DELETE CASCADE,
    FOREIGN KEY (annonce_id)         REFERENCES annonces(id),
    FOREIGN KEY (evenement_id)       REFERENCES evenements(id),
    FOREIGN KEY (service_id)         REFERENCES catalogue_services(id),
    FOREIGN KEY (abonnement_type_id) REFERENCES types_abonnements(id)
) ENGINE=InnoDB;

CREATE TABLE inscriptions_evenements (
    id                INT      AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id    INT      NOT NULL,
    evenement_id      INT      NOT NULL,
    ligne_commande_id INT,
    statut            ENUM('inscrit','liste_attente','annule','present','absent')
                               NOT NULL DEFAULT 'inscrit',
    date_inscription  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_event (utilisateur_id, evenement_id),
    FOREIGN KEY (utilisateur_id)    REFERENCES utilisateurs(id),
    FOREIGN KEY (evenement_id)      REFERENCES evenements(id),
    FOREIGN KEY (ligne_commande_id) REFERENCES lignes_commande(id)
) ENGINE=InnoDB;


-- BLOC 12 : PLANNING PERSONNEL


CREATE TABLE plannings (
    id             INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id INT          NOT NULL,
    evenement_id   INT,
    titre          VARCHAR(200) NOT NULL,
    description    TEXT,
    date_debut     DATETIME     NOT NULL,
    date_fin       DATETIME     NOT NULL,
    type           ENUM('cours','service','reunion','personnel','tache')
                                NOT NULL DEFAULT 'personnel',
    couleur        CHAR(7)      NOT NULL DEFAULT '#3498db',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_planning_dates CHECK (date_fin >= date_debut),
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE,
    FOREIGN KEY (evenement_id)   REFERENCES evenements(id)
) ENGINE=InnoDB;


-- BLOC 13 : FORUMS & COMMUNAUTÉ


CREATE TABLE forums_categories (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(150) NOT NULL,
    description TEXT,
    ordre       SMALLINT     NOT NULL DEFAULT 0,
    actif       BOOLEAN      NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE forums_sujets (
    id           INT          AUTO_INCREMENT PRIMARY KEY,
    categorie_id INT          NOT NULL,
    auteur_id    INT          NOT NULL,
    titre        VARCHAR(255) NOT NULL,
    statut       ENUM('ouvert','ferme','epingle','supprime') NOT NULL DEFAULT 'ouvert',
    nb_vues      INT          NOT NULL DEFAULT 0,
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (categorie_id) REFERENCES forums_categories(id),
    FOREIGN KEY (auteur_id)    REFERENCES utilisateurs(id)
) ENGINE=InnoDB;

CREATE TABLE forums_messages (
    id         INT      AUTO_INCREMENT PRIMARY KEY,
    sujet_id   INT      NOT NULL,
    auteur_id  INT      NOT NULL,
    contenu    TEXT     NOT NULL,
    modere_par INT,
    modere_le  DATETIME,
    signale    BOOLEAN  NOT NULL DEFAULT FALSE,
    supprime   BOOLEAN  NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (sujet_id)   REFERENCES forums_sujets(id) ON DELETE CASCADE,
    FOREIGN KEY (auteur_id)  REFERENCES utilisateurs(id),
    FOREIGN KEY (modere_par) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 14 : CONSEILS & NEWS


CREATE TABLE conseils (
    id         INT          AUTO_INCREMENT PRIMARY KEY,
    auteur_id  INT          NOT NULL,
    titre      VARCHAR(255) NOT NULL,
    contenu    TEXT         NOT NULL,
    type       ENUM('conseil','news','astuce','ressource_pedagogique') NOT NULL,
    image      VARCHAR(255),
    statut     ENUM('brouillon','publie','archive') NOT NULL DEFAULT 'brouillon',
    nb_vues    INT          NOT NULL DEFAULT 0,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 15 : GESTION FINANCIÈRE (revenus + charges — TVA 20%)


CREATE TABLE paiements (
    id                    INT           AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id        INT           NOT NULL,
    organisation_id       INT,
    commande_id           INT,
    montant_ht            DECIMAL(10,2) NOT NULL,
    taux_tva              DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    montant_tva           DECIMAL(10,2) GENERATED ALWAYS AS
                                        (ROUND(montant_ht * taux_tva / 100, 2)) STORED,
    montant_ttc           DECIMAL(10,2) GENERATED ALWAYS AS
                                        (ROUND(montant_ht * (1 + taux_tva / 100), 2)) STORED,
    type                  ENUM('abonnement','commande','commission',
                               'publicite','service','evenement','annonce') NOT NULL,
    statut                ENUM('en_attente','valide','rembourse','echoue','annule')
                                        NOT NULL DEFAULT 'en_attente',
    stripe_payment_id     VARCHAR(200),
    stripe_payment_intent VARCHAR(200),
    methode_paiement      VARCHAR(50),
    description           TEXT,
    created_at            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id)  REFERENCES utilisateurs(id),
    FOREIGN KEY (organisation_id) REFERENCES organisations(id),
    FOREIGN KEY (commande_id)     REFERENCES commandes(id)
) ENGINE=InnoDB;

ALTER TABLE commandes
    ADD CONSTRAINT fk_commande_paiement
    FOREIGN KEY (paiement_id) REFERENCES paiements(id);

CREATE TABLE factures (
    id            INT          AUTO_INCREMENT PRIMARY KEY,
    paiement_id   INT          NOT NULL,
    numero        VARCHAR(50)  NOT NULL UNIQUE COMMENT 'Ex: FACT-2025-00001',
    chemin_pdf    VARCHAR(255),
    date_emission DATE         NOT NULL,
    date_echeance DATE,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (paiement_id) REFERENCES paiements(id)
) ENGINE=InnoDB;

CREATE TABLE commissions (
    id                 INT           AUTO_INCREMENT PRIMARY KEY,
    annonce_id         INT           NOT NULL,
    vendeur_id         INT           NOT NULL,
    acheteur_id        INT           NOT NULL,
    ligne_commande_id  INT,
    montant_vente_ht   DECIMAL(10,2) NOT NULL,
    taux_commission    DECIMAL(5,2)  NOT NULL,
    montant_commission DECIMAL(10,2) NOT NULL,
    paiement_id        INT,
    created_at         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_commission_taux CHECK (taux_commission BETWEEN 5 AND 10),
    FOREIGN KEY (annonce_id)        REFERENCES annonces(id),
    FOREIGN KEY (vendeur_id)        REFERENCES utilisateurs(id),
    FOREIGN KEY (acheteur_id)       REFERENCES utilisateurs(id),
    FOREIGN KEY (ligne_commande_id) REFERENCES lignes_commande(id),
    FOREIGN KEY (paiement_id)       REFERENCES paiements(id)
) ENGINE=InnoDB;

-- Charges / dépenses (suivi des coûts dans le back-office)
CREATE TABLE categories_charges (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(100) NOT NULL,
    description TEXT
) ENGINE=InnoDB;

CREATE TABLE fournisseurs (
    id         INT          AUTO_INCREMENT PRIMARY KEY,
    nom        VARCHAR(200) NOT NULL,
    siret      VARCHAR(20)  UNIQUE,
    email      VARCHAR(150),
    telephone  VARCHAR(20),
    site_web   VARCHAR(255),
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE depenses (
    id             INT           AUTO_INCREMENT PRIMARY KEY,
    categorie_id   INT,
    fournisseur_id INT,
    site_id        INT,
    intitule       VARCHAR(200)  NOT NULL,
    montant_ht     DECIMAL(10,2) NOT NULL,
    taux_tva       DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    montant_tva    DECIMAL(10,2) GENERATED ALWAYS AS
                                 (ROUND(montant_ht * taux_tva / 100, 2)) STORED,
    montant_ttc    DECIMAL(10,2) GENERATED ALWAYS AS
                                 (ROUND(montant_ht * (1 + taux_tva / 100), 2)) STORED,
    date_depense   DATE          NOT NULL,
    justificatif   VARCHAR(255),
    created_by     INT,
    created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (categorie_id)   REFERENCES categories_charges(id),
    FOREIGN KEY (fournisseur_id) REFERENCES fournisseurs(id),
    FOREIGN KEY (site_id)        REFERENCES sites(id),
    FOREIGN KEY (created_by)     REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 16 : PUBLICITÉS & PARTENARIATS (100-500€/mois) --

CREATE TABLE publicites (
    id              INT           AUTO_INCREMENT PRIMARY KEY,
    organisation_id INT,
    utilisateur_id  INT,
    titre           VARCHAR(200)  NOT NULL,
    description     TEXT,
    image           VARCHAR(255),
    lien            VARCHAR(255),
    type            ENUM('banniere','sponsorise','partenariat') NOT NULL,
    statut          ENUM('en_attente','active','suspendue','expiree','refusee')
                                  NOT NULL DEFAULT 'en_attente',
    budget_mensuel  DECIMAL(10,2),
    date_debut      DATE,
    date_fin        DATE,
    paiement_id     INT,
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (organisation_id) REFERENCES organisations(id),
    FOREIGN KEY (utilisateur_id)  REFERENCES utilisateurs(id),
    FOREIGN KEY (paiement_id)     REFERENCES paiements(id)
) ENGINE=InnoDB;


-- BLOC 17 : NOTIFICATIONS (push OneSignal + internes) --


CREATE TABLE notifications (
    id             INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id INT          NOT NULL,
    titre          VARCHAR(255) NOT NULL,
    message        TEXT         NOT NULL,
    type           ENUM('info','alerte','succes','erreur','push') NOT NULL DEFAULT 'info',
    lu             BOOLEAN      NOT NULL DEFAULT FALSE,
    onesignal_id   VARCHAR(150),
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- BLOC 18 : DOCUMENTS PDF --


CREATE TABLE documents (
    id             INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id INT,
    type           ENUM('facture','contrat','code_barcode','qr_code',
                        'attestation','rapport','autre') NOT NULL,
    reference_type VARCHAR(100),
    reference_id   INT,
    nom            VARCHAR(255) NOT NULL,
    chemin_pdf     VARCHAR(255) NOT NULL,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;


-- BLOC 19 : TUTORIEL (overlay bloquant à la première connexion) --


CREATE TABLE tutoriel_etapes (
    id            INT          AUTO_INCREMENT PRIMARY KEY,
    ordre         SMALLINT     NOT NULL,
    titre         VARCHAR(200) NOT NULL,
    contenu       TEXT         NOT NULL,
    element_cible VARCHAR(150),
    role_id       INT,
    actif         BOOLEAN      NOT NULL DEFAULT TRUE,
    FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;


-- BLOC 20 : SESSIONS & TOKENS API (Go + app mobile Android) --


CREATE TABLE sessions (
    id             CHAR(64)     PRIMARY KEY,
    utilisateur_id INT          NOT NULL,
    ip_address     VARCHAR(45),
    user_agent     VARCHAR(255),
    expire_le      DATETIME     NOT NULL,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE api_tokens (
    id             INT          AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id INT          NOT NULL,
    token_hash     VARCHAR(255) NOT NULL UNIQUE,
    nom            VARCHAR(150),
    expire_le      DATETIME,
    dernier_usage  DATETIME,
    actif          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- INDEX --


CREATE INDEX idx_users_email         ON utilisateurs(email);
CREATE INDEX idx_users_actif         ON utilisateurs(actif);
CREATE INDEX idx_annonces_statut     ON annonces(statut);
CREATE INDEX idx_annonces_type       ON annonces(type);
CREATE INDEX idx_annonces_user       ON annonces(utilisateur_id);
CREATE INDEX idx_objets_statut       ON objets(statut);
CREATE INDEX idx_objets_categorie    ON objets(categorie_id);
CREATE INDEX idx_objets_proprio      ON objets(proprietaire_id);
CREATE INDEX idx_depots_statut       ON demandes_depot(statut);
CREATE INDEX idx_depots_conteneur    ON demandes_depot(conteneur_id);
CREATE INDEX idx_depots_codes        ON demandes_depot(code_barcode, code_ouverture);
CREATE INDEX idx_events_dates        ON evenements(date_debut, date_fin);
CREATE INDEX idx_events_statut       ON evenements(statut);
CREATE INDEX idx_paiements_statut    ON paiements(statut);
CREATE INDEX idx_paiements_user      ON paiements(utilisateur_id);
CREATE INDEX idx_paiements_stripe    ON paiements(stripe_payment_id);
CREATE INDEX idx_notifs_user_lu      ON notifications(utilisateur_id, lu);
CREATE INDEX idx_forum_msg_sujet     ON forums_messages(sujet_id);
CREATE INDEX idx_abo_user_statut     ON abonnements(utilisateur_id, statut);
CREATE INDEX idx_planning_user_dates ON plannings(utilisateur_id, date_debut, date_fin);
CREATE INDEX idx_scores_user         ON upcycling_scores(utilisateur_id);
CREATE INDEX idx_commandes_user      ON commandes(utilisateur_id, statut);
CREATE INDEX idx_lignes_commande     ON lignes_commande(commande_id);
CREATE INDEX idx_alertes_user        ON alertes_collecte(utilisateur_id, actif);
CREATE INDEX idx_depenses_date       ON depenses(date_depense);


-- DONNÉES INITIALES --

INSERT INTO langues (code, nom) VALUES
('fr', 'Français'), ('en', 'English'), ('de', 'Deutsch'),
('es', 'Español'),  ('it', 'Italiano'), ('nl', 'Nederlands');

INSERT INTO roles (nom, description) VALUES
('admin',         'Administrateur général — back-office complet'),
('salarie',       'Salarié UpcycleConnect (animateur, formateur, temps partiel)'),
('professionnel', 'Professionnel abonné'),
('artisan',       'Artisan abonné'),
('particulier',   'Particulier inscrit sur la plateforme');

INSERT INTO sites (nom, adresse, ville, code_postal, pays, type, hors_schengen) VALUES
('Siège - 10ème arr.',  '174 rue La Fayette', 'Paris',          '75010', 'France', 'siege',               FALSE),
('Annexe 11ème arr.',   '',                   'Paris',          '75011', 'France', 'annexe',              FALSE),
('Annexe 13ème arr.',   '',                   'Paris',          '75013', 'France', 'annexe',              FALSE),
('Annexe 16ème arr.',   '',                   'Paris',          '75016', 'France', 'annexe',              FALSE),
('Entrepôt Montreuil',  '',                   'Montreuil',      '93100', 'France', 'entrepot',            FALSE),
('Bourg-La-Reine',      '',                   'Bourg-La-Reine', '92340', 'France', 'annexe',              FALSE),
('Ivry-sur-Seine',      '',                   'Ivry-sur-Seine', '94200', 'France', 'annexe',              FALSE),
('Suisse (Genève)',      '',                   'Genève',         '1201',  'Suisse', 'partenaire_etranger', TRUE);

INSERT INTO types_evenements (nom) VALUES
('formation'), ('atelier'), ('conference'), ('evenement');

INSERT INTO etats_objets (nom, description) VALUES
('Neuf',        'Jamais utilisé, emballage d''origine'),
('Bon état',    'Légèrement utilisé, bon état général'),
('Usé',         'Signes d''usure visibles mais fonctionnel'),
('À réparer',   'Nécessite une réparation avant utilisation'),
('Pour pièces', 'Uniquement pour la récupération de pièces');

INSERT INTO categories_objets (nom) VALUES
('Mobilier'), ('Électronique'), ('Textile'), ('Bois'),
('Métal'), ('Plastique'), ('Verre'), ('Papier / Carton'), ('Autres');

INSERT INTO materiaux (nom, categorie, recyclable) VALUES
('Bois massif',        'Bois',      TRUE),
('Contreplaqué',       'Bois',      TRUE),
('Acier',              'Métal',     TRUE),
('Aluminium',          'Métal',     TRUE),
('Cuivre',             'Métal',     TRUE),
('Coton',              'Textile',   TRUE),
('Polyester',          'Textile',   TRUE),
('PET',                'Plastique', TRUE),
('Verre sodocalcique', 'Verre',     TRUE),
('Carton',             'Papier',    TRUE);

INSERT INTO types_abonnements (nom, description, prix_mensuel_ht, taux_tva, cible) VALUES
('Freemium Particulier',  'Accès gratuit : annonces, conteneurs, recherche', 0.00,  20.00, 'particulier'),
('Premium Professionnel', 'Tableaux de bord, alertes priorisées, stats',     12.50, 20.00, 'professionnel'),
('Premium Artisan',       'Accès complet + mise en avant des projets',       16.67, 20.00, 'artisan'),
('Premium Entreprise',    'Toutes fonctionnalités + statistiques avancées',  25.00, 20.00, 'entreprise');

INSERT INTO categories_charges (nom) VALUES
('Loyer'), ('Salaires'), ('Informatique'),
('Marketing'), ('Logistique'), ('Formation'), ('Divers');

INSERT INTO forums_categories (nom, ordre) VALUES
('Général', 1), ('Projets', 2), ('Conseils & Astuces', 3),
('Matériaux', 4), ('Événements', 5);

INSERT INTO tutoriel_etapes (ordre, titre, contenu, element_cible) VALUES
(1, 'Bienvenue sur UpcycleConnect !',
    'Découvrez comment donner une seconde vie à vos objets en quelques étapes.',
    '#hero-section'),
(2, 'Déposez une annonce',
    'Publiez vos objets inutilisés gratuitement. L''équipe les valide sous 48h.',
    '#btn-nouvelle-annonce'),
(3, 'Utilisez nos conteneurs',
    'Déposez vos objets dans un conteneur grâce au code barre reçu par e-mail.',
    '#section-conteneurs'),
(4, 'Suivez votre Upcycling Score',
    'Chaque action compte ! Mesurez votre impact environnemental en temps réel.',
    '#upcycling-score-widget'),
(5, 'Rejoignez la communauté',
    'Forums, ateliers, formations : échangez avec des milliers d''upcycleurs.',
    '#nav-communaute');

SET FOREIGN_KEY_CHECKS = 1;

