package models

import "time"

type Conteneur struct {
	ID                  uint      `json:"id" gorm:"primaryKey"`
	SiteID              uint      `json:"site_id"`
	CodeUnique          string    `json:"code_unique"`
	Nom                 string    `json:"nom"`
	CapaciteMax         *int      `json:"capacite_max"`
	LocalisationPrecise string    `json:"localisation_precise"`
	Actif               bool      `json:"actif" gorm:"default:true"`
	CreatedAt           time.Time `json:"created_at"`
}

func (Conteneur) TableName() string {
	return "conteneurs"
}

type DemandeDepot struct {
	ID                   uint       `json:"id" gorm:"primaryKey"`
	UtilisateurID        uint       `json:"utilisateur_id"`
	ObjetID              *uint      `json:"objet_id"`
	ConteneurID          *uint      `json:"conteneur_id"`
	DescriptionObjet     string     `json:"description_objet"`
	Statut               string     `json:"statut"`
	DecisionCheck        string     `json:"decision_check"`
	MotifRefus           string     `json:"motif_refus"`
	CodeBarcode          string     `json:"code_barcode"`
	CodeOuverture        string     `json:"code_ouverture"`
	CodeOuvertureExpire  *time.Time `json:"code_ouverture_expire"`
	CodeOuvertureUtilise *time.Time `json:"code_ouverture_utilise"`
	CodeBarcodeScanneLe  *time.Time `json:"code_barcode_scanne_le"`
	ValideePar           *uint      `json:"validee_par"`
	ValidaeLe            *time.Time `json:"validee_le"`
	DateDepot            *time.Time `json:"date_depot"`
	DateRecuperation     *time.Time `json:"date_recuperation"`
	RecuperePar          *uint      `json:"recupere_par"`
	CreatedAt            time.Time  `json:"created_at"`
}

func (DemandeDepot) TableName() string {
	return "demandes_depot"
}

type DemandeDepotInput struct {
	DescriptionObjet string `json:"description_objet" binding:"required"`
	ObjetID          *uint  `json:"objet_id"`
	ConteneurID      *uint  `json:"conteneur_id"`
}
