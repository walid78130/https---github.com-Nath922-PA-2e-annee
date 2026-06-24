package models

import "time"

type Evenement struct {
	ID              uint       `json:"id" gorm:"primaryKey"`
	CreateurID      uint       `json:"createur_id"`
	ValideurID      *uint      `json:"valideur_id"`
	TypeID          uint       `json:"type_id"`
	SiteID          *uint      `json:"site_id"`
	SalleID         *uint      `json:"salle_id"`
	Titre           string     `json:"titre"`
	Description     string     `json:"description"`
	PrixHT          float64    `json:"prix_ht"`
	TauxTVA         float64    `json:"taux_tva"`
	CapaciteMax     *int       `json:"capacite_max"`
	DateDebut       time.Time  `json:"date_debut"`
	DateFin         time.Time  `json:"date_fin"`
	EnLigne         bool       `json:"en_ligne"`
	LienVisio       string     `json:"lien_visio"`
	Image           string     `json:"image"`
	Statut          string     `json:"statut"`
	ValideLe        *time.Time `json:"valide_le"`
	PlacesOccupees  int        `json:"places_occupees" gorm:"-"`
	PlacesRestantes *int       `json:"places_restantes" gorm:"-"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type TypeEvenement struct {
	ID  uint   `json:"id" gorm:"primaryKey"`
	Nom string `json:"nom"`
}

func (TypeEvenement) TableName() string {
	return "types_evenements"
}

func (Evenement) TableName() string {
	return "evenements"
}

type EvenementInput struct {
	TypeID      uint      `json:"type_id" binding:"required"`
	SiteID      *uint     `json:"site_id"`
	SalleID     *uint     `json:"salle_id"`
	Titre       string    `json:"titre" binding:"required"`
	Description string    `json:"description"`
	PrixHT      float64   `json:"prix_ht"`
	CapaciteMax *int      `json:"capacite_max"`
	DateDebut   time.Time `json:"date_debut" binding:"required"`
	DateFin     time.Time `json:"date_fin" binding:"required"`
	EnLigne     bool      `json:"en_ligne"`
	LienVisio   string    `json:"lien_visio"`
}

type InscriptionEvenement struct {
	ID              uint       `json:"id" gorm:"primaryKey"`
	UtilisateurID   uint       `json:"utilisateur_id"`
	EvenementID     uint       `json:"evenement_id"`
	Evenement       *Evenement `json:"evenement,omitempty" gorm:"foreignKey:EvenementID"`
	LigneCommandeID *uint      `json:"ligne_commande_id"`
	Statut          string     `json:"statut"`
	DateInscription time.Time  `json:"date_inscription"`
}

func (InscriptionEvenement) TableName() string {
	return "inscriptions_evenements"
}
