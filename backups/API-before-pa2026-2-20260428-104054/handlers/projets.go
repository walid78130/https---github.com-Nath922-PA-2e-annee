package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

// GET /api/projets
func GetProjets(c *gin.Context) {
	var projets []models.ProjetUpcycling

	query := config.DB.Where("statut = ?", "publie")

	if err := query.Order("created_at DESC").Find(&projets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, projets)
}

// GET /api/projets/mes-projets
func GetMesProjets(c *gin.Context) {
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

// GET /api/projets/:id
func GetProjet(c *gin.Context) {
	var projet models.ProjetUpcycling
	id := c.Param("id")

	if err := config.DB.First(&projet, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Projet introuvable"})
		return
	}

	c.JSON(http.StatusOK, projet)
}

// POST /api/projets
func CreateProjet(c *gin.Context) {
	var input models.ProjetInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)

	// Calcul du score upcycling (formule simple)
	score := input.KgDechetsValorises*10 + input.ImpactCO2Kg*5

	projet := models.ProjetUpcycling{
		UtilisateurID:      userID,
		Titre:              input.Titre,
		Description:        input.Description,
		ImpactCO2Kg:        input.ImpactCO2Kg,
		KgDechetsValorises: input.KgDechetsValorises,
		UpcyclingScore:     score,
		Statut:             "en_cours",
	}

	if err := config.DB.Create(&projet).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le projet"})
		return
	}

	// Enregistre le score dans upcycling_scores
	scoreEntry := models.UpcyclingScore{
		UtilisateurID:   userID,
		ProjetID:        &projet.ID,
		TypeAction:      "projet",
		Points:          score,
		KgDechetsEvites: input.KgDechetsValorises,
		Co2EconomiseKg:  input.ImpactCO2Kg,
	}
	config.DB.Create(&scoreEntry)

	// Met à jour le score total du particulier
	config.DB.Model(&models.Particulier{}).
		Where("utilisateur_id = ?", userID).
		Updates(map[string]interface{}{
			"upcycling_score":   config.DB.Raw("upcycling_score + ?", score),
			"kg_dechets_evites": config.DB.Raw("kg_dechets_evites + ?", input.KgDechetsValorises),
			"co2_economise_kg":  config.DB.Raw("co2_economise_kg + ?", input.ImpactCO2Kg),
		})

	c.JSON(http.StatusCreated, gin.H{
		"message": "Projet créé avec succès",
		"projet":  projet,
		"score":   score,
	})
}

// PUT /api/projets/:id
func UpdateProjet(c *gin.Context) {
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

	config.DB.Model(&projet).Updates(map[string]interface{}{
		"titre":                input.Titre,
		"description":          input.Description,
		"impact_co2_kg":        input.ImpactCO2Kg,
		"kg_dechets_valorises": input.KgDechetsValorises,
	})

	c.JSON(http.StatusOK, projet)
}

// PUT /api/projets/:id/publier
func PublierProjet(c *gin.Context) {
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

	config.DB.Model(&projet).Update("statut", "publie")
	c.JSON(http.StatusOK, gin.H{"message": "Projet publié"})
}

// POST /api/projets/:id/etapes
func AddEtapeProjet(c *gin.Context) {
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

	c.JSON(http.StatusCreated, etape)
}

// GET /api/projets/:id/etapes
func GetEtapesProjet(c *gin.Context) {
	id := c.Param("id")
	var etapes []models.EtapeProjet

	if err := config.DB.Where("projet_id = ?", id).
		Order("ordre ASC").
		Find(&etapes).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, etapes)
}

// GET /api/scores/mon-score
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
