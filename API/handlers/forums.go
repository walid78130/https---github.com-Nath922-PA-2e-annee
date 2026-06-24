package handlers

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"API/config"
	"API/models"
)

type forumSubjectResponse struct {
	ID          uint      `json:"id"`
	CategorieID uint      `json:"categorie_id"`
	Categorie   string    `json:"categorie"`
	AuteurID    uint      `json:"auteur_id"`
	Auteur      string    `json:"auteur"`
	Titre       string    `json:"titre"`
	Statut      string    `json:"statut"`
	NbVues      int       `json:"nb_vues"`
	Messages    int       `json:"messages"`
	Signales    int       `json:"signales"`
	CreatedAt   time.Time `json:"created_at"`
}

type forumMessageResponse struct {
	ID        uint      `json:"id"`
	SujetID   uint      `json:"sujet_id"`
	AuteurID  uint      `json:"auteur_id"`
	Auteur    string    `json:"auteur"`
	Contenu   string    `json:"contenu"`
	Signale   bool      `json:"signale"`
	Supprime  bool      `json:"supprime"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func GetForumCategories(c *gin.Context) {
	ensureForumSchema()

	categories := make([]models.ForumCategorie, 0)
	if err := config.DB.Where("actif = ?", true).Order("ordre ASC, nom ASC").Find(&categories).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les catégories du forum"})
		return
	}

	c.JSON(http.StatusOK, categories)
}

func AdminCreateForumCategory(c *gin.Context) {
	ensureForumSchema()

	var input struct {
		Nom         string `json:"nom" binding:"required"`
		Description string `json:"description"`
		Ordre       int    `json:"ordre"`
		Actif       *bool  `json:"actif"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	nom := strings.TrimSpace(input.Nom)
	if nom == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le nom de la catégorie est obligatoire"})
		return
	}

	actif := true
	if input.Actif != nil {
		actif = *input.Actif
	}

	category := models.ForumCategorie{
		Nom:         nom,
		Description: strings.TrimSpace(input.Description),
		Ordre:       input.Ordre,
		Actif:       actif,
	}
	if err := config.DB.Create(&category).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la catégorie forum"})
		return
	}

	c.JSON(http.StatusCreated, category)
}

func GetForumSubjects(c *gin.Context) {
	ensureForumSchema()

	isModerator := contextHasAnyRole(c, []string{"admin", "salarie"})
	query := config.DB.Table("forums_sujets AS s").
		Select(`
			s.id,
			s.categorie_id,
			COALESCE(c.nom, 'Général') AS categorie,
			s.auteur_id,
			TRIM(CONCAT(COALESCE(u.prenom, ''), ' ', COALESCE(u.nom, ''))) AS auteur,
			s.titre,
			s.statut,
			s.nb_vues,
			s.created_at,
			COUNT(m.id) AS messages,
			SUM(CASE WHEN m.signale = TRUE AND m.supprime = FALSE THEN 1 ELSE 0 END) AS signales
		`).
		Joins("LEFT JOIN forums_categories c ON c.id = s.categorie_id").
		Joins("LEFT JOIN utilisateurs u ON u.id = s.auteur_id").
		Joins("LEFT JOIN forums_messages m ON m.sujet_id = s.id AND (m.supprime = FALSE OR ? = TRUE)", isModerator).
		Group("s.id, s.categorie_id, c.nom, s.auteur_id, u.prenom, u.nom, s.titre, s.statut, s.nb_vues, s.created_at").
		Order("CASE WHEN s.statut = 'epingle' THEN 0 ELSE 1 END, s.created_at DESC")

	if !isModerator {
		query = query.Where("s.statut <> ?", "supprime")
	}
	if categoryID := c.Query("categorie_id"); categoryID != "" {
		query = query.Where("s.categorie_id = ?", categoryID)
	}
	if statut := c.Query("statut"); statut != "" && isModerator {
		query = query.Where("s.statut = ?", statut)
	}

	subjects := make([]forumSubjectResponse, 0)
	if err := query.Scan(&subjects).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les sujets"})
		return
	}

	c.JSON(http.StatusOK, subjects)
}

func CreateForumSubject(c *gin.Context) {
	ensureForumSchema()

	var input models.ForumSubjectInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	titre := strings.TrimSpace(input.Titre)
	contenu := strings.TrimSpace(input.Contenu)
	if titre == "" || contenu == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le titre et le message sont obligatoires"})
		return
	}

	categorieID := input.CategorieID
	if categorieID == 0 {
		categorieID = defaultForumCategoryID()
	}
	if categorieID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Aucune catégorie de forum disponible"})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)
	var subject models.ForumSujet
	err := config.DB.Transaction(func(tx *gorm.DB) error {
		subject = models.ForumSujet{
			CategorieID: categorieID,
			AuteurID:    userID,
			Titre:       titre,
			Statut:      "ouvert",
		}
		if err := tx.Create(&subject).Error; err != nil {
			return err
		}

		return tx.Create(&models.ForumMessage{
			SujetID:  subject.ID,
			AuteurID: userID,
			Contenu:  contenu,
		}).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le sujet"})
		return
	}

	notifyAdmins("Nouveau sujet forum", "Un sujet forum vient d'être créé : "+subject.Titre, "info", userID)
	c.JSON(http.StatusCreated, subject)
}

func GetForumMessages(c *gin.Context) {
	ensureForumSchema()

	var subject models.ForumSujet
	if err := config.DB.First(&subject, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Sujet introuvable"})
		return
	}

	isModerator := contextHasAnyRole(c, []string{"admin", "salarie"})
	if subject.Statut == "supprime" && !isModerator {
		c.JSON(http.StatusForbidden, gin.H{"error": "Sujet supprimé"})
		return
	}

	config.DB.Model(&subject).Update("nb_vues", subject.NbVues+1)

	query := config.DB.Table("forums_messages AS m").
		Select(`
			m.id,
			m.sujet_id,
			m.auteur_id,
			TRIM(CONCAT(COALESCE(u.prenom, ''), ' ', COALESCE(u.nom, ''))) AS auteur,
			m.contenu,
			m.signale,
			m.supprime,
			m.created_at,
			m.updated_at
		`).
		Joins("LEFT JOIN utilisateurs u ON u.id = m.auteur_id").
		Where("m.sujet_id = ?", subject.ID).
		Order("m.created_at ASC")
	if !isModerator {
		query = query.Where("m.supprime = ?", false)
	}

	messages := make([]forumMessageResponse, 0)
	if err := query.Scan(&messages).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les messages"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"sujet": subject, "messages": messages})
}

func CreateForumMessage(c *gin.Context) {
	ensureForumSchema()

	var subject models.ForumSujet
	if err := config.DB.First(&subject, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Sujet introuvable"})
		return
	}
	if subject.Statut != "ouvert" && subject.Statut != "epingle" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ce sujet n'accepte plus de réponses"})
		return
	}

	var input models.ForumMessageInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	contenu := strings.TrimSpace(input.Contenu)
	if contenu == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le message est obligatoire"})
		return
	}

	message := models.ForumMessage{
		SujetID:  subject.ID,
		AuteurID: c.MustGet("utilisateur_id").(uint),
		Contenu:  contenu,
	}
	if err := config.DB.Create(&message).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'ajouter le message"})
		return
	}

	c.JSON(http.StatusCreated, message)
}

func ReportForumMessage(c *gin.Context) {
	ensureForumSchema()

	var message models.ForumMessage
	if err := config.DB.First(&message, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Message introuvable"})
		return
	}

	if err := config.DB.Model(&message).Update("signale", true).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de signaler le message"})
		return
	}

	notifyAdmins("Message forum signalé", "Un message de forum attend une modération.", "alerte", c.MustGet("utilisateur_id").(uint))
	c.JSON(http.StatusOK, gin.H{"message": "Message signalé"})
}

func ModerateForumMessage(c *gin.Context) {
	ensureForumSchema()

	if !contextHasAnyRole(c, []string{"admin", "salarie"}) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Modération réservée aux administrateurs et salariés"})
		return
	}

	var message models.ForumMessage
	if err := config.DB.First(&message, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Message introuvable"})
		return
	}

	var body struct {
		Action string `json:"action" binding:"required,oneof=masquer restaurer"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	moderatorID := c.MustGet("utilisateur_id").(uint)
	now := time.Now()
	updates := map[string]interface{}{
		"modere_par": moderatorID,
		"modere_le":  now,
	}
	if body.Action == "masquer" {
		updates["supprime"] = true
	} else {
		updates["supprime"] = false
		updates["signale"] = false
	}

	if err := config.DB.Model(&message).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de modérer le message"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Message modéré"})
}

func UpdateForumSubjectStatus(c *gin.Context) {
	ensureForumSchema()

	if !contextHasAnyRole(c, []string{"admin", "salarie"}) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Modération réservée aux administrateurs et salariés"})
		return
	}

	var subject models.ForumSujet
	if err := config.DB.First(&subject, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Sujet introuvable"})
		return
	}

	var body struct {
		Statut string `json:"statut" binding:"required,oneof=ouvert ferme epingle supprime"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Model(&subject).Update("statut", body.Statut).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de modifier le sujet"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Statut du sujet mis à jour"})
}

func ensureForumSchema() {
	config.DB.Exec(`
		CREATE TABLE IF NOT EXISTS forums_categories (
			id INT AUTO_INCREMENT PRIMARY KEY,
			nom VARCHAR(150) NOT NULL,
			description TEXT,
			ordre SMALLINT NOT NULL DEFAULT 0,
			actif BOOLEAN NOT NULL DEFAULT TRUE
		) ENGINE=InnoDB
	`)
	config.DB.Exec(`
		CREATE TABLE IF NOT EXISTS forums_sujets (
			id INT AUTO_INCREMENT PRIMARY KEY,
			categorie_id INT NOT NULL,
			auteur_id INT NOT NULL,
			titre VARCHAR(255) NOT NULL,
			statut ENUM('ouvert','ferme','epingle','supprime') NOT NULL DEFAULT 'ouvert',
			nb_vues INT NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (categorie_id) REFERENCES forums_categories(id),
			FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id)
		) ENGINE=InnoDB
	`)
	config.DB.Exec(`
		CREATE TABLE IF NOT EXISTS forums_messages (
			id INT AUTO_INCREMENT PRIMARY KEY,
			sujet_id INT NOT NULL,
			auteur_id INT NOT NULL,
			contenu TEXT NOT NULL,
			modere_par INT,
			modere_le DATETIME,
			signale BOOLEAN NOT NULL DEFAULT FALSE,
			supprime BOOLEAN NOT NULL DEFAULT FALSE,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			FOREIGN KEY (sujet_id) REFERENCES forums_sujets(id) ON DELETE CASCADE,
			FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id),
			FOREIGN KEY (modere_par) REFERENCES utilisateurs(id)
		) ENGINE=InnoDB
	`)

	defaults := []struct {
		nom         string
		description string
		ordre       int
	}{
		{"Conseils upcycling", "Astuces, méthodes et bonnes pratiques.", 1},
		{"Matériaux disponibles", "Discussions autour des matériaux et objets à récupérer.", 2},
		{"Ateliers et événements", "Questions sur les formations, ateliers et animations.", 3},
	}
	for _, item := range defaults {
		config.DB.Exec(
			`INSERT INTO forums_categories (nom, description, ordre, actif)
			 SELECT ?, ?, ?, TRUE
			 WHERE NOT EXISTS (SELECT 1 FROM forums_categories WHERE nom = ?)`,
			item.nom,
			item.description,
			item.ordre,
			item.nom,
		)
	}
}

func defaultForumCategoryID() uint {
	var result struct {
		ID uint
	}
	config.DB.Table("forums_categories").Select("id").Where("actif = ?", true).Order("ordre ASC, id ASC").Limit(1).Scan(&result)
	return result.ID
}
