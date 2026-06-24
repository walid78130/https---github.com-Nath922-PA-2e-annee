package models

import "time"

type Langue struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	Code      string    `json:"code" gorm:"unique;not null"`
	Nom       string    `json:"nom" gorm:"not null"`
	Actif     bool      `json:"actif"`
	CreatedAt time.Time `json:"created_at"`
}

func (Langue) TableName() string {
	return "langues"
}

type Traduction struct {
	ID       uint   `json:"id" gorm:"primaryKey"`
	LangueID uint   `json:"langue_id"`
	Cle      string `json:"cle"`
	Valeur   string `json:"valeur"`
}

func (Traduction) TableName() string {
	return "traductions"
}
