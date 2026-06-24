package handlers

import (
	"fmt"
	"math/rand"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

// GET /api/conteneurs
func GetConteneurs(c *gin.Context) {
	var conteneurs []models.Conteneur

	query := config.DB.Where("actif = ?", true)
	if siteID := c.Query("site_id"); siteID != "" {
		query = query.Where("site_id = ?", siteID)
	}

	if err := query.Find(&conteneurs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, conteneurs)
}

// POST /api/conteneurs/demandes
// Particulier soumet une demande de dépôt
func CreerDemandeDepot(c *gin.Context) {
	var input models.DemandeDepotInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)

	demande := models.DemandeDepot{
		UtilisateurID:    userID,
		ObjetID:          input.ObjetID,
		ConteneurID:      input.ConteneurID,
		DescriptionObjet: input.DescriptionObjet,
		Statut:           "en_attente",
	}

	if err := config.DB.Create(&demande).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la demande"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Demande de dépôt créée, en attente de validation",
		"demande": demande,
	})
}

// GET /api/conteneurs/demandes
// Liste les demandes de l'utilisateur connecté
func GetMesDemandes(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)
	var demandes []models.DemandeDepot

	if err := config.DB.Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Find(&demandes).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, demandes)
}

// GET /api/conteneurs/demandes/toutes (admin)
// Liste toutes les demandes en attente
func GetToutesDemandes(c *gin.Context) {
	var demandes []models.DemandeDepot

	query := config.DB.Order("created_at DESC")
	if statut := c.Query("statut"); statut != "" {
		query = query.Where("statut = ?", statut)
	}

	if err := query.Find(&demandes).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, demandes)
}

// PUT /api/conteneurs/demandes/:id/valider (admin)
// Valide une demande, génère le code barre et le code ouverture
func ValiderDemandeDepot(c *gin.Context) {
	var demande models.DemandeDepot
	id := c.Param("id")
	adminID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.First(&demande, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Demande introuvable"})
		return
	}

	if demande.Statut != "en_attente" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cette demande a déjà été traitée"})
		return
	}

	// Récupère la décision (don, vente, refuse)
	var body struct {
		Decision string `json:"decision" binding:"required,oneof=don vente refuse"`
		Motif    string `json:"motif"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	now := time.Now()

	if body.Decision == "refuse" {
		config.DB.Model(&demande).Updates(map[string]interface{}{
			"statut":         "refusee",
			"decision_check": "refuse",
			"motif_refus":    body.Motif,
			"validee_par":    adminID,
			"validee_le":     now,
		})
		c.JSON(http.StatusOK, gin.H{"message": "Demande refusée"})
		return
	}

	// Génère le code barre et le code ouverture
	codeBarcode := fmt.Sprintf("UPC-%d-%d", demande.ID, rand.Intn(999999))
	codeOuverture := fmt.Sprintf("%06d", rand.Intn(999999))
	expiration := now.Add(72 * time.Hour) // expire dans 72h

	config.DB.Model(&demande).Updates(map[string]interface{}{
		"statut":                "validee",
		"decision_check":        body.Decision,
		"code_barcode":          codeBarcode,
		"code_ouverture":        codeOuverture,
		"code_ouverture_expire": expiration,
		"validee_par":           adminID,
		"validee_le":            now,
	})

	c.JSON(http.StatusOK, gin.H{
		"message":        "Demande validée",
		"code_barcode":   codeBarcode,
		"code_ouverture": codeOuverture,
		"expire_le":      expiration,
	})
}

// PUT /api/conteneurs/demandes/:id/scanner (pro/artisan)
// Enregistre le scan du code barre par un professionnel
func ScannerCodeBarcode(c *gin.Context) {
	var demande models.DemandeDepot
	id := c.Param("id")

	var body struct {
		CodeBarcode string `json:"code_barcode" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Where("id = ? AND code_barcode = ?", id, body.CodeBarcode).
		First(&demande).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Code barre invalide"})
		return
	}

	proID := c.MustGet("utilisateur_id").(uint)
	now := time.Now()

	config.DB.Model(&demande).Updates(map[string]interface{}{
		"statut":                 "recupere",
		"code_barcode_scanne_le": now,
		"date_recuperation":      now,
		"recupere_par":           proID,
	})

	c.JSON(http.StatusOK, gin.H{"message": "Objet marqué comme récupéré"})
}
