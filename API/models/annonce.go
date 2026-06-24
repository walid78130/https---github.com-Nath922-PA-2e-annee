package models

import "time"

type Annonce struct {
	ID            uint         `json:"id" gorm:"primaryKey"`
	UtilisateurID uint         `json:"utilisateur_id"`
	Utilisateur   Utilisateur  `json:"utilisateur" gorm:"foreignKey:UtilisateurID"`
	ObjetID       *uint        `json:"objet_id"`
	Photos        []PhotoObjet `json:"photos,omitempty" gorm:"-"`

	Titre          string     `json:"titre"`
	Description    string     `json:"description"`
	Type           string     `json:"type"`
	PrixHT         *float64   `json:"prix_ht"`
	Statut         string     `json:"statut"`
	MotifRefus     string     `json:"motif_refus"`
	QRCodePath     string     `json:"qr_code_path" gorm:"column:qr_code_path"`
	ValideePar     *uint      `json:"validee_par"`
	ValideeLe      *time.Time `json:"validee_le" gorm:"column:validee_le"`
	DateExpiration *time.Time `json:"date_expiration"`
	NbVues         int        `json:"nb_vues"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

func (Annonce) TableName() string {
	return "annonces"
}

type AnnonceInput struct {
	Titre       string   `json:"titre" binding:"required"`
	Description string   `json:"description"`
	Type        string   `json:"type" binding:"required,oneof=don vente"`
	PrixHT      *float64 `json:"prix_ht"`
}

type Objet struct {
	ID              uint      `json:"id" gorm:"primaryKey"`
	ProprietaireID  uint      `json:"proprietaire_id"`
	CategorieID     *uint     `json:"categorie_id"`
	EtatID          *uint     `json:"etat_id"`
	Nom             string    `json:"nom"`
	Description     string    `json:"description"`
	PoidsKg         *float64  `json:"poids_kg"`
	Dimensions      string    `json:"dimensions"`
	Localisation    string    `json:"localisation"`
	SiteID          *uint     `json:"site_id"`
	ProjetPotentiel string    `json:"projet_potentiel"`
	Quantite        int       `json:"quantite"`
	Statut          string    `json:"statut"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

func (Objet) TableName() string {
	return "objets"
}

type PhotoObjet struct {
	ID         uint      `json:"id" gorm:"primaryKey"`
	ObjetID    uint      `json:"objet_id"`
	Chemin     string    `json:"chemin"`
	Principale bool      `json:"principale"`
	CreatedAt  time.Time `json:"created_at"`
}

func (PhotoObjet) TableName() string {
	return "photos_objets"
}
