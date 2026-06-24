package handlers

import (
	"math"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"API/config"
	"API/models"
)

func GetProjets(c *gin.Context) {
	ensureProjetValidationSchema()

	var projets []models.ProjetUpcycling

	query := config.DB.Where("statut = ?", "publie")

	if err := query.Order("created_at DESC").Find(&projets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, projets)
}

func GetMesProjets(c *gin.Context) {
	ensureProjetValidationSchema()

	userID := c.MustGet("utilisateur_id").(uint)
	var projets []models.ProjetUpcycling

	if err := config.DB.Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Find(&projets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, projets)
}

func GetProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	var projet models.ProjetUpcycling
	id := c.Param("id")

	if err := config.DB.First(&projet, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)
	if projet.Statut != "publie" && projet.UtilisateurID != userID && !contextHasRole(c, "admin") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Projet non publié"})
		return
	}

	c.JSON(http.StatusOK, projet)
}

func CreateProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	var input models.ProjetInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)
	metrics := calculateProjectMetrics(input)

	projet := models.ProjetUpcycling{
		UtilisateurID:      userID,
		Titre:              strings.TrimSpace(input.Titre),
		Description:        strings.TrimSpace(input.Description),
		ImpactCO2Kg:        metrics.CO2Kg,
		KgDechetsValorises: metrics.KgDechets,
		UpcyclingScore:     metrics.Score,
		Statut:             "en_cours",
	}

	if err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&projet).Error; err != nil {
			return err
		}
		return upsertProjectScore(tx, userID, projet.ID, metrics)
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le projet"})
		return
	}

	createNotification(userID, "Projet créé", "Votre projet \""+projet.Titre+"\" a été créé. L'impact CO2 a été calculé automatiquement.", "succes")
	c.JSON(http.StatusCreated, gin.H{
		"message": "Projet créé avec succès",
		"projet":  projet,
		"score":   metrics.Score,
	})
}

func UpdateProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	var projet models.ProjetUpcycling
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&projet, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	if projet.UtilisateurID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	var input models.ProjetInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	metrics := calculateProjectMetrics(input)
	updates := map[string]interface{}{
		"titre":                strings.TrimSpace(input.Titre),
		"description":          strings.TrimSpace(input.Description),
		"impact_co2_kg":        metrics.CO2Kg,
		"kg_dechets_valorises": metrics.KgDechets,
		"upcycling_score":      metrics.Score,
	}
	if projet.Statut == "publie" || projet.Statut == "refuse" {
		updates["statut"] = "en_attente_validation"
	}

	if err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&projet).Updates(updates).Error; err != nil {
			return err
		}
		return upsertProjectScore(tx, userID, projet.ID, metrics)
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de mettre à jour le projet"})
		return
	}

	config.DB.First(&projet, id)

	c.JSON(http.StatusOK, projet)
}

func PublierProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	var projet models.ProjetUpcycling
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&projet, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	if projet.UtilisateurID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	if projet.Statut == "publie" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Projet déjà publié"})
		return
	}

	config.DB.Model(&projet).Update("statut", "en_attente_validation")
	createNotification(userID, "Projet envoyé", "Votre projet \""+projet.Titre+"\" est en attente de validation admin.", "info")
	notifyAdmins("Projet à valider", "Un projet attend une validation : "+projet.Titre, "alerte", userID)
	c.JSON(http.StatusOK, gin.H{"message": "Projet envoyé en validation admin"})
}

func AddEtapeProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	var projet models.ProjetUpcycling
	if err := config.DB.First(&projet, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	if projet.UtilisateurID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	var input models.EtapeInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	etape := models.EtapeProjet{
		ProjetID:    projet.ID,
		Ordre:       input.Ordre,
		Titre:       input.Titre,
		Description: input.Description,
	}

	if err := config.DB.Create(&etape).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'ajouter l'étape"})
		return
	}

	createNotification(userID, "Étape ajoutée", "Une étape a été ajoutée au projet \""+projet.Titre+"\".", "succes")
	c.JSON(http.StatusCreated, etape)
}

func GetEtapesProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	var projet models.ProjetUpcycling
	if err := config.DB.First(&projet, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	if projet.Statut != "publie" && projet.UtilisateurID != userID && !contextHasRole(c, "admin") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Projet non publié"})
		return
	}

	var etapes []models.EtapeProjet

	if err := config.DB.Where("projet_id = ?", id).
		Order("ordre ASC").
		Find(&etapes).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, etapes)
}

func GetMonScore(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	var particulier models.Particulier
	if err := config.DB.Where("utilisateur_id = ?", userID).
		First(&particulier).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Profil particulier introuvable"})
		return
	}

	var historique []models.UpcyclingScore
	config.DB.Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Limit(10).
		Find(&historique)

	c.JSON(http.StatusOK, gin.H{
		"upcycling_score":   particulier.UpcyclingScore,
		"kg_dechets_evites": particulier.KgDechetsEvites,
		"co2_economise_kg":  particulier.Co2EconomiseKg,
		"historique":        historique,
	})
}

func AdminGetAllProjets(c *gin.Context) {
	ensureProjetValidationSchema()

	var projets []models.ProjetUpcycling
	query := config.DB.Order("created_at DESC")
	if statut := strings.TrimSpace(c.Query("statut")); statut != "" {
		query = query.Where("statut = ?", statut)
	}
	if err := query.Find(&projets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les projets"})
		return
	}
	c.JSON(http.StatusOK, projets)
}

func AdminValiderProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	var projet models.ProjetUpcycling
	if err := config.DB.First(&projet, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}
	if projet.Statut == "publie" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Projet déjà publié"})
		return
	}

	if err := config.DB.Model(&projet).Update("statut", "publie").Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de valider le projet"})
		return
	}

	createNotification(projet.UtilisateurID, "Projet validé", "Votre projet \""+projet.Titre+"\" est publié.", "succes")
	notifyActiveUsers("Nouveau projet publié", "Un nouveau projet est disponible : "+projet.Titre, "info", projet.UtilisateurID)
	c.JSON(http.StatusOK, gin.H{"message": "Projet validé et publié"})
}

func AdminRefuserProjet(c *gin.Context) {
	ensureProjetValidationSchema()

	var input struct {
		Motif string `json:"motif"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var projet models.ProjetUpcycling
	if err := config.DB.First(&projet, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	if err := config.DB.Model(&projet).Update("statut", "refuse").Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de refuser le projet"})
		return
	}

	motif := strings.TrimSpace(input.Motif)
	message := "Votre projet \"" + projet.Titre + "\" a été refusé."
	if motif != "" {
		message += " Motif : " + motif
	}
	createNotification(projet.UtilisateurID, "Projet refusé", message, "alerte")
	c.JSON(http.StatusOK, gin.H{"message": "Projet refusé"})
}

type projectMetrics struct {
	KgDechets float64
	CO2Kg     float64
	Score     float64
}

func calculateProjectMetrics(input models.ProjetInput) projectMetrics {
	kg := input.KgDechetsValorises
	if kg <= 0 {
		kg = estimateProjectWasteKg(input.Titre + " " + input.Description)
	}
	factor := projectEmissionFactor(input.Titre + " " + input.Description)
	co2 := roundTwo(kg * factor)
	score := roundTwo(kg*10 + co2*5)
	return projectMetrics{
		KgDechets: roundTwo(kg),
		CO2Kg:     co2,
		Score:     score,
	}
}

func estimateProjectWasteKg(text string) float64 {
	normalized := strings.ToLower(text)
	switch {
	case strings.Contains(normalized, "armoire"), strings.Contains(normalized, "canape"), strings.Contains(normalized, "buffet"):
		return 35
	case strings.Contains(normalized, "table"), strings.Contains(normalized, "bureau"), strings.Contains(normalized, "palette"):
		return 18
	case strings.Contains(normalized, "chaise"), strings.Contains(normalized, "tabouret"):
		return 6
	case strings.Contains(normalized, "lampe"), strings.Contains(normalized, "decor"):
		return 3
	default:
		return 5
	}
}

func projectEmissionFactor(text string) float64 {
	normalized := strings.ToLower(text)
	switch {
	case strings.Contains(normalized, "aluminium"):
		return 8.5
	case strings.Contains(normalized, "metal"), strings.Contains(normalized, "acier"), strings.Contains(normalized, "fer"):
		return 3.2
	case strings.Contains(normalized, "textile"), strings.Contains(normalized, "tissu"), strings.Contains(normalized, "cuir"):
		return 6.0
	case strings.Contains(normalized, "plastique"), strings.Contains(normalized, "pvc"):
		return 2.7
	case strings.Contains(normalized, "bois"), strings.Contains(normalized, "palette"):
		return 1.8
	case strings.Contains(normalized, "verre"):
		return 0.7
	case strings.Contains(normalized, "carton"), strings.Contains(normalized, "papier"):
		return 1.1
	default:
		return 2.0
	}
}

func upsertProjectScore(tx *gorm.DB, userID uint, projectID uint, metrics projectMetrics) error {
	var previous models.UpcyclingScore
	err := tx.Where("utilisateur_id = ? AND projet_id = ? AND type_action = ?", userID, projectID, "projet").
		First(&previous).Error
	if err != nil && err != gorm.ErrRecordNotFound {
		return err
	}

	deltaScore := metrics.Score
	deltaKg := metrics.KgDechets
	deltaCO2 := metrics.CO2Kg
	if previous.ID != 0 {
		deltaScore -= previous.Points
		deltaKg -= previous.KgDechetsEvites
		deltaCO2 -= previous.Co2EconomiseKg
		if err := tx.Model(&previous).Updates(map[string]interface{}{
			"points":            metrics.Score,
			"kg_dechets_evites": metrics.KgDechets,
			"co2_economise_kg":  metrics.CO2Kg,
		}).Error; err != nil {
			return err
		}
	} else {
		scoreEntry := models.UpcyclingScore{
			UtilisateurID:   userID,
			ProjetID:        &projectID,
			TypeAction:      "projet",
			Points:          metrics.Score,
			KgDechetsEvites: metrics.KgDechets,
			Co2EconomiseKg:  metrics.CO2Kg,
		}
		if err := tx.Create(&scoreEntry).Error; err != nil {
			return err
		}
	}

	return tx.Model(&models.Particulier{}).
		Where("utilisateur_id = ?", userID).
		Updates(map[string]interface{}{
			"upcycling_score":   gorm.Expr("upcycling_score + ?", deltaScore),
			"kg_dechets_evites": gorm.Expr("kg_dechets_evites + ?", deltaKg),
			"co2_economise_kg":  gorm.Expr("co2_economise_kg + ?", deltaCO2),
		}).Error
}

func ensureProjetValidationSchema() {
	config.DB.Exec(`
		ALTER TABLE projets_upcycling
		MODIFY statut ENUM('en_cours','termine','abandonne','en_attente_validation','publie','refuse') NOT NULL DEFAULT 'en_cours'
	`)
}

func roundTwo(value float64) float64 {
	return math.Round(value*100) / 100
}
