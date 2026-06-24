package models

import "time"

type ProjetUpcycling struct {
	ID                 uint      `json:"id" gorm:"primaryKey"`
	UtilisateurID      uint      `json:"utilisateur_id"`
	Titre              string    `json:"titre"`
	Description        string    `json:"description"`
	Statut             string    `json:"statut"`
	ImpactCO2Kg        float64   `json:"impact_co2_kg"`
	KgDechetsValorises float64   `json:"kg_dechets_valorises"`
	UpcyclingScore     float64   `json:"upcycling_score"`
	MiseEnAvant        bool      `json:"mise_en_avant"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

func (ProjetUpcycling) TableName() string {
	return "projets_upcycling"
}

type ProjetInput struct {
	Titre              string  `json:"titre" binding:"required"`
	Description        string  `json:"description"`
	ImpactCO2Kg        float64 `json:"impact_co2_kg"`
	KgDechetsValorises float64 `json:"kg_dechets_valorises"`
}

type EtapeProjet struct {
	ID          uint       `json:"id" gorm:"primaryKey"`
	ProjetID    uint       `json:"projet_id"`
	Ordre       int        `json:"ordre"`
	Titre       string     `json:"titre"`
	Description string     `json:"description"`
	DateEtape   *time.Time `json:"date_etape"`
	CreatedAt   time.Time  `json:"created_at"`
}

func (EtapeProjet) TableName() string {
	return "etapes_projet"
}

type EtapeInput struct {
	Ordre       int    `json:"ordre" binding:"required"`
	Titre       string `json:"titre" binding:"required"`
	Description string `json:"description"`
}

type UpcyclingScore struct {
	ID              uint      `json:"id" gorm:"primaryKey"`
	UtilisateurID   uint      `json:"utilisateur_id"`
	ProjetID        *uint     `json:"projet_id"`
	DemandeDepotID  *uint     `json:"demande_depot_id"`
	TypeAction      string    `json:"type_action"`
	Points          float64   `json:"points"`
	KgDechetsEvites float64   `json:"kg_dechets_evites"`
	Co2EconomiseKg  float64   `json:"co2_economise_kg"`
	CreatedAt       time.Time `json:"created_at"`
}

func (UpcyclingScore) TableName() string {
	return "upcycling_scores"
}
