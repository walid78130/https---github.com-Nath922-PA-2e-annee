package handlers

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"API/config"
	"API/models"
)

func GetConseils(c *gin.Context) {
	var conseils []models.Conseil
	query := config.DB.Order("created_at DESC")
	canManage := contextHasAnyRole(c, []string{"admin", "salarie"})

	if !canManage {
		query = query.Where("statut = ?", "publie")
	} else if statut := c.Query("statut"); statut != "" {
		query = query.Where("statut = ?", statut)
	}

	if conseilType := c.Query("type"); conseilType != "" {
		query = query.Where("type = ?", conseilType)
	}

	if err := query.Find(&conseils).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les conseils"})
		return
	}

	c.JSON(http.StatusOK, conseils)
}

func GetConseil(c *gin.Context) {
	var conseil models.Conseil
	if err := config.DB.First(&conseil, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Conseil introuvable"})
		return
	}

	if conseil.Statut != "publie" && !contextHasAnyRole(c, []string{"admin", "salarie"}) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Ce conseil n'est pas publié"})
		return
	}

	if !contextHasRole(c, "admin") {
		config.DB.Model(&conseil).Update("nb_vues", conseil.NbVues+1)
		conseil.NbVues++
	}

	c.JSON(http.StatusOK, conseil)
}

func CreateConseil(c *gin.Context) {
	if !contextHasAnyRole(c, []string{"admin", "salarie"}) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Création réservée aux administrateurs et salariés"})
		return
	}

	var input models.ConseilInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	conseil, ok := normalizeConseilInput(c, input)
	if !ok {
		return
	}

	conseil.AuteurID = c.MustGet("utilisateur_id").(uint)
	if !contextHasRole(c, "admin") {
		conseil.Statut = "brouillon"
	}
	if conseil.Statut == "" {
		conseil.Statut = "brouillon"
	}

	if err := config.DB.Create(&conseil).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le conseil"})
		return
	}

	c.JSON(http.StatusCreated, conseil)
}

func UpdateConseil(c *gin.Context) {
	var conseil models.Conseil
	if err := config.DB.First(&conseil, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Conseil introuvable"})
		return
	}

	var input models.ConseilInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updated, ok := normalizeConseilInput(c, input)
	if !ok {
		return
	}

	updates := map[string]interface{}{
		"titre":   updated.Titre,
		"contenu": updated.Contenu,
		"type":    updated.Type,
		"image":   updated.Image,
	}
	if updated.Statut != "" {
		updates["statut"] = updated.Statut
	}

	if err := config.DB.Model(&conseil).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de modifier le conseil"})
		return
	}

	config.DB.First(&conseil, conseil.ID)
	c.JSON(http.StatusOK, conseil)
}

func PublishConseil(c *gin.Context) {
	updateConseilStatus(c, "publie", "Conseil publié côté client")
}

func ArchiveConseil(c *gin.Context) {
	updateConseilStatus(c, "archive", "Conseil archivé")
}

func DeleteConseil(c *gin.Context) {
	if err := config.DB.Delete(&models.Conseil{}, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de supprimer le conseil"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Conseil supprimé"})
}

func updateConseilStatus(c *gin.Context, status string, message string) {
	var conseil models.Conseil
	if err := config.DB.First(&conseil, c.Param("id")).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Conseil introuvable"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger le conseil"})
		return
	}

	if err := config.DB.Model(&conseil).Update("statut", status).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de changer le statut du conseil"})
		return
	}

	if status == "publie" {
		notifyActiveUsers("Nouveau conseil publié", "Un nouveau conseil est disponible : "+conseil.Titre, "info", conseil.AuteurID)
	}
	c.JSON(http.StatusOK, gin.H{"message": message})
}

func normalizeConseilInput(c *gin.Context, input models.ConseilInput) (models.Conseil, bool) {
	conseil := models.Conseil{
		Titre:   strings.TrimSpace(input.Titre),
		Contenu: strings.TrimSpace(input.Contenu),
		Type:    strings.TrimSpace(input.Type),
		Image:   strings.TrimSpace(input.Image),
		Statut:  strings.TrimSpace(input.Statut),
	}

	if conseil.Titre == "" || conseil.Contenu == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le titre et le contenu sont obligatoires"})
		return conseil, false
	}

	if conseil.Type == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le type de conseil est obligatoire"})
		return conseil, false
	}

	if conseil.Statut != "" {
		switch conseil.Statut {
		case "brouillon", "publie", "archive":
		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "Statut de conseil invalide"})
			return conseil, false
		}
	}

	return conseil, true
}
