package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

// GET /api/utilisateurs/profil
func GetProfil(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	var user models.Utilisateur
	if err := config.DB.First(&user, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Utilisateur introuvable"})
		return
	}

	c.JSON(http.StatusOK, user)
}

// PUT /api/utilisateurs/profil
func UpdateProfil(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	var input struct {
		Nom        string `json:"nom"`
		Prenom     string `json:"prenom"`
		Telephone  string `json:"telephone"`
		Adresse    string `json:"adresse"`
		Ville      string `json:"ville"`
		CodePostal string `json:"code_postal"`
		Pays       string `json:"pays"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	config.DB.Model(&models.Utilisateur{}).
		Where("id = ?", userID).
		Updates(map[string]interface{}{
			"nom":         input.Nom,
			"prenom":      input.Prenom,
			"telephone":   input.Telephone,
			"adresse":     input.Adresse,
			"ville":       input.Ville,
			"code_postal": input.CodePostal,
			"pays":        input.Pays,
		})

	c.JSON(http.StatusOK, gin.H{"message": "Profil mis à jour"})
}

// PUT /api/utilisateurs/tutoriel-vu
func MarquerTutorielVu(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	config.DB.Model(&models.Utilisateur{}).
		Where("id = ?", userID).
		Update("tutoriel_vu", true)

	c.JSON(http.StatusOK, gin.H{"message": "Tutoriel marqué comme vu"})
}

// GET /api/utilisateurs/notifications
func GetNotifications(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)
	var notifications []models.Notification

	if err := config.DB.Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Limit(20).
		Find(&notifications).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	// Compte les non lues
	var nonLues int64
	config.DB.Model(&models.Notification{}).
		Where("utilisateur_id = ? AND lu = ?", userID, false).
		Count(&nonLues)

	c.JSON(http.StatusOK, gin.H{
		"notifications": notifications,
		"non_lues":      nonLues,
	})
}

// PUT /api/utilisateurs/notifications/:id/lire
func MarquerNotificationLue(c *gin.Context) {
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)

	var notif models.Notification
	if err := config.DB.Where("id = ? AND utilisateur_id = ?", id, userID).
		First(&notif).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Notification introuvable"})
		return
	}

	config.DB.Model(&notif).Update("lu", true)
	c.JSON(http.StatusOK, gin.H{"message": "Notification marquée comme lue"})
}

// PUT /api/utilisateurs/notifications/tout-lire
func MarquerToutesLues(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	config.DB.Model(&models.Notification{}).
		Where("utilisateur_id = ? AND lu = ?", userID, false).
		Update("lu", true)

	c.JSON(http.StatusOK, gin.H{"message": "Toutes les notifications marquées comme lues"})
}

// GET /api/admin/utilisateurs (admin uniquement)
func GetAllUtilisateurs(c *gin.Context) {
	var users []models.Utilisateur

	query := config.DB.Order("date_inscription DESC")

	if actif := c.Query("actif"); actif != "" {
		query = query.Where("actif = ?", actif == "true")
	}

	if err := query.Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, users)
}

// PUT /api/admin/utilisateurs/:id/activer
func ToggleUtilisateurActif(c *gin.Context) {
	id := c.Param("id")

	var user models.Utilisateur
	if err := config.DB.First(&user, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Utilisateur introuvable"})
		return
	}

	config.DB.Model(&user).Update("actif", !user.Actif)

	statut := "activé"
	if user.Actif {
		statut = "désactivé"
	}

	c.JSON(http.StatusOK, gin.H{"message": "Utilisateur " + statut})
}
