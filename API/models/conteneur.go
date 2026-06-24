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
	Boxes               []Box     `json:"boxes,omitempty" gorm:"-"`
	BoxesDisponibles    int       `json:"boxes_disponibles" gorm:"-"`
	BoxesOccupees       int       `json:"boxes_occupees" gorm:"-"`
	CreatedAt           time.Time `json:"created_at"`
}

func (Conteneur) TableName() string {
	return "conteneurs"
}

type Box struct {
	ID          uint      `json:"id" gorm:"primaryKey"`
	ConteneurID uint      `json:"conteneur_id"`
	Code        string    `json:"code"`
	Statut      string    `json:"statut"`
	Actif       bool      `json:"actif"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (Box) TableName() string {
	return "conteneur_boxes"
}

type ConteneurInput struct {
	Nom                 string `json:"nom" binding:"required"`
	SiteID              uint   `json:"site_id"`
	LocalisationPrecise string `json:"localisation_precise"`
	CapaciteMax         *int   `json:"capacite_max"`
	NombreBoxes         int    `json:"nombre_boxes"`
	Actif               *bool  `json:"actif"`
}

type BoxInput struct {
	Code  string `json:"code"`
	Actif *bool  `json:"actif"`
}

type DemandeDepot struct {
	ID            uint        `json:"id" gorm:"primaryKey"`
	UtilisateurID uint        `json:"utilisateur_id"`
	Utilisateur   Utilisateur `json:"utilisateur" gorm:"foreignKey:UtilisateurID"`
	ObjetID       *uint       `json:"objet_id"`

	ConteneurID          *uint      `json:"conteneur_id"`
	BoxID                *uint      `json:"box_id"`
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
	ValideeLe            *time.Time `json:"validee_le" gorm:"column:validee_le"`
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
	BoxID            *uint  `json:"box_id"`
}
