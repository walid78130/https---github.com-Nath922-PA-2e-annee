package models

import "time"

type Utilisateur struct {
	ID                uint       `json:"id" gorm:"primaryKey"`
	LangueID          uint       `json:"langue_id"`
	Nom               string     `json:"nom" gorm:"not null"`
	Prenom            string     `json:"prenom" gorm:"not null"`
	Email             string     `json:"email" gorm:"unique;not null"`
	MotDePasse        string     `json:"-" gorm:"not null"` // "-" = jamais renvoyé en JSON
	Telephone         string     `json:"telephone"`
	Adresse           string     `json:"adresse"`
	Ville             string     `json:"ville"`
	CodePostal        string     `json:"code_postal"`
	Pays              string     `json:"pays" gorm:"default:France"`
	PhotoProfil       string     `json:"photo_profil"`
	Actif             bool       `json:"actif" gorm:"default:true"`
	EmailVerifie      bool       `json:"email_verifie" gorm:"default:false"`
	TutorielVu        bool       `json:"tutoriel_vu" gorm:"default:false"`
	StripeCustomerID  string     `json:"stripe_customer_id"`
	OnesignalPlayerID string     `json:"onesignal_player_id"`
	DateInscription   time.Time  `json:"date_inscription" gorm:"autoCreateTime"`
	DerniereConnexion *time.Time `json:"derniere_connexion"`
	Roles             []string   `json:"roles,omitempty" gorm:"-"`
}

func (Utilisateur) TableName() string {
	return "utilisateurs"
}

// Structure pour le register
type RegisterInput struct {
	Nom        string `json:"nom" binding:"required"`
	Prenom     string `json:"prenom" binding:"required"`
	Email      string `json:"email" binding:"required,email"`
	MotDePasse string `json:"mot_de_passe" binding:"required,min=6"`
	Telephone  string `json:"telephone"`
}

// Structure pour le login
type LoginInput struct {
	Email      string `json:"email" binding:"required,email"`
	MotDePasse string `json:"mot_de_passe" binding:"required"`
}

type Particulier struct {
	ID              uint    `json:"id" gorm:"primaryKey"`
	UtilisateurID   uint    `json:"utilisateur_id"`
	UpcyclingScore  float64 `json:"upcycling_score"`
	KgDechetsEvites float64 `json:"kg_dechets_evites"`
	Co2EconomiseKg  float64 `json:"co2_economise_kg"`
}

func (Particulier) TableName() string {
	return "particuliers"
}
