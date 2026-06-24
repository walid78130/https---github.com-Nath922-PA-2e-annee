package handlers

import (
	"fmt"
	"math/rand"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"API/config"
	"API/models"
	"API/services"
)

func GetConteneurs(c *gin.Context) {
	ensureConteneurBoxSchema()

	var conteneurs []models.Conteneur

	query := config.DB.Order("created_at DESC")
	if !contextHasRole(c, "admin") {
		query = query.Where("actif = ?", true)
	}
	if siteID := c.Query("site_id"); siteID != "" {
		query = query.Where("site_id = ?", siteID)
	}

	if err := query.Find(&conteneurs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}
	attachConteneurBoxes(conteneurs)

	c.JSON(http.StatusOK, conteneurs)
}

func AdminCreateConteneur(c *gin.Context) {
	ensureConteneurBoxSchema()

	var input models.ConteneurInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	nom := strings.TrimSpace(input.Nom)
	if nom == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le nom du conteneur est obligatoire"})
		return
	}

	siteID := input.SiteID
	if siteID == 0 {
		siteID = getDefaultSiteID()
	}
	if siteID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Aucun site disponible pour rattacher le conteneur"})
		return
	}

	actif := true
	if input.Actif != nil {
		actif = *input.Actif
	}

	conteneur := models.Conteneur{
		SiteID:              siteID,
		CodeUnique:          generateConteneurCode(),
		Nom:                 nom,
		CapaciteMax:         input.CapaciteMax,
		LocalisationPrecise: strings.TrimSpace(input.LocalisationPrecise),
		Actif:               actif,
	}

	err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&conteneur).Error; err != nil {
			return err
		}

		boxCount := input.NombreBoxes
		if boxCount <= 0 && input.CapaciteMax != nil {
			boxCount = *input.CapaciteMax
		}
		if boxCount <= 0 {
			boxCount = 1
		}
		for index := 1; index <= boxCount; index++ {
			box := models.Box{
				ConteneurID: conteneur.ID,
				Code:        fmt.Sprintf("%s-B%02d", conteneur.CodeUnique, index),
				Statut:      "disponible",
				Actif:       true,
			}
			if err := tx.Create(&box).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le conteneur"})
		return
	}

	conteneurs := []models.Conteneur{conteneur}
	attachConteneurBoxes(conteneurs)
	c.JSON(http.StatusCreated, conteneurs[0])
}

func AdminCreateBox(c *gin.Context) {
	ensureConteneurBoxSchema()

	var conteneur models.Conteneur
	if err := config.DB.First(&conteneur, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Conteneur introuvable"})
		return
	}

	var input models.BoxInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	actif := true
	if input.Actif != nil {
		actif = *input.Actif
	}

	code := strings.TrimSpace(input.Code)
	if code == "" {
		var count int64
		config.DB.Model(&models.Box{}).Where("conteneur_id = ?", conteneur.ID).Count(&count)
		code = fmt.Sprintf("%s-B%02d", conteneur.CodeUnique, count+1)
	}

	box := models.Box{
		ConteneurID: conteneur.ID,
		Code:        code,
		Statut:      "disponible",
		Actif:       actif,
	}
	if err := config.DB.Create(&box).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'ajouter la box"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"message": "Box ajoutée", "box": box})
}

func AdminToggleConteneur(c *gin.Context) {
	var conteneur models.Conteneur
	if err := config.DB.First(&conteneur, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Conteneur introuvable"})
		return
	}

	if err := config.DB.Model(&conteneur).Update("actif", !conteneur.Actif).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de modifier le conteneur"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Statut du conteneur mis à jour"})
}

func CreerDemandeDepot(c *gin.Context) {
	ensureConteneurBoxSchema()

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
		BoxID:            input.BoxID,
		DescriptionObjet: input.DescriptionObjet,
		Statut:           "en_attente",
	}

	if err := config.DB.Create(&demande).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la demande"})
		return
	}

	createNotification(userID, "Demande de dépôt envoyée", "Votre demande de dépôt est en attente de validation.", "info")
	notifyAdmins("Demande de dépôt à traiter", "Une nouvelle demande de dépôt attend une décision.", "alerte", userID)
	c.JSON(http.StatusCreated, gin.H{
		"message": "Demande de dépôt créée, en attente de validation",
		"demande": demande,
	})
}

func GetMesDemandes(c *gin.Context) {
	ensureConteneurBoxSchema()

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

func GetToutesDemandes(c *gin.Context) {
	ensureConteneurBoxSchema()

	isAdmin := contextHasRole(c, "admin")
	isProfessional := contextHasAnyRole(c, []string{"professionnel", "artisan"})

	if !isAdmin && !isProfessional {
		c.JSON(http.StatusForbidden, gin.H{"error": "Accès réservé aux administrateurs et professionnels"})
		return
	}

	var demandes []models.DemandeDepot

	query := config.DB.Model(&models.DemandeDepot{}).Order("created_at DESC")
	if !isAdmin {
		query = query.Where("statut = ? AND code_barcode <> ''", "validee")
	} else if statut := c.Query("statut"); statut != "" {
		query = query.Where("statut = ?", statut)
	}
	if siteID := c.Query("site_id"); siteID != "" {
		query = query.Joins("LEFT JOIN conteneurs ON conteneurs.id = demandes_depot.conteneur_id").
			Where("conteneurs.site_id = ?", siteID)
	}

	if err := query.Find(&demandes).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	c.JSON(http.StatusOK, demandes)
}

func ValiderDemandeDepot(c *gin.Context) {
	ensureConteneurBoxSchema()

	var demande models.DemandeDepot
	id := c.Param("id")
	adminID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.Preload("Utilisateur").First(&demande, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Demande introuvable"})
		return
	}

	if demande.Statut != "en_attente" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cette demande a déjà été traitée"})
		return
	}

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

		// Email de refus
		subject := "Information concernant votre demande de dépôt"
		mailBody := fmt.Sprintf(`
			<h2>Bonjour %s,</h2>
			<p>Votre demande de dépôt d'objet n'a pas pu être validée.</p>
			<p><strong>Motif :</strong> %s</p>
			<p><i>L'équipe UpcycleConnect</i></p>
		`, demande.Utilisateur.Prenom, body.Motif)
		go services.SendEmail(demande.Utilisateur.Email, subject, mailBody)

		createNotification(demande.UtilisateurID, "Demande de dépôt refusée", "Votre demande de dépôt a été refusée. Motif : "+body.Motif, "alerte")
		c.JSON(http.StatusOK, gin.H{"message": "Demande refusée"})
		return
	}

	codeBarcode := fmt.Sprintf("UPC-%d-%d", demande.ID, rand.Intn(999999))
	codeOuverture := fmt.Sprintf("%06d", rand.Intn(999999))
	expiration := now.Add(72 * time.Hour)
	boxID, conteneurID, ok := assignAvailableBox(c, demande)
	if !ok {
		return
	}

	if err := config.DB.Transaction(func(tx *gorm.DB) error {
		if boxID != nil {
			if err := tx.Model(&models.Box{}).
				Where("id = ?", *boxID).
				Update("statut", "reservee").Error; err != nil {
				return err
			}
		}

		return tx.Model(&demande).Updates(map[string]interface{}{
			"statut":                "validee",
			"decision_check":        body.Decision,
			"code_barcode":          codeBarcode,
			"code_ouverture":        codeOuverture,
			"code_ouverture_expire": expiration,
			"conteneur_id":          conteneurID,
			"box_id":                boxID,
			"validee_par":           adminID,
			"validee_le":            now,
		}).Error
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de valider la demande"})
		return
	}

	// Email de validation avec codes
	subject := "Votre demande de dépôt est validée ! Vos codes d'accès"
	mailBody := fmt.Sprintf(`
		<h2>Bonne nouvelle %s !</h2>
		<p>Votre demande de dépôt a été validée. Voici vos codes pour accéder au conteneur :</p>
		<div style="background: #f4f4f4; padding: 15px; border-radius: 5px; text-align: center;">
			<p>Code d'ouverture : <strong style="font-size: 20px;">%s</strong></p>
			<p>Code barre de l'objet : <strong>%s</strong></p>
		</div>
		<p><strong>Attention :</strong> Ces codes expirent le %s.</p>
		<p>Veuillez coller le code barre sur votre objet avant de le déposer.</p>
		<p><i>L'équipe UpcycleConnect</i></p>
	`, demande.Utilisateur.Prenom, codeOuverture, codeBarcode, expiration.Format("02/01/2006 à 15:04"))

	go services.SendEmail(demande.Utilisateur.Email, subject, mailBody)

	createNotification(demande.UtilisateurID, "Demande de dépôt validée", "Votre demande est validée. Code d'ouverture : "+codeOuverture+".", "succes")
	c.JSON(http.StatusOK, gin.H{
		"message":        "Demande validée",
		"code_barcode":   codeBarcode,
		"code_ouverture": codeOuverture,
		"expire_le":      expiration,
	})
}

func ScannerCodeBarcode(c *gin.Context) {
	ensureConteneurBoxSchema()

	if !contextHasAnyRole(c, []string{"admin", "professionnel", "artisan"}) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Scan réservé aux administrateurs et professionnels"})
		return
	}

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

	if err := config.DB.Transaction(func(tx *gorm.DB) error {
		if demande.BoxID != nil {
			if err := tx.Model(&models.Box{}).
				Where("id = ?", *demande.BoxID).
				Update("statut", "disponible").Error; err != nil {
				return err
			}
		}

		return tx.Model(&demande).Updates(map[string]interface{}{
			"statut":                 "recupere",
			"code_barcode_scanne_le": now,
			"date_recuperation":      now,
			"recupere_par":           proID,
		}).Error
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de confirmer la récupération"})
		return
	}

	createNotification(demande.UtilisateurID, "Objet récupéré", "Votre objet déposé a été marqué comme récupéré.", "succes")
	c.JSON(http.StatusOK, gin.H{"message": "Objet marqué comme récupéré"})
}

func ensureConteneurBoxSchema() {
	config.DB.Exec(`
		CREATE TABLE IF NOT EXISTS conteneur_boxes (
			id INT AUTO_INCREMENT PRIMARY KEY,
			conteneur_id INT NOT NULL,
			code VARCHAR(100) NOT NULL,
			statut ENUM('disponible','reservee','occupee','maintenance') NOT NULL DEFAULT 'disponible',
			actif BOOLEAN NOT NULL DEFAULT TRUE,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			UNIQUE KEY uq_conteneur_box_code (conteneur_id, code),
			FOREIGN KEY (conteneur_id) REFERENCES conteneurs(id)
		) ENGINE=InnoDB
	`)
	config.DB.Exec(`ALTER TABLE demandes_depot ADD COLUMN box_id INT NULL`)
	config.DB.Exec(`ALTER TABLE demandes_depot ADD CONSTRAINT fk_demandes_depot_box FOREIGN KEY (box_id) REFERENCES conteneur_boxes(id)`)
	ensureBoxesForExistingConteneurs()
}

func attachConteneurBoxes(conteneurs []models.Conteneur) {
	if len(conteneurs) == 0 {
		return
	}

	ids := make([]uint, 0, len(conteneurs))
	for _, conteneur := range conteneurs {
		ids = append(ids, conteneur.ID)
	}

	var boxes []models.Box
	if err := config.DB.Where("conteneur_id IN ?", ids).
		Order("code ASC").
		Find(&boxes).Error; err != nil {
		return
	}

	boxesByContainer := make(map[uint][]models.Box)
	for _, box := range boxes {
		boxesByContainer[box.ConteneurID] = append(boxesByContainer[box.ConteneurID], box)
	}

	for index := range conteneurs {
		currentBoxes := boxesByContainer[conteneurs[index].ID]
		conteneurs[index].Boxes = currentBoxes
		for _, box := range currentBoxes {
			if !box.Actif {
				continue
			}
			if box.Statut == "disponible" {
				conteneurs[index].BoxesDisponibles++
			} else {
				conteneurs[index].BoxesOccupees++
			}
		}
	}
}

func assignAvailableBox(c *gin.Context, demande models.DemandeDepot) (*uint, *uint, bool) {
	query := config.DB.Where("actif = ? AND statut = ?", true, "disponible")
	if demande.ConteneurID != nil {
		query = query.Where("conteneur_id = ?", *demande.ConteneurID)
	}
	if demande.BoxID != nil {
		query = query.Where("id = ?", *demande.BoxID)
	}

	var box models.Box
	if err := query.Order("id ASC").First(&box).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Aucune box disponible pour cette demande"})
		return nil, nil, false
	}

	boxID := box.ID
	conteneurID := box.ConteneurID
	return &boxID, &conteneurID, true
}

func getDefaultSiteID() uint {
	var result struct {
		ID uint
	}
	if err := config.DB.Table("sites").Select("id").Order("id ASC").Limit(1).Scan(&result).Error; err != nil {
		return 0
	}
	return result.ID
}

func generateConteneurCode() string {
	return fmt.Sprintf("CTR-%d-%06d", time.Now().Unix(), rand.Intn(999999))
}

func ensureBoxesForExistingConteneurs() {
	var conteneurs []models.Conteneur
	if err := config.DB.Find(&conteneurs).Error; err != nil {
		return
	}

	for _, conteneur := range conteneurs {
		var count int64
		if err := config.DB.Model(&models.Box{}).
			Where("conteneur_id = ?", conteneur.ID).
			Count(&count).Error; err != nil || count > 0 {
			continue
		}

		boxCount := 1
		if conteneur.CapaciteMax != nil && *conteneur.CapaciteMax > 0 {
			boxCount = *conteneur.CapaciteMax
		}
		if boxCount > 50 {
			boxCount = 50
		}

		for index := 1; index <= boxCount; index++ {
			box := models.Box{
				ConteneurID: conteneur.ID,
				Code:        fmt.Sprintf("%s-B%02d", conteneur.CodeUnique, index),
				Statut:      "disponible",
				Actif:       true,
			}
			config.DB.Create(&box)
		}
	}
}
