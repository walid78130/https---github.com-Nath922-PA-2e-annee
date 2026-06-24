package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

// GET /api/evenements
func GetEvenements(c *gin.Context) {
	var evenements []models.Evenement

	query := config.DB.Where("statut = ?", "valide")

	if typeID := c.Query("type_id"); typeID != "" {
		query = query.Where("type_id = ?", typeID)
	}
	if siteID := c.Query("site_id"); siteID != "" {
		query = query.Where("site_id = ?", siteID)
	}

	if err := query.Order("date_debut ASC").Find(&evenements).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, evenements)
}

// GET /api/evenements/:id
func GetEvenement(c *gin.Context) {
	var evenement models.Evenement
	id := c.Param("id")

	if err := config.DB.First(&evenement, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Événement introuvable"})
		return
	}

	c.JSON(http.StatusOK, evenement)
}

// POST /api/evenements (salarié)
func CreateEvenement(c *gin.Context) {
	var input models.EvenementInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if input.DateFin.Before(input.DateDebut) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "La date de fin doit être après la date de début"})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)

	evenement := models.Evenement{
		CreateurID:  userID,
		TypeID:      input.TypeID,
		SiteID:      input.SiteID,
		SalleID:     input.SalleID,
		Titre:       input.Titre,
		Description: input.Description,
		PrixHT:      input.PrixHT,
		TauxTVA:     20.00,
		CapaciteMax: input.CapaciteMax,
		DateDebut:   input.DateDebut,
		DateFin:     input.DateFin,
		EnLigne:     input.EnLigne,
		LienVisio:   input.LienVisio,
		Statut:      "en_attente_validation",
	}

	if err := config.DB.Create(&evenement).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'événement"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message":   "Événement créé, en attente de validation par un responsable",
		"evenement": evenement,
	})
}

// PUT /api/evenements/:id/valider (admin/responsable)
func ValiderEvenement(c *gin.Context) {
	var evenement models.Evenement
	id := c.Param("id")
	adminID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&evenement, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Événement introuvable"})
		return
	}

	now := time.Now()
	config.DB.Model(&evenement).Updates(map[string]interface{}{
		"statut":      "valide",
		"valideur_id": adminID,
		"valide_le":   now,
	})

	c.JSON(http.StatusOK, gin.H{"message": "Événement validé"})
}

// POST /api/evenements/:id/inscrire
func InscrireEvenement(c *gin.Context) {
	var evenement models.Evenement
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&evenement, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Événement introuvable"})
		return
	}

	if evenement.Statut != "valide" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cet événement n'est pas disponible"})
		return
	}

	// Vérifie si déjà inscrit
	var existing models.InscriptionEvenement
	if result := config.DB.Where("utilisateur_id = ? AND evenement_id = ?", userID, id).
		First(&existing); result.Error == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Vous êtes déjà inscrit à cet événement"})
		return
	}

	// Vérifie la capacité
	if evenement.CapaciteMax != nil {
		var count int64
		config.DB.Model(&models.InscriptionEvenement{}).
			Where("evenement_id = ? AND statut = ?", id, "inscrit").
			Count(&count)

		if int(count) >= *evenement.CapaciteMax {
			// Met en liste d'attente
			inscription := models.InscriptionEvenement{
				UtilisateurID: userID,
				EvenementID:   evenement.ID,
				Statut:        "liste_attente",
			}
			config.DB.Create(&inscription)
			c.JSON(http.StatusOK, gin.H{"message": "Événement complet, vous êtes sur liste d'attente"})
			return
		}
	}

	inscription := models.InscriptionEvenement{
		UtilisateurID: userID,
		EvenementID:   evenement.ID,
		Statut:        "inscrit",
	}

	if err := config.DB.Create(&inscription).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'inscription"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message":     "Inscription réussie",
		"inscription": inscription,
	})
}

// GET /api/evenements/:id/inscrits (salarié/admin)
func GetInscrits(c *gin.Context) {
	id := c.Param("id")
	var inscrits []models.InscriptionEvenement

	if err := config.DB.Where("evenement_id = ?", id).
		Find(&inscrits).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, inscrits)
}

// DELETE /api/evenements/:id/inscrire (annuler son inscription)
func AnnulerInscription(c *gin.Context) {
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	var inscription models.InscriptionEvenement
	if err := config.DB.Where("utilisateur_id = ? AND evenement_id = ?", userID, id).
		First(&inscription).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Inscription introuvable"})
		return
	}

	config.DB.Model(&inscription).Update("statut", "annule")
	c.JSON(http.StatusOK, gin.H{"message": "Inscription annulée"})
}
