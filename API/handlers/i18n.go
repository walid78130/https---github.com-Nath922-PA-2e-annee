package handlers

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

func GetLangues(c *gin.Context) {
	ensureI18nSchema()

	var langues []models.Langue
	if err := config.DB.
		Table("langues AS l").
		Select("l.*").
		Joins("JOIN traductions AS t ON t.langue_id = l.id").
		Where("l.actif = ?", true).
		Group("l.id, l.code, l.nom, l.actif, l.created_at").
		Order("l.code ASC").
		Find(&langues).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les langues"})
		return
	}

	c.JSON(http.StatusOK, langues)
}

func GetTraductions(c *gin.Context) {
	ensureI18nSchema()

	code := normalizeLanguageCode(c.Param("code"))
	var langue models.Langue
	if err := config.DB.Where("code = ? AND actif = ?", code, true).First(&langue).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Langue introuvable"})
		return
	}

	var traductions []models.Traduction
	if err := config.DB.Where("langue_id = ?", langue.ID).Find(&traductions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les traductions"})
		return
	}

	dictionary := make(map[string]string, len(traductions))
	for _, traduction := range traductions {
		dictionary[traduction.Cle] = traduction.Valeur
	}

	c.JSON(http.StatusOK, gin.H{
		"code":         langue.Code,
		"translations": dictionary,
	})
}

func AdminCreateLangue(c *gin.Context) {
	ensureI18nSchema()

	var input struct {
		Code  string `json:"code" binding:"required"`
		Nom   string `json:"nom" binding:"required"`
		Actif *bool  `json:"actif"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	code := normalizeLanguageCode(input.Code)
	if code == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Code langue invalide"})
		return
	}

	active := true
	if input.Actif != nil {
		active = *input.Actif
	}

	langue := models.Langue{
		Code:  code,
		Nom:   strings.TrimSpace(input.Nom),
		Actif: active,
	}
	if err := config.DB.Where("code = ?", code).Assign(langue).FirstOrCreate(&langue).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'enregistrer la langue"})
		return
	}

	c.JSON(http.StatusOK, langue)
}

func AdminUpsertTraductions(c *gin.Context) {
	ensureI18nSchema()

	code := normalizeLanguageCode(c.Param("code"))
	var input struct {
		Translations map[string]string `json:"translations" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var langue models.Langue
	if err := config.DB.Where("code = ?", code).First(&langue).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Langue introuvable"})
		return
	}

	for key, value := range input.Translations {
		key = strings.TrimSpace(key)
		if key == "" {
			continue
		}

		traduction := models.Traduction{
			LangueID: langue.ID,
			Cle:      key,
			Valeur:   strings.TrimSpace(value),
		}
		if err := config.DB.
			Where("langue_id = ? AND cle = ?", langue.ID, key).
			Assign(traduction).
			FirstOrCreate(&traduction).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'enregistrer les traductions"})
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "Traductions enregistrées"})
}

func UpdateLangueUtilisateur(c *gin.Context) {
	ensureI18nSchema()

	userID := c.MustGet("utilisateur_id").(uint)
	var input struct {
		Code string `json:"code" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var langue models.Langue
	if err := config.DB.
		Table("langues AS l").
		Select("l.*").
		Joins("JOIN traductions AS t ON t.langue_id = l.id").
		Where("l.code = ? AND l.actif = ?", normalizeLanguageCode(input.Code), true).
		Group("l.id, l.code, l.nom, l.actif, l.created_at").
		First(&langue).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Langue invalide"})
		return
	}

	if err := config.DB.Model(&models.Utilisateur{}).Where("id = ?", userID).Update("langue_id", langue.ID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de changer la langue"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Langue mise à jour", "code": langue.Code})
}

func ensureI18nSchema() {
	if config.DB == nil {
		return
	}

	config.DB.Exec(`
		CREATE TABLE IF NOT EXISTS langues (
			id INT AUTO_INCREMENT PRIMARY KEY,
			code VARCHAR(10) NOT NULL UNIQUE,
			nom VARCHAR(100) NOT NULL,
			actif BOOLEAN NOT NULL DEFAULT TRUE,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
	`)
	config.DB.Exec(`
		CREATE TABLE IF NOT EXISTS traductions (
			id INT AUTO_INCREMENT PRIMARY KEY,
			langue_id INT NOT NULL,
			cle VARCHAR(255) NOT NULL,
			valeur TEXT NOT NULL,
			UNIQUE KEY uq_lang_cle (langue_id, cle),
			CONSTRAINT fk_traductions_langue FOREIGN KEY (langue_id) REFERENCES langues(id) ON DELETE CASCADE
		) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
	`)
}

func normalizeLanguageCode(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}
