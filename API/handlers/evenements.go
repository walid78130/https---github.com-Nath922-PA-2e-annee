package handlers

import (
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"API/config"
	"API/models"
)

func GetEvenements(c *gin.Context) {
	var evenements []models.Evenement

	userID := c.MustGet("utilisateur_id").(uint)
	query := config.DB.Where("statut = ? OR createur_id = ?", "valide", userID)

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
	attachEvenementPlaces(evenements)

	c.JSON(http.StatusOK, evenements)
}

func AdminGetAllEvenements(c *gin.Context) {
	var evenements []models.Evenement
	query := config.DB.Order("date_debut ASC")

	if typeID := c.Query("type_id"); typeID != "" {
		query = query.Where("type_id = ?", typeID)
	}
	if siteID := c.Query("site_id"); siteID != "" {
		query = query.Where("site_id = ?", siteID)
	}
	if statut := c.Query("statut"); statut != "" {
		query = query.Where("statut = ?", statut)
	}

	if err := query.Find(&evenements).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}
	attachEvenementPlaces(evenements)

	c.JSON(http.StatusOK, evenements)
}

func AdminCreateEvenement(c *gin.Context) {
	createEvenementWithStatus(c, "valide")
}

func GetEvenement(c *gin.Context) {
	var evenement models.Evenement
	id := c.Param("id")

	if err := config.DB.First(&evenement, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Événement introuvable"})
		return
	}

	userID := c.MustGet("utilisateur_id").(uint)
	if evenement.Statut != "valide" && evenement.CreateurID != userID && !contextHasRole(c, "admin") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Événement non publié"})
		return
	}
	evenements := []models.Evenement{evenement}
	attachEvenementPlaces(evenements)
	evenement = evenements[0]

	c.JSON(http.StatusOK, evenement)
}

func GetMesInscriptionsEvenements(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)
	var inscriptions []models.InscriptionEvenement

	if err := config.DB.
		Preload("Evenement").
		Joins("JOIN evenements ON evenements.id = inscriptions_evenements.evenement_id").
		Where("inscriptions_evenements.utilisateur_id = ?", userID).
		Where("inscriptions_evenements.statut IN ?", []string{"inscrit", "liste_attente"}).
		Order("evenements.date_debut ASC").
		Find(&inscriptions).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger votre planning"})
		return
	}

	c.JSON(http.StatusOK, inscriptions)
}

func CreateEvenement(c *gin.Context) {
	createEvenementWithStatus(c, "en_attente_validation")
}

func createEvenementWithStatus(c *gin.Context, status string) {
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
		Statut:      status,
	}
	if status == "valide" {
		now := time.Now()
		evenement.ValideurID = &userID
		evenement.ValideLe = &now
	}

	if err := config.DB.Create(&evenement).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'événement"})
		return
	}

	message := "Événement proposé, en attente de validation par un administrateur"
	if status == "valide" {
		message = "Événement créé et publié"
		createNotification(userID, "Événement publié", "Votre événement \""+evenement.Titre+"\" est publié.", "succes")
	} else {
		createNotification(userID, "Proposition envoyée", "Votre proposition d'événement \""+evenement.Titre+"\" est en attente de validation.", "info")
		notifyAdmins("Nouvel événement à valider", "Une proposition d'événement attend une décision : "+evenement.Titre, "alerte", userID)
	}

	c.JSON(http.StatusCreated, gin.H{
		"message":   message,
		"evenement": evenement,
	})
}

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

	createNotification(evenement.CreateurID, "Événement validé", "Votre événement \""+evenement.Titre+"\" est maintenant publié.", "succes")
	c.JSON(http.StatusOK, gin.H{"message": "Événement validé"})
}

func RefuserEvenement(c *gin.Context) {
	var evenement models.Evenement
	id := c.Param("id")

	if err := config.DB.First(&evenement, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Événement introuvable"})
		return
	}

	if evenement.Statut == "valide" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Un événement publié ne peut pas être refusé"})
		return
	}

	config.DB.Model(&evenement).Update("statut", "refuse")
	createNotification(evenement.CreateurID, "Événement refusé", "Votre proposition d'événement \""+evenement.Titre+"\" a été refusée.", "alerte")
	c.JSON(http.StatusOK, gin.H{"message": "Événement refusé"})
}

func DeleteEvenement(c *gin.Context) {
	id := c.Param("id")

	err := config.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("evenement_id = ?", id).Delete(&models.InscriptionEvenement{}).Error; err != nil {
			return err
		}

		result := tx.Delete(&models.Evenement{}, id)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return gorm.ErrRecordNotFound
		}

		return nil
	})
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Événement introuvable"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de supprimer l'événement"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Événement supprimé"})
}

func EjecterInscritEvenement(c *gin.Context) {
	eventID := c.Param("id")
	inscriptionID := c.Param("inscription_id")

	var inscription models.InscriptionEvenement
	if err := config.DB.
		Where("id = ? AND evenement_id = ?", inscriptionID, eventID).
		First(&inscription).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Inscription introuvable"})
		return
	}

	if inscription.Statut == "annule" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cette inscription est déjà annulée"})
		return
	}

	if err := config.DB.Model(&inscription).Update("statut", "annule").Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de retirer ce participant"})
		return
	}

	var evenement models.Evenement
	config.DB.First(&evenement, eventID)
	createNotification(inscription.UtilisateurID, "Inscription annulée", "Un administrateur vous a retiré de l'événement \""+evenement.Titre+"\".", "alerte")
	c.JSON(http.StatusOK, gin.H{"message": "Participant retiré de l'événement"})
}

func InscrireEvenement(c *gin.Context) {
	ensureInscriptionPaiementStatus()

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

	if !evenement.DateDebut.After(time.Now()) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Les inscriptions sont fermées pour cet événement passé"})
		return
	}

	var existing models.InscriptionEvenement
	if result := config.DB.Where("utilisateur_id = ? AND evenement_id = ?", userID, id).
		First(&existing); result.Error == nil {
		if existing.Statut == "annule" {
			if evenement.PrixHT > 0 {
				paiement, err := createPendingEventPayment(userID, evenement, &existing)
				if err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de préparer le paiement de l'événement"})
					return
				}
				createNotification(userID, "Paiement requis", "Votre inscription à \""+evenement.Titre+"\" sera confirmée après paiement.", "info")
				c.JSON(http.StatusCreated, gin.H{
					"message":     "Paiement requis pour confirmer l'inscription",
					"paiement_id": paiement.ID,
				})
				return
			}
			config.DB.Model(&existing).Updates(map[string]interface{}{
				"statut":           "inscrit",
				"date_inscription": time.Now(),
			})
			createNotification(userID, "Inscription réactivée", "Votre inscription à \""+evenement.Titre+"\" est réactivée.", "succes")
			notifyAdmins("Inscription événement", "Un utilisateur s'est réinscrit à l'événement \""+evenement.Titre+"\".", "info", userID)
			c.JSON(http.StatusOK, gin.H{"message": "Inscription réactivée"})
			return
		}
		c.JSON(http.StatusConflict, gin.H{"error": "Vous êtes déjà inscrit à cet événement"})
		return
	}

	if evenement.CapaciteMax != nil {
		var count int64
		config.DB.Model(&models.InscriptionEvenement{}).
			Where("evenement_id = ? AND statut = ?", id, "inscrit").
			Count(&count)

		if int(count) >= *evenement.CapaciteMax {
			inscription := models.InscriptionEvenement{
				UtilisateurID:   userID,
				EvenementID:     evenement.ID,
				Statut:          "liste_attente",
				DateInscription: time.Now(),
			}
			if err := config.DB.Omit("Evenement").Create(&inscription).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'inscription"})
				return
			}
			createNotification(userID, "Liste d'attente", "L'événement \""+evenement.Titre+"\" est complet. Vous êtes sur liste d'attente.", "info")
			notifyAdmins("Liste d'attente événement", "Un utilisateur a rejoint la liste d'attente de \""+evenement.Titre+"\".", "info", userID)
			c.JSON(http.StatusOK, gin.H{"message": "Événement complet, vous êtes sur liste d'attente"})
			return
		}
	}

	if evenement.PrixHT > 0 {
		paiement, err := createPendingEventPayment(userID, evenement, nil)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de préparer le paiement de l'événement"})
			return
		}
		createNotification(userID, "Paiement requis", "Votre inscription à \""+evenement.Titre+"\" sera confirmée après paiement.", "info")
		notifyAdmins("Inscription événement en attente", "Un paiement est en attente pour l'événement \""+evenement.Titre+"\".", "info", userID)
		c.JSON(http.StatusCreated, gin.H{
			"message":     "Paiement requis pour confirmer l'inscription",
			"paiement_id": paiement.ID,
		})
		return
	}

	inscription := models.InscriptionEvenement{
		UtilisateurID:   userID,
		EvenementID:     evenement.ID,
		Statut:          "inscrit",
		DateInscription: time.Now(),
	}

	if err := config.DB.Omit("Evenement").Create(&inscription).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'inscription"})
		return
	}

	createNotification(userID, "Inscription confirmée", "Votre inscription à \""+evenement.Titre+"\" est confirmée.", "succes")
	notifyAdmins("Nouvelle inscription événement", "Un utilisateur s'est inscrit à l'événement \""+evenement.Titre+"\".", "info", userID)
	c.JSON(http.StatusCreated, gin.H{
		"message":     "Inscription réussie",
		"inscription": inscription,
	})
}

func ensureInscriptionPaiementStatus() {
	config.DB.Exec(`
		ALTER TABLE inscriptions_evenements
		MODIFY statut ENUM('inscrit','en_attente_paiement','liste_attente','annule','present','absent')
		NOT NULL DEFAULT 'inscrit'
	`)
}

func createPendingEventPayment(userID uint, evenement models.Evenement, existing *models.InscriptionEvenement) (models.Paiement, error) {
	ensurePaiementTypeSchema()

	var paiement models.Paiement
	err := config.DB.Transaction(func(tx *gorm.DB) error {
		commande := models.Commande{
			UtilisateurID: userID,
			Statut:        "en_attente_paiement",
			MontantHT:     evenement.PrixHT,
			TauxTVA:       evenement.TauxTVA,
		}
		if err := tx.Create(&commande).Error; err != nil {
			return err
		}

		eventID := evenement.ID
		ligne := models.LigneCommande{
			CommandeID:     commande.ID,
			TypeArticle:    "evenement",
			EvenementID:    &eventID,
			Designation:    evenement.Titre,
			Quantite:       1,
			PrixUnitaireHT: evenement.PrixHT,
			TauxTVA:        evenement.TauxTVA,
		}
		if err := tx.Create(&ligne).Error; err != nil {
			return err
		}

		if existing != nil {
			if err := tx.Model(existing).Updates(map[string]interface{}{
				"statut":            "en_attente_paiement",
				"ligne_commande_id": ligne.ID,
				"date_inscription":  time.Now(),
			}).Error; err != nil {
				return err
			}
		} else {
			inscription := models.InscriptionEvenement{
				UtilisateurID:   userID,
				EvenementID:     evenement.ID,
				LigneCommandeID: &ligne.ID,
				Statut:          "en_attente_paiement",
				DateInscription: time.Now(),
			}
			if err := tx.Omit("Evenement").Create(&inscription).Error; err != nil {
				return err
			}
		}

		commandeID := commande.ID
		paiement = models.Paiement{
			UtilisateurID: userID,
			CommandeID:    &commandeID,
			MontantHT:     evenement.PrixHT,
			TauxTVA:       evenement.TauxTVA,
			Type:          "evenement",
			Statut:        "en_attente",
			Description:   fmt.Sprintf("Inscription événement : %s", evenement.Titre),
		}
		if err := tx.Create(&paiement).Error; err != nil {
			return err
		}

		return tx.Model(&commande).Update("paiement_id", paiement.ID).Error
	})
	return paiement, err
}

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
	var evenement models.Evenement
	config.DB.First(&evenement, id)
	createNotification(userID, "Inscription annulée", "Vous êtes désinscrit de l'événement \""+evenement.Titre+"\".", "info")
	notifyAdmins("Désinscription événement", "Un utilisateur s'est désinscrit de l'événement \""+evenement.Titre+"\".", "info", userID)
	c.JSON(http.StatusOK, gin.H{"message": "Inscription annulée"})
}

func attachEvenementPlaces(evenements []models.Evenement) {
	if len(evenements) == 0 {
		return
	}

	eventIDs := make([]uint, 0, len(evenements))
	for _, evenement := range evenements {
		eventIDs = append(eventIDs, evenement.ID)
	}

	type countResult struct {
		EvenementID uint
		Total       int
	}
	var counts []countResult
	if err := config.DB.Model(&models.InscriptionEvenement{}).
		Select("evenement_id, COUNT(*) as total").
		Where("evenement_id IN ? AND statut = ?", eventIDs, "inscrit").
		Group("evenement_id").
		Scan(&counts).Error; err != nil {
		return
	}

	countByEvent := make(map[uint]int, len(counts))
	for _, count := range counts {
		countByEvent[count.EvenementID] = count.Total
	}

	for index := range evenements {
		occupied := countByEvent[evenements[index].ID]
		evenements[index].PlacesOccupees = occupied
		if evenements[index].CapaciteMax != nil {
			remaining := *evenements[index].CapaciteMax - occupied
			if remaining < 0 {
				remaining = 0
			}
			evenements[index].PlacesRestantes = &remaining
		}
	}
}
