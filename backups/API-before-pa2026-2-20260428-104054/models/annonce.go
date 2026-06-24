package models

import "time"

type Annonce struct {
	ID             uint       `json:"id" gorm:"primaryKey"`
	UtilisateurID  uint       `json:"utilisateur_id"`
	ObjetID        *uint      `json:"objet_id"`
	Titre          string     `json:"titre"`
	Description    string     `json:"description"`
	Type           string     `json:"type"`
	PrixHT         *float64   `json:"prix_ht"`
	Statut         string     `json:"statut"`
	MotifRefus     string     `json:"motif_refus"`
	ValideePar     *uint      `json:"validee_par"`
	ValidaeLe      *time.Time `json:"validee_le"`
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
	ObjetID     *uint    `json:"objet_id"`
}
