package models

import "time"

type CatalogueService struct {
	ID            uint         `json:"id" gorm:"primaryKey"`
	FournisseurID *uint        `json:"fournisseur_id" gorm:"column:fournisseur_id"`
	Fournisseur   *Utilisateur `json:"fournisseur,omitempty" gorm:"foreignKey:FournisseurID"`
	Nom           string       `json:"nom"`
	Description   string       `json:"description"`
	Type          string       `json:"type"`
	PrixHT        *float64     `json:"prix_ht"`
	TauxTVA       float64      `json:"taux_tva"`
	Actif         bool         `json:"actif"`
	CreatedAt     time.Time    `json:"created_at"`
}

func (CatalogueService) TableName() string {
	return "catalogue_services"
}

type CatalogueServiceInput struct {
	Nom         string   `json:"nom" binding:"required"`
	Description string   `json:"description"`
	Type        string   `json:"type" binding:"required"`
	PrixHT      *float64 `json:"prix_ht"`
	TauxTVA     *float64 `json:"taux_tva"`
	Actif       *bool    `json:"actif"`
}

type Commande struct {
	ID             uint      `json:"id" gorm:"primaryKey"`
	UtilisateurID  uint      `json:"utilisateur_id"`
	OrganisationID *uint     `json:"organisation_id"`
	Statut         string    `json:"statut"`
	MontantHT      float64   `json:"montant_ht"`
	TauxTVA        float64   `json:"taux_tva"`
	PaiementID     *uint     `json:"paiement_id"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

func (Commande) TableName() string {
	return "commandes"
}

type LigneCommande struct {
	ID               uint      `json:"id" gorm:"primaryKey"`
	CommandeID       uint      `json:"commande_id"`
	TypeArticle      string    `json:"type_article"`
	AnnonceID        *uint     `json:"annonce_id"`
	EvenementID      *uint     `json:"evenement_id"`
	ServiceID        *uint     `json:"service_id"`
	AbonnementTypeID *uint     `json:"abonnement_type_id"`
	Designation      string    `json:"designation"`
	Quantite         int       `json:"quantite"`
	PrixUnitaireHT   float64   `json:"prix_unitaire_ht"`
	TauxTVA          float64   `json:"taux_tva"`
	CreatedAt        time.Time `json:"created_at"`
}

func (LigneCommande) TableName() string {
	return "lignes_commande"
}

type Paiement struct {
	ID                  uint        `json:"id" gorm:"primaryKey"`
	UtilisateurID       uint        `json:"utilisateur_id"`
	Utilisateur         Utilisateur `json:"utilisateur" gorm:"foreignKey:UtilisateurID"`
	OrganisationID      *uint       `json:"organisation_id"`
	CommandeID          *uint       `json:"commande_id"`
	MontantHT           float64     `json:"montant_ht"`
	TauxTVA             float64     `json:"taux_tva"`
	Type                string      `json:"type"`
	Statut              string      `json:"statut"`
	StripePaymentID     string      `json:"stripe_payment_id"`
	StripePaymentIntent string      `json:"stripe_payment_intent"`
	MethodePaiement     string      `json:"methode_paiement"`
	Description         string      `json:"description"`
	CreatedAt           time.Time   `json:"created_at"`
	UpdatedAt           time.Time   `json:"updated_at"`
}

func (Paiement) TableName() string {
	return "paiements"
}

type Document struct {
	ID            uint      `json:"id" gorm:"primaryKey"`
	UtilisateurID *uint     `json:"utilisateur_id"`
	Type          string    `json:"type"`
	ReferenceType string    `json:"reference_type"`
	ReferenceID   *uint     `json:"reference_id"`
	Nom           string    `json:"nom"`
	CheminPDF     string    `json:"chemin_pdf" gorm:"column:chemin_pdf"`
	CreatedAt     time.Time `json:"created_at"`
}

func (Document) TableName() string {
	return "documents"
}

type Conseil struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	AuteurID  uint      `json:"auteur_id"`
	Titre     string    `json:"titre"`
	Contenu   string    `json:"contenu"`
	Type      string    `json:"type"`
	Image     string    `json:"image"`
	Statut    string    `json:"statut"`
	NbVues    int       `json:"nb_vues"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Conseil) TableName() string {
	return "conseils"
}

type ConseilInput struct {
	Titre   string `json:"titre" binding:"required"`
	Contenu string `json:"contenu" binding:"required"`
	Type    string `json:"type" binding:"required"`
	Image   string `json:"image"`
	Statut  string `json:"statut"`
}
