package handlers

import (
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stripe/stripe-go/v82"
	checkoutsession "github.com/stripe/stripe-go/v82/checkout/session"
	"github.com/stripe/stripe-go/v82/webhook"
	"gorm.io/gorm"

	"API/config"
	"API/models"
	"API/services"
)

func GetCatalogueServices(c *gin.Context) {
	ensureCatalogueProviderSchema()
	ensureDefaultCatalogueServices()

	var services []models.CatalogueService
	userID := c.MustGet("utilisateur_id").(uint)
	query := config.DB.Preload("Fournisseur").Order("created_at DESC")
	if !contextHasRole(c, "admin") {
		if contextHasAnyRole(c, []string{"professionnel", "artisan"}) {
			query = query.Where("actif = ? OR fournisseur_id = ?", true, userID)
		} else {
			query = query.Where("actif = ?", true)
		}
	}
	if serviceType := c.Query("type"); serviceType != "" {
		query = query.Where("type = ?", serviceType)
	}

	if err := query.Find(&services).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger le catalogue"})
		return
	}

	c.JSON(http.StatusOK, services)
}

func ensureCatalogueProviderSchema() {
	if !dbColumnExists("catalogue_services", "fournisseur_id") {
		config.DB.Exec("ALTER TABLE catalogue_services ADD COLUMN fournisseur_id INT NULL AFTER id")
	}
}

func CreateCatalogueService(c *gin.Context) {
	ensureCatalogueProviderSchema()

	userID := c.MustGet("utilisateur_id").(uint)
	isAdmin := contextHasRole(c, "admin")
	isProfessional := contextHasAnyRole(c, []string{"professionnel", "artisan"})
	if !isAdmin && !isProfessional {
		c.JSON(http.StatusForbidden, gin.H{"error": "La création d'offre catalogue est réservée aux professionnels et administrateurs"})
		return
	}

	var input models.CatalogueServiceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	nom := strings.TrimSpace(input.Nom)
	if nom == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le nom de l'offre est obligatoire"})
		return
	}

	tauxTVA := 20.0
	if input.TauxTVA != nil {
		tauxTVA = *input.TauxTVA
	}
	actif := true
	if input.Actif != nil {
		actif = *input.Actif
	}
	if !isAdmin {
		actif = false
	}

	var fournisseurID *uint
	if isProfessional {
		fournisseurID = &userID
	}

	service := models.CatalogueService{
		FournisseurID: fournisseurID,
		Nom:           nom,
		Description:   strings.TrimSpace(input.Description),
		Type:          input.Type,
		PrixHT:        input.PrixHT,
		TauxTVA:       tauxTVA,
		Actif:         actif,
	}

	if err := config.DB.Create(&service).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'ajouter l'offre"})
		return
	}

	if !isAdmin {
		notifyAdmins("Offre catalogue à valider", "Un professionnel propose une nouvelle offre : "+service.Nom, "alerte", userID)
		createNotification(userID, "Offre envoyée", "Votre offre \""+service.Nom+"\" est en attente de validation admin.", "info")
	}

	c.JSON(http.StatusCreated, service)
}

func ToggleCatalogueService(c *gin.Context) {
	ensureCatalogueProviderSchema()

	var service models.CatalogueService
	if err := config.DB.First(&service, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Offre introuvable"})
		return
	}

	if err := config.DB.Model(&service).Update("actif", !service.Actif).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de modifier l'offre"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Statut de l'offre mis à jour"})
}

func DeleteCatalogueService(c *gin.Context) {
	ensureCatalogueProviderSchema()

	var service models.CatalogueService
	if err := config.DB.First(&service, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Offre introuvable"})
		return
	}

	if err := config.DB.Delete(&service).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de supprimer l'offre"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Offre supprimée"})
}

func ReserveCatalogueService(c *gin.Context) {
	ensureCatalogueProviderSchema()
	ensurePaiementTypeSchema()

	userID := c.MustGet("utilisateur_id").(uint)
	id := c.Param("id")

	var service models.CatalogueService
	if err := config.DB.Where("id = ?", id).First(&service).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Offre introuvable"})
		return
	}
	if !service.Actif {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cette offre du catalogue n'est plus disponible"})
		return
	}

	prixHT := 0.0
	if service.PrixHT != nil {
		prixHT = *service.PrixHT
	}

	var commande models.Commande
	var paiement models.Paiement
	err := config.DB.Transaction(func(tx *gorm.DB) error {
		commande = models.Commande{
			UtilisateurID: userID,
			Statut:        "en_attente_paiement",
			MontantHT:     prixHT,
			TauxTVA:       service.TauxTVA,
		}
		if err := tx.Create(&commande).Error; err != nil {
			return err
		}

		serviceID := service.ID
		ligne := models.LigneCommande{
			CommandeID:     commande.ID,
			TypeArticle:    "service",
			ServiceID:      &serviceID,
			Designation:    service.Nom,
			Quantite:       1,
			PrixUnitaireHT: prixHT,
			TauxTVA:        service.TauxTVA,
		}
		if err := tx.Create(&ligne).Error; err != nil {
			return err
		}

		commandeID := commande.ID
		paiement = models.Paiement{
			UtilisateurID:  userID,
			OrganisationID: service.FournisseurID,
			CommandeID:     &commandeID,
			MontantHT:      prixHT,
			TauxTVA:        service.TauxTVA,
			Type:           "service",
			Statut:         "en_attente",
			Description:    fmt.Sprintf("Reservation catalogue : %s", service.Nom),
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

	createNotification(userID, "Réservation enregistrée", "Votre réservation catalogue \""+service.Nom+"\" est en attente de paiement.", "succes")
	notifyAdmins("Réservation catalogue", "Une nouvelle réservation a été créée pour \""+service.Nom+"\".", "info", userID)
	commandePath := fmt.Sprintf("/uploads/generated/commandes/commande-%d.pdf", commande.ID)
	_ = services.WriteSimplePDF(
		commandePath,
		"Bon de reservation UpcycleConnect",
		[]string{
			fmt.Sprintf("Commande #%d", commande.ID),
			fmt.Sprintf("Service : %s", service.Nom),
			fmt.Sprintf("Montant HT : %.2f EUR", prixHT),
			fmt.Sprintf("TVA : %.2f %%", service.TauxTVA),
			"Statut : en attente de paiement",
			fmt.Sprintf("Date : %s", time.Now().Format("02/01/2006 15:04")),
		},
	)
	createGeneratedDocument(userID, "autre", "commande", commande.ID, fmt.Sprintf("Bon de réservation - %s", service.Nom), commandePath)
	c.JSON(http.StatusCreated, gin.H{
		"message":     "Réservation enregistrée. Paiement en attente.",
		"commande_id": commande.ID,
		"paiement_id": paiement.ID,
		"statut":      commande.Statut,
	})
}

func ensurePaiementTypeSchema() {
	config.DB.Exec(`
		ALTER TABLE paiements
		MODIFY type ENUM('abonnement','commande','commission','publicite','service','evenement','annonce') NOT NULL
	`)
}

type paiementSummary struct {
	ID            uint      `json:"id"`
	UtilisateurID uint      `json:"utilisateur_id"`
	Utilisateur   string    `json:"utilisateur"`
	CommandeID    *uint     `json:"commande_id"`
	MontantHT     float64   `json:"montant_ht"`
	TauxTVA       float64   `json:"taux_tva"`
	MontantTTC    float64   `json:"montant_ttc"`
	Type          string    `json:"type"`
	Statut        string    `json:"statut"`
	Description   string    `json:"description"`
	CreatedAt     time.Time `json:"created_at"`
}

type contratSummary struct {
	ID        uint      `json:"id"`
	Type      string    `json:"type"`
	Titre     string    `json:"titre"`
	MontantHT *float64  `json:"montant_ht"`
	Statut    string    `json:"statut"`
	CreatedAt time.Time `json:"created_at"`
}

type publiciteSummary struct {
	ID            uint      `json:"id"`
	Titre         string    `json:"titre"`
	Type          string    `json:"type"`
	Statut        string    `json:"statut"`
	BudgetMensuel *float64  `json:"budget_mensuel"`
	CreatedAt     time.Time `json:"created_at"`
}

type proReceivableSummary struct {
	PaiementID     uint      `json:"paiement_id"`
	ServiceID      uint      `json:"service_id"`
	Service        string    `json:"service"`
	Client         string    `json:"client"`
	MontantTTC     float64   `json:"montant_ttc"`
	CommissionRate float64   `json:"commission_rate"`
	MontantDu      float64   `json:"montant_du"`
	Statut         string    `json:"statut"`
	CreatedAt      time.Time `json:"created_at"`
}

func GetBusinessSummary(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	paiements := loadPaiementSummaries(userID, false, true, 20)

	contrats := []contratSummary{}
	config.DB.Table("contrats").
		Select("id, type, titre, montant_ht, statut, created_at").
		Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Limit(10).
		Scan(&contrats)

	publicites := []publiciteSummary{}
	config.DB.Table("publicites").
		Select("id, titre, type, statut, budget_mensuel, created_at").
		Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Limit(10).
		Scan(&publicites)

	documents := []models.Document{}
	config.DB.Where("utilisateur_id = ?", userID).
		Order("created_at DESC").
		Limit(10).
		Find(&documents)

	revenusDus := loadProReceivables(userID)

	c.JSON(http.StatusOK, gin.H{
		"abonnement":  "Premium",
		"commission":  "7%",
		"paiements":   paiements,
		"contrats":    contrats,
		"publicites":  publicites,
		"documents":   documents,
		"revenus_dus": revenusDus,
	})
}

func loadProReceivables(userID uint) []proReceivableSummary {
	ensureCatalogueProviderSchema()

	rows := []proReceivableSummary{}
	config.DB.Table("paiements AS p").
		Select(`
			p.id AS paiement_id,
			cs.id AS service_id,
			cs.nom AS service,
			TRIM(CONCAT(COALESCE(u.prenom, ''), ' ', COALESCE(u.nom, ''))) AS client,
			ROUND(p.montant_ht * (1 + p.taux_tva / 100), 2) AS montant_ttc,
			7.00 AS commission_rate,
			ROUND((p.montant_ht * (1 + p.taux_tva / 100)) * 0.93, 2) AS montant_du,
			p.statut,
			p.created_at
		`).
		Joins("JOIN commandes c ON c.id = p.commande_id").
		Joins("JOIN lignes_commande lc ON lc.commande_id = c.id AND lc.type_article = 'service'").
		Joins("JOIN catalogue_services cs ON cs.id = lc.service_id").
		Joins("LEFT JOIN utilisateurs u ON u.id = p.utilisateur_id").
		Where("cs.fournisseur_id = ?", userID).
		Where("p.statut = ?", "valide").
		Order("p.created_at DESC").
		Limit(50).
		Scan(&rows)
	return rows
}

func GetPaiements(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)
	isAdmin := contextHasRole(c, "admin")
	c.JSON(http.StatusOK, loadPaiementSummaries(userID, isAdmin, isAdmin, 100))
}

func loadPaiementSummaries(userID uint, includeAll bool, includeClosed bool, limit int) []paiementSummary {
	paiements := []paiementSummary{}
	query := config.DB.Table("paiements AS p").
		Select(`
			p.id,
			p.utilisateur_id,
			TRIM(CONCAT(COALESCE(u.prenom, ''), ' ', COALESCE(u.nom, ''))) AS utilisateur,
			p.commande_id,
			p.montant_ht,
			p.taux_tva,
			ROUND(p.montant_ht * (1 + p.taux_tva / 100), 2) AS montant_ttc,
			p.type,
			p.statut,
			p.description,
			p.created_at
		`).
		Joins("LEFT JOIN utilisateurs u ON u.id = p.utilisateur_id").
		Where("p.statut <> ?", "annule").
		Order("p.created_at DESC")

	if !includeAll {
		query = query.Where("p.utilisateur_id = ?", userID)
	}
	if !includeClosed {
		query = query.Where("p.statut IN ?", []string{"en_attente", "echoue"})
	}
	if limit > 0 {
		query = query.Limit(limit)
	}

	query.Scan(&paiements)
	return paiements
}

func CreateStripeCheckoutSession(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	if strings.TrimSpace(os.Getenv("STRIPE_SECRET_KEY")) == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Stripe n'est pas configuré. Ajoutez STRIPE_SECRET_KEY dans API/.env"})
		return
	}

	var paiement models.Paiement
	query := config.DB.Preload("Utilisateur").Where("id = ?", c.Param("id"))
	if !contextHasRole(c, "admin") {
		query = query.Where("utilisateur_id = ?", userID)
	}
	if err := query.First(&paiement).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Paiement introuvable"})
		return
	}

	switch paiement.Statut {
	case "valide":
		c.JSON(http.StatusBadRequest, gin.H{"error": "Paiement déjà validé"})
		return
	case "annule":
		c.JSON(http.StatusBadRequest, gin.H{"error": "Paiement annulé. Créez une nouvelle réservation pour payer."})
		return
	case "rembourse":
		c.JSON(http.StatusBadRequest, gin.H{"error": "Paiement déjà remboursé"})
		return
	}

	amountCents := paymentAmountCents(paiement)
	if amountCents <= 0 {
		if err := fulfillPaidPayment(paiement.ID, "gratuit", "", "gratuit"); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de finaliser le paiement gratuit"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "Aucun paiement requis. Réservation confirmée."})
		return
	}

	stripe.Key = os.Getenv("STRIPE_SECRET_KEY")
	frontendURL := strings.TrimRight(os.Getenv("FRONTEND_URL"), "/")
	if frontendURL == "" {
		frontendURL = "http://127.0.0.1:5173"
	}
	paymentID := strconv.FormatUint(uint64(paiement.ID), 10)
	userIDString := strconv.FormatUint(uint64(paiement.UtilisateurID), 10)
	description := strings.TrimSpace(paiement.Description)
	if description == "" {
		description = fmt.Sprintf("Paiement UpcycleConnect #%d", paiement.ID)
	}

	params := &stripe.CheckoutSessionParams{
		Mode:              stripe.String(string(stripe.CheckoutSessionModePayment)),
		ClientReferenceID: stripe.String(paymentID),
		SuccessURL:        stripe.String(frontendURL + "/paiements?stripe=success&paiement_id=" + paymentID + "&session_id={CHECKOUT_SESSION_ID}"),
		CancelURL:         stripe.String(frontendURL + "/paiements?stripe=cancel&paiement_id=" + paymentID),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{
				Quantity: stripe.Int64(1),
				PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
					Currency:   stripe.String(string(stripe.CurrencyEUR)),
					UnitAmount: stripe.Int64(amountCents),
					ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{
						Name:        stripe.String(description),
						Description: stripe.String("UpcycleConnect"),
					},
				},
			},
		},
		Metadata: map[string]string{
			"paiement_id": paymentID,
			"user_id":     userIDString,
		},
		PaymentIntentData: &stripe.CheckoutSessionPaymentIntentDataParams{
			Metadata: map[string]string{
				"paiement_id": paymentID,
				"user_id":     userIDString,
			},
		},
	}

	if strings.TrimSpace(paiement.Utilisateur.StripeCustomerID) != "" {
		params.Customer = stripe.String(paiement.Utilisateur.StripeCustomerID)
	} else if strings.TrimSpace(paiement.Utilisateur.Email) != "" {
		params.CustomerEmail = stripe.String(paiement.Utilisateur.Email)
		params.CustomerCreation = stripe.String(string(stripe.CheckoutSessionCustomerCreationAlways))
	}

	session, err := checkoutsession.New(params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la session Stripe"})
		return
	}

	config.DB.Model(&paiement).Updates(map[string]interface{}{
		"stripe_payment_id": session.ID,
		"methode_paiement":  "stripe_checkout",
	})

	c.JSON(http.StatusOK, gin.H{
		"message":      "Session Stripe créée",
		"checkout_url": session.URL,
		"session_id":   session.ID,
	})
}

func CreateStripeCheckoutGroupSession(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	if strings.TrimSpace(os.Getenv("STRIPE_SECRET_KEY")) == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Stripe n'est pas configuré. Ajoutez STRIPE_SECRET_KEY dans API/.env"})
		return
	}

	var input struct {
		PaiementIDs []uint `json:"paiement_ids" binding:"required,min=1"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Sélection de paiements invalide"})
		return
	}

	ids := uniquePaymentIDs(input.PaiementIDs)
	if len(ids) < 2 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Sélectionnez au moins deux paiements pour un paiement groupé"})
		return
	}
	if len(ids) > 50 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Le paiement groupé est limité à 50 lignes"})
		return
	}

	var paiements []models.Paiement
	query := config.DB.Preload("Utilisateur").Where("id IN ?", ids)
	if !contextHasRole(c, "admin") {
		query = query.Where("utilisateur_id = ?", userID)
	}
	if err := query.Order("created_at ASC").Find(&paiements).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les paiements"})
		return
	}
	if len(paiements) != len(ids) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Un ou plusieurs paiements sont introuvables"})
		return
	}

	firstUserID := paiements[0].UtilisateurID
	for _, paiement := range paiements {
		if paiement.UtilisateurID != firstUserID {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Un paiement groupé doit concerner un seul compte client"})
			return
		}
		if paiement.Statut != "en_attente" && paiement.Statut != "echoue" {
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Le paiement #%d n'est pas groupable", paiement.ID)})
			return
		}
		if paymentAmountCents(paiement) <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Le paiement #%d ne nécessite pas de paiement Stripe", paiement.ID)})
			return
		}
	}

	lineItems := make([]*stripe.CheckoutSessionLineItemParams, 0, len(paiements))
	for _, paiement := range paiements {
		description := strings.TrimSpace(paiement.Description)
		if description == "" {
			description = fmt.Sprintf("Paiement UpcycleConnect #%d", paiement.ID)
		}
		lineItems = append(lineItems, &stripe.CheckoutSessionLineItemParams{
			Quantity: stripe.Int64(1),
			PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
				Currency:   stripe.String(string(stripe.CurrencyEUR)),
				UnitAmount: stripe.Int64(paymentAmountCents(paiement)),
				ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{
					Name:        stripe.String(description),
					Description: stripe.String(fmt.Sprintf("PAY-%d", paiement.ID)),
				},
			},
		})
	}

	paymentIDs := paymentIDsToString(ids)
	stripe.Key = os.Getenv("STRIPE_SECRET_KEY")
	frontendURL := strings.TrimRight(os.Getenv("FRONTEND_URL"), "/")
	if frontendURL == "" {
		frontendURL = "http://127.0.0.1:5173"
	}

	params := &stripe.CheckoutSessionParams{
		Mode:              stripe.String(string(stripe.CheckoutSessionModePayment)),
		ClientReferenceID: stripe.String(paymentIDs),
		SuccessURL:        stripe.String(frontendURL + "/paiements?stripe=success&group=1&session_id={CHECKOUT_SESSION_ID}"),
		CancelURL:         stripe.String(frontendURL + "/paiements?stripe=cancel&group=1"),
		LineItems:         lineItems,
		Metadata: map[string]string{
			"paiement_ids": paymentIDs,
			"user_id":      strconv.FormatUint(uint64(firstUserID), 10),
		},
		PaymentIntentData: &stripe.CheckoutSessionPaymentIntentDataParams{
			Metadata: map[string]string{
				"paiement_ids": paymentIDs,
				"user_id":      strconv.FormatUint(uint64(firstUserID), 10),
			},
		},
	}

	if strings.TrimSpace(paiements[0].Utilisateur.StripeCustomerID) != "" {
		params.Customer = stripe.String(paiements[0].Utilisateur.StripeCustomerID)
	} else if strings.TrimSpace(paiements[0].Utilisateur.Email) != "" {
		params.CustomerEmail = stripe.String(paiements[0].Utilisateur.Email)
		params.CustomerCreation = stripe.String(string(stripe.CheckoutSessionCustomerCreationAlways))
	}

	session, err := checkoutsession.New(params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la session Stripe groupée"})
		return
	}

	config.DB.Model(&models.Paiement{}).
		Where("id IN ?", ids).
		Updates(map[string]interface{}{
			"stripe_payment_id": session.ID,
			"methode_paiement":  "stripe_checkout_groupe",
		})

	c.JSON(http.StatusOK, gin.H{
		"message":      "Session Stripe groupée créée",
		"checkout_url": session.URL,
		"session_id":   session.ID,
	})
}

func CancelPaiement(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	var paiement models.Paiement
	query := config.DB.Where("id = ?", c.Param("id"))
	if !contextHasRole(c, "admin") {
		query = query.Where("utilisateur_id = ?", userID)
	}
	if err := query.First(&paiement).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Paiement introuvable"})
		return
	}

	switch paiement.Statut {
	case "valide":
		c.JSON(http.StatusBadRequest, gin.H{"error": "Impossible d'annuler un paiement déjà validé"})
		return
	case "rembourse":
		c.JSON(http.StatusBadRequest, gin.H{"error": "Impossible d'annuler un paiement déjà remboursé"})
		return
	case "annule":
		c.JSON(http.StatusOK, gin.H{"message": "Paiement déjà annulé"})
		return
	}

	if err := expireStripeCheckoutSessionIfOpen(paiement); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Impossible d'annuler la session Stripe liée à ce paiement"})
		return
	}

	err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&paiement).Updates(map[string]interface{}{
			"statut":           "annule",
			"methode_paiement": "annulation_utilisateur",
		}).Error; err != nil {
			return err
		}

		if paiement.CommandeID != nil {
			if err := tx.Model(&models.Commande{}).
				Where("id = ? AND statut NOT IN ?", *paiement.CommandeID, []string{"payee", "remboursee"}).
				Update("statut", "annulee").Error; err != nil {
				return err
			}
			if err := cancelPendingEventRegistration(tx, paiement); err != nil {
				return err
			}
		}

		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'annuler le paiement"})
		return
	}

	createNotification(paiement.UtilisateurID, "Paiement annulé", "Votre paiement en attente a été annulé.", "info")
	c.JSON(http.StatusOK, gin.H{"message": "Paiement annulé"})
}

func cancelPendingEventRegistration(tx *gorm.DB, paiement models.Paiement) error {
	if paiement.CommandeID == nil || paiement.Type != "evenement" {
		return nil
	}

	var ligne models.LigneCommande
	if err := tx.Where("commande_id = ? AND type_article = ?", *paiement.CommandeID, "evenement").
		First(&ligne).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil
		}
		return err
	}

	return tx.Model(&models.InscriptionEvenement{}).
		Where("ligne_commande_id = ? AND statut = ?", ligne.ID, "en_attente_paiement").
		Update("statut", "annule").Error
}

func expireStripeCheckoutSessionIfOpen(paiement models.Paiement) error {
	sessionID := strings.TrimSpace(paiement.StripePaymentID)
	if sessionID == "" || !strings.HasPrefix(sessionID, "cs_") || strings.TrimSpace(os.Getenv("STRIPE_SECRET_KEY")) == "" {
		return nil
	}

	stripe.Key = os.Getenv("STRIPE_SECRET_KEY")
	session, err := checkoutsession.Get(sessionID, nil)
	if err != nil {
		return err
	}

	if session.PaymentStatus == stripe.CheckoutSessionPaymentStatusPaid {
		return fmt.Errorf("session deja payee")
	}

	if session.Status == stripe.CheckoutSessionStatusOpen {
		_, err = checkoutsession.Expire(sessionID, nil)
		return err
	}

	return nil
}

func StripeWebhook(c *gin.Context) {
	payload, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Payload Stripe illisible"})
		return
	}

	endpointSecret := strings.TrimSpace(os.Getenv("STRIPE_WEBHOOK_SECRET"))
	var event stripe.Event
	if endpointSecret != "" {
		event, err = webhook.ConstructEvent(payload, c.GetHeader("Stripe-Signature"), endpointSecret)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Signature Stripe invalide"})
			return
		}
	} else if err := json.Unmarshal(payload, &event); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Événement Stripe invalide"})
		return
	}

	switch event.Type {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded":
		var session stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &session); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Session Stripe invalide"})
			return
		}
		if session.PaymentStatus == stripe.CheckoutSessionPaymentStatusPaid || event.Type == "checkout.session.async_payment_succeeded" {
			if err := handlePaidCheckoutSession(session); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de finaliser le paiement Stripe"})
				return
			}
		}
	case "checkout.session.async_payment_failed", "payment_intent.payment_failed":
		var session stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &session); err == nil {
			markStripeSessionFailed(session)
		}
	}

	c.JSON(http.StatusOK, gin.H{"received": true})
}

func SyncStripeCheckoutSession(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)
	var input struct {
		SessionID string `json:"session_id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Session Stripe manquante"})
		return
	}
	if strings.TrimSpace(os.Getenv("STRIPE_SECRET_KEY")) == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Stripe n'est pas configuré"})
		return
	}

	stripe.Key = os.Getenv("STRIPE_SECRET_KEY")
	session, err := checkoutsession.Get(strings.TrimSpace(input.SessionID), nil)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Session Stripe introuvable"})
		return
	}

	paymentIDs, err := paymentIDsFromStripeSession(*session)
	if err != nil || len(paymentIDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Paiement introuvable dans la session Stripe"})
		return
	}
	if !contextHasRole(c, "admin") {
		var count int64
		config.DB.Model(&models.Paiement{}).
			Where("id IN ? AND utilisateur_id = ?", paymentIDs, userID).
			Count(&count)
		if int(count) != len(paymentIDs) {
			c.JSON(http.StatusForbidden, gin.H{"error": "Session Stripe non autorisée"})
			return
		}
	}

	if session.PaymentStatus != stripe.CheckoutSessionPaymentStatusPaid {
		c.JSON(http.StatusOK, gin.H{"message": "Paiement Stripe en attente de confirmation"})
		return
	}
	if err := handlePaidCheckoutSession(*session); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de finaliser le paiement Stripe"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Paiement confirmé"})
}

func handlePaidCheckoutSession(session stripe.CheckoutSession) error {
	paymentIDs, err := paymentIDsFromStripeSession(session)
	if err != nil {
		return err
	}

	paymentIntentID := ""
	if session.PaymentIntent != nil {
		paymentIntentID = session.PaymentIntent.ID
	}

	if session.Customer != nil && session.Customer.ID != "" {
		var paiement models.Paiement
		if err := config.DB.First(&paiement, paymentIDs[0]).Error; err == nil {
			config.DB.Model(&models.Utilisateur{}).
				Where("id = ? AND (stripe_customer_id = '' OR stripe_customer_id IS NULL)", paiement.UtilisateurID).
				Update("stripe_customer_id", session.Customer.ID)
		}
	}

	method := "stripe_checkout"
	if len(paymentIDs) > 1 {
		method = "stripe_checkout_groupe"
	}
	for _, paymentID := range paymentIDs {
		if err := fulfillPaidPayment(paymentID, session.ID, paymentIntentID, method); err != nil {
			return err
		}
	}

	return nil
}

func paymentIDsFromStripeSession(session stripe.CheckoutSession) ([]uint, error) {
	if raw := strings.TrimSpace(session.Metadata["paiement_ids"]); raw != "" {
		return parsePaymentIDs(raw)
	}

	if raw := strings.TrimSpace(session.Metadata["paiement_id"]); raw != "" {
		parsed, err := strconv.ParseUint(raw, 10, 64)
		if err != nil {
			return nil, err
		}
		return []uint{uint(parsed)}, nil
	}

	if raw := strings.TrimSpace(session.ClientReferenceID); raw != "" {
		return parsePaymentIDs(raw)
	}

	return nil, fmt.Errorf("paiement_id manquant dans la session Stripe")
}

func fulfillPaidPayment(paymentID uint, stripeSessionID string, paymentIntentID string, method string) error {
	var paiement models.Paiement
	if err := config.DB.First(&paiement, paymentID).Error; err != nil {
		return err
	}

	if paiement.Statut == "valide" || paiement.Statut == "annule" || paiement.Statut == "rembourse" {
		return nil
	}

	numero := fmt.Sprintf("FACT-%d-%05d", time.Now().Year(), paiement.ID)
	facturePath := fmt.Sprintf("/uploads/generated/factures/%s.pdf", numero)
	if err := services.WriteSimplePDF(
		facturePath,
		"Facture UpcycleConnect",
		[]string{
			fmt.Sprintf("Facture : %s", numero),
			fmt.Sprintf("Paiement #%d", paiement.ID),
			fmt.Sprintf("Description : %s", paiement.Description),
			fmt.Sprintf("Montant HT : %.2f EUR", paiement.MontantHT),
			fmt.Sprintf("TVA : %.2f %%", paiement.TauxTVA),
			fmt.Sprintf("Montant TTC : %.2f EUR", paiement.MontantHT*(1+paiement.TauxTVA/100)),
			fmt.Sprintf("Methode : %s", method),
			fmt.Sprintf("Date emission : %s", time.Now().Format("02/01/2006")),
		},
	); err != nil {
		return err
	}

	err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&paiement).Updates(map[string]interface{}{
			"statut":                "valide",
			"methode_paiement":      method,
			"stripe_payment_id":     stripeSessionID,
			"stripe_payment_intent": paymentIntentID,
		}).Error; err != nil {
			return err
		}

		if paiement.CommandeID != nil {
			if err := tx.Model(&models.Commande{}).
				Where("id = ?", *paiement.CommandeID).
				Update("statut", "payee").Error; err != nil {
				return err
			}
			if err := confirmPaidEventRegistration(tx, paiement); err != nil {
				return err
			}
			if err := confirmPaidAnnonceReservation(tx, paiement); err != nil {
				return err
			}
		}

		if err := tx.Exec(`
			INSERT IGNORE INTO factures (paiement_id, numero, chemin_pdf, date_emission, date_echeance)
			VALUES (?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY))
		`, paiement.ID, numero, facturePath).Error; err != nil {
			return err
		}

		userID := paiement.UtilisateurID
		referenceID := paiement.ID
		return tx.Where(models.Document{
			UtilisateurID: &userID,
			Type:          "facture",
			ReferenceType: "paiement",
			ReferenceID:   &referenceID,
		}).FirstOrCreate(&models.Document{
			UtilisateurID: &userID,
			Type:          "facture",
			ReferenceType: "paiement",
			ReferenceID:   &referenceID,
			Nom:           fmt.Sprintf("Facture paiement #%d", paiement.ID),
			CheminPDF:     facturePath,
		}).Error
	})
	if err != nil {
		return err
	}

	createNotification(paiement.UtilisateurID, "Paiement confirmé", paidPaymentNotificationMessage(paiement), "succes")
	notifyCatalogueProviderPayment(paiement)
	return nil
}

func notifyCatalogueProviderPayment(paiement models.Paiement) {
	if paiement.CommandeID == nil || paiement.Type != "service" {
		return
	}

	var row struct {
		FournisseurID uint
		Service       string
		MontantDu     float64
	}
	if err := config.DB.Table("lignes_commande AS lc").
		Select("cs.fournisseur_id, cs.nom AS service, ROUND((? * (1 + ? / 100)) * 0.93, 2) AS montant_du", paiement.MontantHT, paiement.TauxTVA).
		Joins("JOIN catalogue_services cs ON cs.id = lc.service_id").
		Where("lc.commande_id = ? AND lc.type_article = ? AND cs.fournisseur_id IS NOT NULL", *paiement.CommandeID, "service").
		Scan(&row).Error; err != nil || row.FournisseurID == 0 {
		return
	}

	createNotification(row.FournisseurID, "Paiement client reçu", fmt.Sprintf("Un client a payé \"%s\". Montant dû estimé après commission : %.2f EUR.", row.Service, row.MontantDu), "succes")
}

func confirmPaidEventRegistration(tx *gorm.DB, paiement models.Paiement) error {
	if paiement.CommandeID == nil || paiement.Type != "evenement" {
		return nil
	}

	var ligne models.LigneCommande
	if err := tx.Where("commande_id = ? AND type_article = ?", *paiement.CommandeID, "evenement").
		First(&ligne).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil
		}
		return err
	}

	updates := map[string]interface{}{
		"statut":           "inscrit",
		"date_inscription": time.Now(),
	}
	if err := tx.Model(&models.InscriptionEvenement{}).
		Where("ligne_commande_id = ? AND statut = ?", ligne.ID, "en_attente_paiement").
		Updates(updates).Error; err != nil {
		return err
	}

	var evenement models.Evenement
	if ligne.EvenementID != nil {
		tx.First(&evenement, *ligne.EvenementID)
	}
	if evenement.ID != 0 {
		notifyAdmins("Inscription événement confirmée", "Un paiement a confirmé une inscription à l'événement \""+evenement.Titre+"\".", "info", paiement.UtilisateurID)
	}

	return nil
}

func paidPaymentNotificationMessage(paiement models.Paiement) string {
	if paiement.Type == "evenement" {
		return "Votre paiement a bien été reçu. Votre inscription à l'événement est confirmée et la facture a été générée."
	}
	if paiement.Type == "annonce" {
		return "Votre paiement a bien été reçu. Votre réservation d'annonce est confirmée et la facture a été générée."
	}
	return "Votre paiement a bien été reçu et une facture a été générée."
}

func markStripeSessionFailed(session stripe.CheckoutSession) {
	paymentIDs, err := paymentIDsFromStripeSession(session)
	if err != nil || len(paymentIDs) == 0 {
		return
	}

	config.DB.Model(&models.Paiement{}).
		Where("id IN ? AND statut NOT IN ?", paymentIDs, []string{"valide", "annule"}).
		Updates(map[string]interface{}{
			"statut":            "echoue",
			"stripe_payment_id": session.ID,
			"methode_paiement":  "stripe_checkout",
		})
}

func paymentAmountCents(paiement models.Paiement) int64 {
	total := paiement.MontantHT * (1 + paiement.TauxTVA/100)
	return int64(math.Round(total * 100))
}

func uniquePaymentIDs(ids []uint) []uint {
	seen := make(map[uint]bool, len(ids))
	result := make([]uint, 0, len(ids))
	for _, id := range ids {
		if id == 0 || seen[id] {
			continue
		}
		seen[id] = true
		result = append(result, id)
	}
	return result
}

func paymentIDsToString(ids []uint) string {
	parts := make([]string, 0, len(ids))
	for _, id := range ids {
		parts = append(parts, strconv.FormatUint(uint64(id), 10))
	}
	return strings.Join(parts, ",")
}

func parsePaymentIDs(raw string) ([]uint, error) {
	parts := strings.Split(raw, ",")
	ids := make([]uint, 0, len(parts))
	for _, part := range parts {
		parsed, err := strconv.ParseUint(strings.TrimSpace(part), 10, 64)
		if err != nil {
			return nil, err
		}
		if parsed > 0 {
			ids = append(ids, uint(parsed))
		}
	}
	if len(ids) == 0 {
		return nil, fmt.Errorf("paiement_id manquant dans la session Stripe")
	}
	return uniquePaymentIDs(ids), nil
}

func GetDocuments(c *gin.Context) {
	ensureDocumentTypeSchema()

	userID := c.MustGet("utilisateur_id").(uint)

	var documents []models.Document
	query := config.DB.Order("created_at DESC")
	if !contextHasRole(c, "admin") {
		query = query.Where("utilisateur_id = ? OR utilisateur_id IS NULL", userID)
	}
	if docType := strings.TrimSpace(c.Query("type")); docType != "" {
		query = query.Where("type = ?", docType)
	}

	if err := query.Find(&documents).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les documents"})
		return
	}

	c.JSON(http.StatusOK, documents)
}

func createGeneratedDocument(userID uint, docType string, referenceType string, referenceID uint, name string, path string) {
	if userID == 0 {
		return
	}
	ensureDocumentTypeSchema()

	config.DB.Where(models.Document{
		UtilisateurID: &userID,
		Type:          docType,
		ReferenceType: referenceType,
		ReferenceID:   &referenceID,
	}).FirstOrCreate(&models.Document{
		UtilisateurID: &userID,
		Type:          docType,
		ReferenceType: referenceType,
		ReferenceID:   &referenceID,
		Nom:           name,
		CheminPDF:     path,
	})
}

func ensureDocumentTypeSchema() {
	config.DB.Exec(`
		ALTER TABLE documents
		MODIFY type ENUM('facture','contrat','code_barcode','qr_code','attestation','rapport','autre') NOT NULL
	`)
}

func ensureDefaultCatalogueServices() {
	var count int64
	if err := config.DB.Model(&models.CatalogueService{}).Count(&count).Error; err != nil || count > 0 {
		return
	}

	defaults := []models.CatalogueService{
		{Nom: "Atelier upcycling bois", Description: "Atelier pratique autour du bois recycle.", Type: "atelier", PrixHT: floatPtr(45), TauxTVA: 20, Actif: true},
		{Nom: "Formation innovation durable", Description: "Formation aux methodes de conception durable.", Type: "formation", PrixHT: floatPtr(90), TauxTVA: 20, Actif: true},
		{Nom: "Audit projet artisan", Description: "Accompagnement individuel pour structurer un projet.", Type: "service", PrixHT: floatPtr(120), TauxTVA: 20, Actif: true},
		{Nom: "Cours en ligne initiation", Description: "Module d'initiation accessible a distance.", Type: "formation", PrixHT: floatPtr(25), TauxTVA: 20, Actif: true},
	}

	config.DB.Create(&defaults)
}

func floatPtr(value float64) *float64 {
	return &value
}
