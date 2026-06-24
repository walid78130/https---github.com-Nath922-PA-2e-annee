package config

import (
	"API/models"
	"golang.org/x/crypto/bcrypt"
)

func SeedDemoData() {
	if DB == nil {
		return
	}

	ensureBaseReferenceData()
	seedDemoUsers()
}

func ensureBaseReferenceData() {
	ensureI18nReferenceData()

	roles := []struct {
		nom         string
		description string
	}{
		{"admin", "Administrateur de la plateforme"},
		{"salarie", "Salarié de la plateforme"},
		{"professionnel", "Professionnel inscrit sur la plateforme"},
		{"artisan", "Artisan inscrit sur la plateforme"},
		{"particulier", "Particulier inscrit sur la plateforme"},
	}
	for _, role := range roles {
		DB.Exec("INSERT IGNORE INTO roles (nom, description) VALUES (?, ?)", role.nom, role.description)
	}

	DB.Exec(`
		INSERT IGNORE INTO sites (nom, adresse, ville, code_postal, pays, type, hors_schengen)
		VALUES ('Siège - Paris', '174 rue La Fayette', 'Paris', '75010', 'France', 'siege', FALSE)
	`)

	for _, eventType := range []string{"atelier", "formation", "conference", "collecte"} {
		DB.Exec("INSERT IGNORE INTO types_evenements (nom) VALUES (?)", eventType)
	}

	for index, category := range []string{"Conseils upcycling", "Matériaux disponibles", "Ateliers et événements"} {
		DB.Exec(
			`INSERT INTO forums_categories (nom, description, ordre, actif)
			 SELECT ?, ?, ?, TRUE
			 WHERE NOT EXISTS (SELECT 1 FROM forums_categories WHERE nom = ?)`,
			category,
			"Catégorie forum de démonstration",
			index+1,
			category,
		)
	}
}

func ensureI18nReferenceData() {
	DB.Exec(`
		CREATE TABLE IF NOT EXISTS langues (
			id INT AUTO_INCREMENT PRIMARY KEY,
			code VARCHAR(10) NOT NULL UNIQUE,
			nom VARCHAR(100) NOT NULL,
			actif BOOLEAN NOT NULL DEFAULT TRUE,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
	`)
	DB.Exec(`
		CREATE TABLE IF NOT EXISTS traductions (
			id INT AUTO_INCREMENT PRIMARY KEY,
			langue_id INT NOT NULL,
			cle VARCHAR(255) NOT NULL,
			valeur TEXT NOT NULL,
			UNIQUE KEY uq_lang_cle (langue_id, cle),
			CONSTRAINT fk_traductions_langue_seed FOREIGN KEY (langue_id) REFERENCES langues(id) ON DELETE CASCADE
		) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
	`)

	DB.Exec(`
		INSERT INTO langues (id, code, nom, actif)
		VALUES (1, 'fr', 'Français', TRUE)
		ON DUPLICATE KEY UPDATE nom = VALUES(nom), actif = TRUE
	`)
	DB.Exec(`
		INSERT INTO langues (code, nom, actif)
		VALUES ('en', 'English', TRUE)
		ON DUPLICATE KEY UPDATE nom = VALUES(nom), actif = TRUE
	`)

	fr := map[string]string{
		"auth.login.body":               "Retrouvez vos annonces, depots, evenements, projets, notifications et outils d'administration dans un seul espace.",
		"auth.login.button":             "Se connecter",
		"auth.login.button.loading":     "Connexion...",
		"auth.login.card.eyebrow":       "Connexion",
		"auth.login.card.subtitle":      "Connectez-vous pour acceder a votre espace.",
		"auth.login.card.title":         "Acceder a la plateforme",
		"auth.login.email":              "Email",
		"auth.login.eyebrow":            "Espace connecte",
		"auth.login.footer.link":        "Creer un utilisateur",
		"auth.login.footer.prefix":      "Pas encore de compte ?",
		"auth.login.metric1.label":      "espaces metier",
		"auth.login.metric1.value":      "8+",
		"auth.login.metric2.label":      "activites et scores",
		"auth.login.metric2.value":      "Suivi",
		"auth.login.metric3.label":      "interface rapide",
		"auth.login.metric3.value":      "React",
		"auth.login.password":           "Mot de passe",
		"auth.login.title":              "Console UpcycleConnect",
		"auth.register.account.helper":  "Particulier pour un usage personnel, professionnel pour acceder a l'espace pro.",
		"auth.register.account.title":   "Type de compte",
		"auth.register.body":            "Creez votre compte pour publier des annonces, suivre vos depots et participer aux projets de reemploi.",
		"auth.register.button":          "Creer le compte",
		"auth.register.button.loading":  "Creation...",
		"auth.register.card.eyebrow":    "Inscription",
		"auth.register.card.title":      "Creer un compte",
		"auth.register.confirmation":    "Confirmation",
		"auth.register.email":           "Email",
		"auth.register.eyebrow":         "Creation de compte",
		"auth.register.footer.link":     "Retour a la connexion",
		"auth.register.footer.prefix":   "Deja un compte ?",
		"auth.register.name.helper":     "Informations necessaires pour identifier le compte.",
		"auth.register.name.title":      "Nom / prenom / email",
		"auth.register.nom":             "Nom",
		"auth.register.password":        "Mot de passe",
		"auth.register.password.error":  "Les mots de passe ne correspondent pas.",
		"auth.register.password.helper": "Choisissez un mot de passe d'au moins 6 caracteres.",
		"auth.register.phone.helper":    "Transmis tel quel au modele utilisateur.",
		"auth.register.phone.title":     "Telephone",
		"auth.register.prenom":          "Prenom",
		"auth.register.pro.helper":      "Espace pro, services et suivi d'activite.",
		"auth.register.pro.label":       "Professionnel",
		"auth.register.private.helper":  "Annonces, depots et projets personnels.",
		"auth.register.private.label":   "Particulier",
		"auth.register.telephone":       "Telephone",
		"auth.register.title":           "Rejoindre UpcycleConnect",
		"auth.register.type":            "Type de compte",
		"language.label":                "Langue",
		"language.loading":              "Chargement...",
		"nav.accueil":                   "Accueil",
		"nav.admin":                     "Utilisateurs",
		"nav.annonces.validation":       "Validation annonces",
		"nav.backoffice":                "Backoffice",
		"nav.catalogue":                 "Catalogue",
		"nav.conseils":                  "Conseils",
		"nav.conteneurs.validation":     "Validation depots",
		"nav.dashboard.admin":           "Dashboard admin",
		"nav.documents":                 "Documents",
		"nav.evenements":                "Evenements",
		"nav.evenements.validation":     "Validation evenements",
		"nav.forum":                     "Forum",
		"nav.moderation":                "Moderation",
		"nav.my.annonces":               "Mes annonces",
		"nav.my.depots":                 "Mes depots",
		"nav.my.offres":                 "Mes offres",
		"nav.my.projects":               "Mes projets",
		"nav.notifications":             "Notifications",
		"nav.paiements":                 "Paiements",
		"nav.planning":                  "Planning",
		"nav.pro":                       "Espace pro",
		"nav.projets.validation":        "Validation projets",
		"nav.projets.pro":               "Realisations",
		"nav.profile":                   "Profil",
		"nav.salarie":                   "Espace salarie",
		"nav.scan":                      "Depots & scan",
		"shell.account.logout":          "Sortir",
		"shell.admin.copy":              "Validation, moderation, utilisateurs et pilotage de l'activite.",
		"shell.admin.eyebrow":           "Console administrative",
		"shell.admin.logout":            "Se deconnecter",
		"shell.brand.eyebrow":           "UpcycleConnect",
		"shell.brand.title":             "Marketplace circulaire",
		"shell.hero.client.eyebrow":     "Objets, ateliers et projets durables",
		"shell.hero.client.primary":     "Deposer une annonce",
		"shell.hero.client.secondary":   "Explorer le catalogue",
		"shell.hero.client.title":       "Donnez une seconde vie aux materiaux.",
		"shell.hero.pro.eyebrow":        "Services, contrats et activite pro",
		"shell.hero.pro.primary":        "Publier une offre",
		"shell.hero.pro.secondary":      "Ouvrir l'espace pro",
		"shell.hero.pro.title":          "Pilotez vos actions de reemploi.",
	}

	en := map[string]string{
		"auth.login.body":               "Find your listings, drop-offs, events, projects, notifications and admin tools in one workspace.",
		"auth.login.button":             "Sign in",
		"auth.login.button.loading":     "Signing in...",
		"auth.login.card.eyebrow":       "Login",
		"auth.login.card.subtitle":      "Sign in to access your workspace.",
		"auth.login.card.title":         "Access the platform",
		"auth.login.email":              "Email",
		"auth.login.eyebrow":            "Connected space",
		"auth.login.footer.link":        "Create an account",
		"auth.login.footer.prefix":      "No account yet?",
		"auth.login.metric1.label":      "business areas",
		"auth.login.metric1.value":      "8+",
		"auth.login.metric2.label":      "activity and scores",
		"auth.login.metric2.value":      "Tracking",
		"auth.login.metric3.label":      "fast interface",
		"auth.login.metric3.value":      "React",
		"auth.login.password":           "Password",
		"auth.login.title":              "UpcycleConnect Console",
		"auth.register.account.helper":  "Private account for personal use, professional account for the pro workspace.",
		"auth.register.account.title":   "Account type",
		"auth.register.body":            "Create your account to publish listings, track drop-offs and contribute to reuse projects.",
		"auth.register.button":          "Create account",
		"auth.register.button.loading":  "Creating...",
		"auth.register.card.eyebrow":    "Registration",
		"auth.register.card.title":      "Create an account",
		"auth.register.confirmation":    "Confirmation",
		"auth.register.email":           "Email",
		"auth.register.eyebrow":         "Account creation",
		"auth.register.footer.link":     "Back to login",
		"auth.register.footer.prefix":   "Already have an account?",
		"auth.register.name.helper":     "Information required to identify the account.",
		"auth.register.name.title":      "First name / last name / email",
		"auth.register.nom":             "Last name",
		"auth.register.password":        "Password",
		"auth.register.password.error":  "Passwords do not match.",
		"auth.register.password.helper": "Choose a password with at least 6 characters.",
		"auth.register.phone.helper":    "Stored as entered on the user profile.",
		"auth.register.phone.title":     "Phone",
		"auth.register.prenom":          "First name",
		"auth.register.pro.helper":      "Pro workspace, services and activity tracking.",
		"auth.register.pro.label":       "Professional",
		"auth.register.private.helper":  "Listings, drop-offs and personal projects.",
		"auth.register.private.label":   "Private user",
		"auth.register.telephone":       "Phone",
		"auth.register.title":           "Join UpcycleConnect",
		"auth.register.type":            "Account type",
		"language.label":                "Language",
		"language.loading":              "Loading...",
		"nav.accueil":                   "Home",
		"nav.admin":                     "Users",
		"nav.annonces.validation":       "Listing validation",
		"nav.backoffice":                "Back office",
		"nav.catalogue":                 "Catalogue",
		"nav.conseils":                  "Advice",
		"nav.conteneurs.validation":     "Drop-off validation",
		"nav.dashboard.admin":           "Admin dashboard",
		"nav.documents":                 "Documents",
		"nav.evenements":                "Events",
		"nav.evenements.validation":     "Event validation",
		"nav.forum":                     "Forum",
		"nav.moderation":                "Moderation",
		"nav.my.annonces":               "My listings",
		"nav.my.depots":                 "My drop-offs",
		"nav.my.offres":                 "My offers",
		"nav.my.projects":               "My projects",
		"nav.notifications":             "Notifications",
		"nav.paiements":                 "Payments",
		"nav.planning":                  "Schedule",
		"nav.pro":                       "Pro space",
		"nav.projets.validation":        "Project validation",
		"nav.projets.pro":               "Showcases",
		"nav.profile":                   "Profile",
		"nav.salarie":                   "Staff space",
		"nav.scan":                      "Drop-offs & scan",
		"shell.account.logout":          "Sign out",
		"shell.admin.copy":              "Validation, moderation, users and activity steering.",
		"shell.admin.eyebrow":           "Admin console",
		"shell.admin.logout":            "Sign out",
		"shell.brand.eyebrow":           "UpcycleConnect",
		"shell.brand.title":             "Circular marketplace",
		"shell.hero.client.eyebrow":     "Objects, workshops and sustainable projects",
		"shell.hero.client.primary":     "Create a listing",
		"shell.hero.client.secondary":   "Browse catalogue",
		"shell.hero.client.title":       "Give materials a second life.",
		"shell.hero.pro.eyebrow":        "Services, contracts and pro activity",
		"shell.hero.pro.primary":        "Publish an offer",
		"shell.hero.pro.secondary":      "Open pro space",
		"shell.hero.pro.title":          "Manage your reuse operations.",
	}

	seedTranslations("fr", fr)
	seedTranslations("en", en)
}

func seedTranslations(code string, translations map[string]string) {
	for key, value := range translations {
		DB.Exec(`
			INSERT INTO traductions (langue_id, cle, valeur)
			SELECT id, ?, ? FROM langues WHERE code = ?
			ON DUPLICATE KEY UPDATE valeur = VALUES(valeur)
		`, key, value, code)
	}
}

func seedDemoUsers() {
	passwordHash, err := bcrypt.GenerateFromPassword([]byte("Demo123!"), bcrypt.DefaultCost)
	if err != nil {
		return
	}

	users := []struct {
		nom        string
		prenom     string
		email      string
		telephone  string
		role       string
		tutorielVu bool
	}{
		{
			nom:        "Admin",
			prenom:     "Demo",
			email:      "demo.admin@upcycleconnect.test",
			telephone:  "0600000000",
			role:       "admin",
			tutorielVu: true,
		},
		{
			nom:        "Martin",
			prenom:     "Camille",
			email:      "demo.particulier@upcycleconnect.test",
			telephone:  "0600000001",
			role:       "particulier",
			tutorielVu: false,
		},
		{
			nom:        "Durand",
			prenom:     "Alex",
			email:      "demo.pro@upcycleconnect.test",
			telephone:  "0600000002",
			role:       "professionnel",
			tutorielVu: false,
		},
		{
			nom:        "Bernard",
			prenom:     "Samia",
			email:      "demo.salarie@upcycleconnect.test",
			telephone:  "0600000003",
			role:       "salarie",
			tutorielVu: true,
		},
	}

	for _, item := range users {
		var user models.Utilisateur
		DB.Exec(`
			INSERT INTO utilisateurs (
				langue_id, nom, prenom, email, mot_de_passe, telephone, pays,
				actif, email_verifie, tutoriel_vu, date_inscription
			)
			VALUES (1, ?, ?, ?, ?, ?, 'France', TRUE, TRUE, ?, NOW())
			ON DUPLICATE KEY UPDATE
				nom = VALUES(nom),
				prenom = VALUES(prenom),
				mot_de_passe = VALUES(mot_de_passe),
				telephone = VALUES(telephone),
				pays = 'France',
				actif = TRUE,
				email_verifie = TRUE
		`, item.nom, item.prenom, item.email, string(passwordHash), item.telephone, item.tutorielVu)

		if err := DB.Where("email = ?", item.email).First(&user).Error; err != nil {
			continue
		}

		if user.ID == 0 {
			continue
		}

		var role models.Role
		if err := DB.Where("nom = ?", item.role).First(&role).Error; err == nil {
			DB.Exec(
				"INSERT IGNORE INTO utilisateurs_roles (utilisateur_id, role_id) VALUES (?, ?)",
				user.ID,
				role.ID,
			)
		}

		if item.role == "particulier" {
			DB.Exec("INSERT IGNORE INTO particuliers (utilisateur_id) VALUES (?)", user.ID)
		}

		if item.role == "professionnel" {
			seedDemoOrganisation(user.ID)
		}

		if item.role == "salarie" {
			DB.Exec(`
				INSERT IGNORE INTO salaries (utilisateur_id, site_id, poste, type_contrat)
				SELECT ?, id, 'Animatrice formatrice', 'temps_partiel'
				FROM sites
				ORDER BY id ASC
				LIMIT 1
			`, user.ID)
		}
	}
}

func seedDemoOrganisation(userID uint) {
	if userID == 0 {
		return
	}

	DB.Exec(`
		INSERT INTO organisations (nom, siret, type_activite, site_web, description, valide)
		VALUES (?, ?, ?, ?, ?, TRUE)
		ON DUPLICATE KEY UPDATE
			nom = VALUES(nom),
			type_activite = VALUES(type_activite),
			site_web = VALUES(site_web),
			description = VALUES(description),
			valide = TRUE
	`, "Atelier Demo Pro", "12345678900012", "Reemploi et reparation", "https://example.com", "Organisation de demonstration pour le compte professionnel.")

	var organisationID uint
	DB.Table("organisations").
		Select("id").
		Where("siret = ?", "12345678900012").
		Limit(1).
		Scan(&organisationID)
	if organisationID == 0 {
		return
	}

	DB.Exec(
		"INSERT IGNORE INTO utilisateurs_organisations (utilisateur_id, organisation_id, role_org, actif) VALUES (?, ?, 'proprietaire', TRUE)",
		userID,
		organisationID,
	)

	DB.Exec(`
		INSERT INTO contrats (utilisateur_id, organisation_id, type, titre, date_debut, montant_ht, taux_tva, statut, chemin_pdf)
		SELECT ?, ?, 'abonnement', 'Contrat Premium Demo Pro', CURDATE(), 30.00, 20.00, 'en_cours', '/generated/contrats/contrat-demo-pro.pdf'
		WHERE NOT EXISTS (SELECT 1 FROM contrats WHERE titre = 'Contrat Premium Demo Pro' AND utilisateur_id = ?)
	`, userID, organisationID, userID)

	DB.Exec(`
		INSERT INTO publicites (organisation_id, utilisateur_id, titre, description, type, statut, budget_mensuel, date_debut)
		SELECT ?, ?, 'Campagne mise en avant Demo Pro', 'Campagne sponsorisee de demonstration.', 'sponsorise', 'active', 180.00, CURDATE()
		WHERE NOT EXISTS (SELECT 1 FROM publicites WHERE titre = 'Campagne mise en avant Demo Pro' AND utilisateur_id = ?)
	`, organisationID, userID, userID)
}
