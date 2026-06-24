package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

// GET /api/annonces
func GetAnnonces(c *gin.Context) {
	var annonces []models.Annonce

	query := config.DB.Where("statut = ?", "validee")

	// Filtres optionnels
	if t := c.Query("type"); t != "" {
		query = query.Where("type = ?", t)
	}
	if s := c.Query("statut"); s != "" {
		query = query.Where("statut = ?", s)
	}

	if err := query.Order("created_at DESC").Find(&annonces).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, annonces)
}

// GET /api/annonces/:id
func GetAnnonce(c *gin.Context) {
	var annonce models.Annonce
	id := c.Param("id")

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	// Incrémente le nombre de vues
	config.DB.Model(&annonce).Update("nb_vues", annonce.NbVues+1)

	c.JSON(http.StatusOK, annonce)
}

// POST /api/annonces
func CreateAnnonce(c *gin.Context) {
	var input models.AnnonceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)

	annonce := models.Annonce{
		UtilisateurID: userID,
		Titre:         input.Titre,
		Description:   input.Description,
		Type:          input.Type,
		PrixHT:        input.PrixHT,
		ObjetID:       input.ObjetID,
		Statut:        "en_attente",
	}

	if err := config.DB.Create(&annonce).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'annonce"})
		return
	}

	c.JSON(http.StatusCreated, annonce)
}

// PUT /api/annonces/:id
func UpdateAnnonce(c *gin.Context) {
	var annonce models.Annonce
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	// Vérifie que c'est bien le propriétaire
	if annonce.UtilisateurID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	var input models.AnnonceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	config.DB.Model(&annonce).Updates(models.Annonce{
		Titre:       input.Titre,
		Description: input.Description,
		PrixHT:      input.PrixHT,
	})

	c.JSON(http.StatusOK, annonce)
}

// DELETE /api/annonces/:id
func DeleteAnnonce(c *gin.Context) {
	var annonce models.Annonce
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	if annonce.UtilisateurID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	config.DB.Model(&annonce).Update("statut", "cloturee")
	c.JSON(http.StatusOK, gin.H{"message": "Annonce clôturée"})
}

// PUT /api/annonces/:id/valider (admin uniquement)
func ValiderAnnonce(c *gin.Context) {
	var annonce models.Annonce
	id := c.Param("id")
	adminID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	config.DB.Model(&annonce).Updates(map[string]interface{}{
		"statut":      "validee",
		"validee_par": adminID,
		"validee_le":  config.DB.NowFunc(),
	})

	c.JSON(http.StatusOK, gin.H{"message": "Annonce validée"})
}
