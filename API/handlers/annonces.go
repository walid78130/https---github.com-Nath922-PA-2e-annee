package handlers

import (
	"errors"
	"fmt"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	qrcode "github.com/skip2/go-qrcode"
	"gorm.io/gorm"

	"API/config"
	"API/models"
	"API/services"
)

var errTooManyAnnonceImages = errors.New("too many annonce images")

func GetAnnonces(c *gin.Context) {
	ensureAnnonceQRCodeSchema()

	var annonces []models.Annonce
	userID := c.MustGet("utilisateur_id").(uint)

	query := config.DB.
		Where("statut <> ?", "cloturee").
		Where("(statut = ? OR utilisateur_id = ?)", "validee", userID)

	if t := c.Query("type"); t != "" {
		query = query.Where("type = ?", t)
	}
	if s := c.Query("statut"); s != "" {
		if s == "cloturee" {
			c.JSON(http.StatusOK, []models.Annonce{})
			return
		}
		query = query.Where("statut = ?", s)
	}

	if err := query.Order("created_at DESC").Find(&annonces).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}
	attachAnnoncePhotos(annonces)

	c.JSON(http.StatusOK, annonces)
}

func GetAnnonce(c *gin.Context) {
	ensureAnnonceQRCodeSchema()

	var annonce models.Annonce
	id := c.Param("id")

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)
	if annonce.Statut == "cloturee" && !contextHasRole(c, "admin") {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}
	if annonce.Statut != "validee" && annonce.UtilisateurID != userID && !contextHasRole(c, "admin") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	config.DB.Model(&annonce).Update("nb_vues", annonce.NbVues+1)
	annonce.NbVues++
	annonces := []models.Annonce{annonce}
	attachAnnoncePhotos(annonces)
	annonce = annonces[0]

	c.JSON(http.StatusOK, annonce)
}

func CreateAnnonce(c *gin.Context) {
	ensureAnnonceQRCodeSchema()

	input, images, ok := readAnnonceRequest(c)
	if !ok {
		return
	}
	if !validateAnnonceImages(c, images) {
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)
	if !contextHasAnyRole(c, []string{"particulier", "professionnel", "artisan"}) {
		c.JSON(http.StatusForbidden, gin.H{"error": "La création d'annonce est réservée aux comptes particuliers et professionnels"})
		return
	}

	normalized, ok := normalizeAnnonceInput(c, input, userID)
	if !ok {
		return
	}

	now := time.Now()
	expiration := now.AddDate(0, 3, 0)
	var annonce models.Annonce
	if err := config.DB.Transaction(func(tx *gorm.DB) error {
		objet := models.Objet{
			ProprietaireID: userID,
			Nom:            normalized.Titre,
			Description:    normalized.Description,
			Quantite:       1,
			Statut:         "disponible",
		}
		if err := tx.Create(&objet).Error; err != nil {
			return err
		}

		annonce = models.Annonce{
			UtilisateurID:  userID,
			Titre:          normalized.Titre,
			Description:    normalized.Description,
			Type:           normalized.Type,
			PrixHT:         normalized.PrixHT,
			ObjetID:        &objet.ID,
			Statut:         "en_attente",
			DateExpiration: &expiration,
		}
		if err := tx.Create(&annonce).Error; err != nil {
			return err
		}

		return saveAnnonceImages(c, tx, objet.ID, images)
	}); err != nil {
		if errors.Is(err, errTooManyAnnonceImages) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Vous pouvez ajouter 5 images maximum"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'annonce"})
		return
	}
	if qrPath, err := generateAnnonceQRCode(annonce.ID); err == nil {
		config.DB.Model(&annonce).Update("qr_code_path", qrPath)
		annonce.QRCodePath = qrPath
		createGeneratedDocument(userID, "qr_code", "annonce", annonce.ID, fmt.Sprintf("QR code annonce #%d", annonce.ID), qrPath)
	}
	annonces := []models.Annonce{annonce}
	attachAnnoncePhotos(annonces)
	annonce = annonces[0]

	createNotification(userID, "Annonce envoyée", "Votre annonce \""+annonce.Titre+"\" est en attente de validation.", "info")
	notifyAdmins("Annonce à valider", "Une nouvelle annonce attend une décision : "+annonce.Titre, "alerte", userID)
	c.JSON(http.StatusCreated, annonce)
}

func UpdateAnnonce(c *gin.Context) {
	ensureAnnonceQRCodeSchema()

	var annonce models.Annonce
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)
	isAdmin := contextHasRole(c, "admin")

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	if isAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Le compte administrateur valide ou clôture les annonces mais ne les modifie pas"})
		return
	}

	if annonce.UtilisateurID != userID && !isAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}
	if annonce.Statut == "cloturee" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Une annonce clôturée ne peut plus être modifiée"})
		return
	}

	input, images, ok := readAnnonceRequest(c)
	if !ok {
		return
	}
	if !validateAnnonceImages(c, images) {
		return
	}

	normalized, ok := normalizeAnnonceInput(c, input, annonce.UtilisateurID)
	if !ok {
		return
	}

	updates := map[string]interface{}{
		"titre":       normalized.Titre,
		"description": normalized.Description,
		"type":        normalized.Type,
		"prix_ht":     normalized.PrixHT,
	}
	if !isAdmin && (annonce.Statut == "validee" || annonce.Statut == "refusee") {
		updates["statut"] = "en_attente"
		updates["motif_refus"] = ""
		updates["validee_par"] = nil
		updates["validee_le"] = nil
	}

	if err := config.DB.Transaction(func(tx *gorm.DB) error {
		if annonce.ObjetID == nil {
			objet := models.Objet{
				ProprietaireID: annonce.UtilisateurID,
				Nom:            normalized.Titre,
				Description:    normalized.Description,
				Quantite:       1,
				Statut:         "disponible",
			}
			if err := tx.Create(&objet).Error; err != nil {
				return err
			}
			updates["objet_id"] = objet.ID
			annonce.ObjetID = &objet.ID
		} else {
			if err := tx.Model(&models.Objet{}).
				Where("id = ? AND proprietaire_id = ?", *annonce.ObjetID, annonce.UtilisateurID).
				Updates(map[string]interface{}{
					"nom":         normalized.Titre,
					"description": normalized.Description,
				}).Error; err != nil {
				return err
			}
		}

		if err := tx.Model(&annonce).Updates(updates).Error; err != nil {
			return err
		}

		return saveAnnonceImages(c, tx, *annonce.ObjetID, images)
	}); err != nil {
		if errors.Is(err, errTooManyAnnonceImages) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Vous pouvez ajouter 5 images maximum"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de mettre à jour l'annonce"})
		return
	}
	config.DB.First(&annonce, id)
	annonces := []models.Annonce{annonce}
	attachAnnoncePhotos(annonces)
	annonce = annonces[0]

	c.JSON(http.StatusOK, annonce)
}

func DeleteAnnonce(c *gin.Context) {
	var annonce models.Annonce
	id := c.Param("id")
	userID := c.MustGet("utilisateur_id").(uint)
	isAdmin := contextHasRole(c, "admin")

	if err := config.DB.First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	if annonce.UtilisateurID != userID && !isAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Non autorisé"})
		return
	}

	if annonce.Statut == "cloturee" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Annonce déjà clôturée"})
		return
	}

	config.DB.Model(&annonce).Update("statut", "cloturee")
	createNotification(annonce.UtilisateurID, "Annonce clôturée", "Votre annonce \""+annonce.Titre+"\" a été clôturée.", "info")
	c.JSON(http.StatusOK, gin.H{"message": "Annonce clôturée"})
}

func ReserveAnnonce(c *gin.Context) {
	ensureAnnonceQRCodeSchema()
	ensurePaiementTypeSchema()

	userID := c.MustGet("utilisateur_id").(uint)
	var annonce models.Annonce
	if err := config.DB.Preload("Utilisateur").First(&annonce, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}

	if annonce.Statut != "validee" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cette annonce n'est pas disponible à la réservation"})
		return
	}
	if annonce.UtilisateurID == userID {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Vous ne pouvez pas réserver votre propre annonce"})
		return
	}

	prixHT := 0.0
	tauxTVA := 20.0
	if annonce.Type == "vente" {
		if annonce.PrixHT == nil || *annonce.PrixHT <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Prix de vente invalide pour cette annonce"})
			return
		}
		prixHT = *annonce.PrixHT
	}

	var existing struct {
		UtilisateurID uint
		CommandeID    uint
		PaiementID    uint
		Statut        string
	}
	config.DB.Table("lignes_commande AS lc").
		Select("c.utilisateur_id, c.id AS commande_id, p.id AS paiement_id, p.statut").
		Joins("JOIN commandes c ON c.id = lc.commande_id").
		Joins("JOIN paiements p ON p.commande_id = c.id").
		Where("lc.annonce_id = ? AND c.statut <> ? AND p.statut IN ?", annonce.ID, "annulee", []string{"en_attente", "echoue", "valide"}).
		Order("p.created_at DESC").
		Limit(1).
		Scan(&existing)
	if existing.PaiementID != 0 {
		if existing.UtilisateurID != userID {
			c.JSON(http.StatusConflict, gin.H{"error": "Cette annonce est déjà réservée par un autre utilisateur"})
			return
		}
		c.JSON(http.StatusOK, gin.H{
			"message":     "Réservation déjà en attente. Finalisez le paiement depuis vos paiements.",
			"commande_id": existing.CommandeID,
			"paiement_id": existing.PaiementID,
			"statut":      existing.Statut,
		})
		return
	}

	var commande models.Commande
	var paiement models.Paiement
	err := config.DB.Transaction(func(tx *gorm.DB) error {
		commande = models.Commande{
			UtilisateurID: userID,
			Statut:        "en_attente_paiement",
			MontantHT:     prixHT,
			TauxTVA:       tauxTVA,
		}
		if err := tx.Create(&commande).Error; err != nil {
			return err
		}

		annonceID := annonce.ID
		ligne := models.LigneCommande{
			CommandeID:     commande.ID,
			TypeArticle:    "annonce",
			AnnonceID:      &annonceID,
			Designation:    annonce.Titre,
			Quantite:       1,
			PrixUnitaireHT: prixHT,
			TauxTVA:        tauxTVA,
		}
		if err := tx.Create(&ligne).Error; err != nil {
			return err
		}

		commandeID := commande.ID
		paiement = models.Paiement{
			UtilisateurID: userID,
			CommandeID:    &commandeID,
			MontantHT:     prixHT,
			TauxTVA:       tauxTVA,
			Type:          "annonce",
			Statut:        "en_attente",
			Description:   fmt.Sprintf("Réservation annonce : %s", annonce.Titre),
		}
		if err := tx.Create(&paiement).Error; err != nil {
			return err
		}

		return tx.Model(&commande).Update("paiement_id", paiement.ID).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la réservation"})
		return
	}

	commandePath := fmt.Sprintf("/uploads/generated/commandes/commande-annonce-%d.pdf", commande.ID)
	_ = services.WriteSimplePDF(
		commandePath,
		"Bon de reservation annonce UpcycleConnect",
		[]string{
			fmt.Sprintf("Commande #%d", commande.ID),
			fmt.Sprintf("Annonce : %s", annonce.Titre),
			fmt.Sprintf("Type : %s", annonce.Type),
			fmt.Sprintf("Montant HT : %.2f EUR", prixHT),
			"Statut : en attente de paiement",
			fmt.Sprintf("Date : %s", time.Now().Format("02/01/2006 15:04")),
		},
	)
	createGeneratedDocument(userID, "autre", "commande", commande.ID, fmt.Sprintf("Bon de réservation annonce - %s", annonce.Titre), commandePath)

	createNotification(userID, "Réservation enregistrée", "Votre réservation pour \""+annonce.Titre+"\" est en attente de finalisation.", "info")
	createNotification(annonce.UtilisateurID, "Annonce réservée", "Votre annonce \""+annonce.Titre+"\" vient d'être réservée.", "info")
	notifyAdmins("Réservation annonce", "Une réservation a été créée pour l'annonce \""+annonce.Titre+"\".", "info", userID)
	c.JSON(http.StatusCreated, gin.H{
		"message":     "Réservation enregistrée. Finalisez le paiement pour confirmer.",
		"commande_id": commande.ID,
		"paiement_id": paiement.ID,
		"statut":      commande.Statut,
	})
}

func ValiderAnnonce(c *gin.Context) {
	ensureAnnonceQRCodeSchema()

	var annonce models.Annonce
	id := c.Param("id")
	adminID := c.MustGet("utilisateur_id").(uint)

	if err := config.DB.Preload("Utilisateur").First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}
	if annonce.Statut == "cloturee" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Une annonce clôturée ne peut pas être validée"})
		return
	}

	config.DB.Model(&annonce).Updates(map[string]interface{}{
		"statut":      "validee",
		"validee_par": adminID,
		"validee_le":  config.DB.NowFunc(),
	})
	if strings.TrimSpace(annonce.QRCodePath) == "" {
		if qrPath, err := generateAnnonceQRCode(annonce.ID); err == nil {
			config.DB.Model(&annonce).Update("qr_code_path", qrPath)
			createGeneratedDocument(annonce.UtilisateurID, "qr_code", "annonce", annonce.ID, fmt.Sprintf("QR code annonce #%d", annonce.ID), qrPath)
		}
	}

	subject := "Votre annonce a été validée !"
	body := fmt.Sprintf(`
		<h2>Félicitations %s !</h2>
		<p>Votre annonce "<strong>%s</strong>" a été validée par notre équipe et est maintenant visible par tous.</p>
		<p>Merci de contribuer à l'économie circulaire !</p>
		<p><i>L'équipe UpcycleConnect</i></p>
	`, annonce.Utilisateur.Prenom, annonce.Titre)

	go services.SendEmail(annonce.Utilisateur.Email, subject, body)

	createNotification(annonce.UtilisateurID, "Annonce validée", "Votre annonce \""+annonce.Titre+"\" est maintenant visible côté client.", "succes")
	c.JSON(http.StatusOK, gin.H{"message": "Annonce validée"})
}

func RefuserAnnonce(c *gin.Context) {
	var annonce models.Annonce
	id := c.Param("id")
	var input struct {
		MotifRefus string `json:"motif_refus" binding:"required"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Preload("Utilisateur").First(&annonce, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Annonce introuvable"})
		return
	}
	if annonce.Statut == "cloturee" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Une annonce clôturée ne peut pas être refusée"})
		return
	}

	config.DB.Model(&annonce).Updates(map[string]interface{}{
		"statut":      "refusee",
		"motif_refus": input.MotifRefus,
	})

	subject := "Information concernant votre annonce"
	body := fmt.Sprintf(`
		<h2>Bonjour %s,</h2>
		<p>Nous avons examiné votre annonce "<strong>%s</strong>".</p>
		<p>Malheureusement, celle-ci n'a pas pu être validée pour le motif suivant :</p>
		<p style="color: red; font-weight: bold;">%s</p>
		<p>Vous pouvez modifier votre annonce pour qu'elle respecte nos conditions et nous la soumettre à nouveau.</p>
		<p><i>L'équipe UpcycleConnect</i></p>
	`, annonce.Utilisateur.Prenom, annonce.Titre, input.MotifRefus)

	go services.SendEmail(annonce.Utilisateur.Email, subject, body)

	createNotification(annonce.UtilisateurID, "Annonce refusée", "Votre annonce \""+annonce.Titre+"\" a été refusée. Motif : "+input.MotifRefus, "alerte")
	c.JSON(http.StatusOK, gin.H{"message": "Annonce refusée"})
}

func AdminGetAllAnnonces(c *gin.Context) {
	ensureAnnonceQRCodeSchema()

	var annonces []models.Annonce
	query := config.DB.Order("created_at DESC")

	if s := c.Query("statut"); s != "" {
		query = query.Where("statut = ?", s)
	}
	if t := c.Query("type"); t != "" {
		query = query.Where("type = ?", t)
	}

	if err := query.Find(&annonces).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}
	attachAnnoncePhotos(annonces)

	c.JSON(http.StatusOK, annonces)
}

func confirmPaidAnnonceReservation(tx *gorm.DB, paiement models.Paiement) error {
	if paiement.CommandeID == nil || paiement.Type != "annonce" {
		return nil
	}

	var ligne models.LigneCommande
	if err := tx.Where("commande_id = ? AND type_article = ?", *paiement.CommandeID, "annonce").
		First(&ligne).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil
		}
		return err
	}
	if ligne.AnnonceID == nil {
		return nil
	}

	var annonce models.Annonce
	if err := tx.First(&annonce, *ligne.AnnonceID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil
		}
		return err
	}

	if err := tx.Model(&annonce).Update("statut", "cloturee").Error; err != nil {
		return err
	}

	createNotification(annonce.UtilisateurID, "Réservation confirmée", "La réservation de votre annonce \""+annonce.Titre+"\" est confirmée.", "succes")
	notifyAdmins("Réservation annonce confirmée", "Le paiement a confirmé la réservation de l'annonce \""+annonce.Titre+"\".", "info", paiement.UtilisateurID)
	return nil
}

func ensureAnnonceQRCodeSchema() {
	if !dbColumnExists("annonces", "qr_code_path") {
		config.DB.Exec("ALTER TABLE annonces ADD COLUMN qr_code_path VARCHAR(255) NULL AFTER motif_refus")
	}
}

func generateAnnonceQRCode(annonceID uint) (string, error) {
	frontendURL := strings.TrimRight(os.Getenv("FRONTEND_URL"), "/")
	if frontendURL == "" {
		frontendURL = "http://127.0.0.1:5173"
	}
	target := fmt.Sprintf("%s/annonces?annonce_id=%d", frontendURL, annonceID)
	path := fmt.Sprintf("/uploads/generated/qrcodes/annonce-%d.png", annonceID)
	fullPath := "." + path
	if err := os.MkdirAll(filepath.Dir(fullPath), 0o755); err != nil {
		return "", err
	}
	if err := qrcode.WriteFile(target, qrcode.Medium, 256, fullPath); err != nil {
		return "", err
	}
	return path, nil
}

func normalizeAnnonceInput(c *gin.Context, input models.AnnonceInput, userID uint) (models.AnnonceInput, bool) {
	normalized := models.AnnonceInput{
		Titre:       strings.TrimSpace(input.Titre),
		Description: strings.TrimSpace(input.Description),
		Type:        strings.TrimSpace(input.Type),
		PrixHT:      input.PrixHT,
	}

	if normalized.Titre == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le titre est obligatoire"})
		return normalized, false
	}

	if normalized.Type != "don" && normalized.Type != "vente" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le type doit être don ou vente"})
		return normalized, false
	}

	if normalized.Type == "vente" {
		if normalized.PrixHT == nil || *normalized.PrixHT <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Le prix HT est obligatoire pour une vente et doit être supérieur à 0"})
			return normalized, false
		}
	} else {
		normalized.PrixHT = nil
	}

	return normalized, true
}

func readAnnonceRequest(c *gin.Context) (models.AnnonceInput, []*multipart.FileHeader, bool) {
	if strings.HasPrefix(c.GetHeader("Content-Type"), "multipart/form-data") {
		var input models.AnnonceInput
		input.Titre = c.PostForm("titre")
		input.Description = c.PostForm("description")
		input.Type = c.PostForm("type")

		if rawPrix := strings.TrimSpace(c.PostForm("prix_ht")); rawPrix != "" {
			prix, err := strconv.ParseFloat(rawPrix, 64)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Le prix HT doit être un nombre valide"})
				return input, nil, false
			}
			input.PrixHT = &prix
		}

		form, err := c.MultipartForm()
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Formulaire multipart invalide"})
			return input, nil, false
		}
		return input, form.File["images"], true
	}

	var input models.AnnonceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return input, nil, false
	}
	return input, nil, true
}

func saveAnnonceImages(c *gin.Context, tx *gorm.DB, objetID uint, images []*multipart.FileHeader) error {
	if len(images) == 0 {
		return nil
	}

	uploadDir := filepath.Join("uploads", "annonces")
	if err := os.MkdirAll(uploadDir, 0755); err != nil {
		return err
	}

	var existingCount int64
	if err := tx.Model(&models.PhotoObjet{}).Where("objet_id = ?", objetID).Count(&existingCount).Error; err != nil {
		return err
	}
	if existingCount+int64(len(images)) > 5 {
		return errTooManyAnnonceImages
	}

	for index, image := range images {
		extension := strings.ToLower(filepath.Ext(image.Filename))
		filename := fmt.Sprintf("annonce-%d-%d-%d%s", objetID, time.Now().UnixNano(), index, extension)
		destination := filepath.Join(uploadDir, filename)
		if err := c.SaveUploadedFile(image, destination); err != nil {
			return err
		}

		photo := models.PhotoObjet{
			ObjetID:    objetID,
			Chemin:     "/" + filepath.ToSlash(destination),
			Principale: existingCount == 0 && index == 0,
		}
		if err := tx.Create(&photo).Error; err != nil {
			return err
		}
	}

	return nil
}

func validateAnnonceImages(c *gin.Context, images []*multipart.FileHeader) bool {
	if len(images) > 5 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Vous pouvez ajouter 5 images maximum"})
		return false
	}

	for _, image := range images {
		if image.Size > 5*1024*1024 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Chaque image doit faire 5 Mo maximum"})
			return false
		}

		if !allowedImageExtension(strings.ToLower(filepath.Ext(image.Filename))) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Formats acceptés : JPG, PNG, WebP ou GIF"})
			return false
		}
	}

	return true
}

func allowedImageExtension(extension string) bool {
	switch extension {
	case ".jpg", ".jpeg", ".png", ".webp", ".gif":
		return true
	default:
		return false
	}
}

func attachAnnoncePhotos(annonces []models.Annonce) {
	objetIDs := make([]uint, 0, len(annonces))
	for _, annonce := range annonces {
		if annonce.ObjetID != nil {
			objetIDs = append(objetIDs, *annonce.ObjetID)
		}
	}
	if len(objetIDs) == 0 {
		return
	}

	var photos []models.PhotoObjet
	if err := config.DB.Where("objet_id IN ?", objetIDs).
		Order("principale DESC, created_at ASC").
		Find(&photos).Error; err != nil {
		return
	}

	photosByObjet := make(map[uint][]models.PhotoObjet)
	for _, photo := range photos {
		photosByObjet[photo.ObjetID] = append(photosByObjet[photo.ObjetID], photo)
	}

	for index := range annonces {
		if annonces[index].ObjetID != nil {
			annonces[index].Photos = photosByObjet[*annonces[index].ObjetID]
		}
	}
}

func contextHasRole(c *gin.Context, role string) bool {
	rolesValue, exists := c.Get("roles")
	if !exists {
		return false
	}

	roles, ok := rolesValue.([]string)
	if !ok {
		return false
	}

	for _, current := range roles {
		if current == role {
			return true
		}
	}

	return false
}

func contextHasAnyRole(c *gin.Context, allowedRoles []string) bool {
	for _, role := range allowedRoles {
		if contextHasRole(c, role) {
			return true
		}
	}

	return false
}
