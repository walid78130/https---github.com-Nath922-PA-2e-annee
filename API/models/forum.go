package models

import "time"

type ForumCategorie struct {
	ID          uint   `json:"id" gorm:"primaryKey"`
	Nom         string `json:"nom"`
	Description string `json:"description"`
	Ordre       int    `json:"ordre"`
	Actif       bool   `json:"actif"`
}

func (ForumCategorie) TableName() string {
	return "forums_categories"
}

type ForumSujet struct {
	ID          uint      `json:"id" gorm:"primaryKey"`
	CategorieID uint      `json:"categorie_id"`
	AuteurID    uint      `json:"auteur_id"`
	Titre       string    `json:"titre"`
	Statut      string    `json:"statut"`
	NbVues      int       `json:"nb_vues"`
	CreatedAt   time.Time `json:"created_at"`
}

func (ForumSujet) TableName() string {
	return "forums_sujets"
}

type ForumMessage struct {
	ID        uint       `json:"id" gorm:"primaryKey"`
	SujetID   uint       `json:"sujet_id"`
	AuteurID  uint       `json:"auteur_id"`
	Contenu   string     `json:"contenu"`
	ModerePar *uint      `json:"modere_par"`
	ModereLe  *time.Time `json:"modere_le"`
	Signale   bool       `json:"signale"`
	Supprime  bool       `json:"supprime"`
	CreatedAt time.Time  `json:"created_at"`
	UpdatedAt time.Time  `json:"updated_at"`
}

func (ForumMessage) TableName() string {
	return "forums_messages"
}

type ForumSubjectInput struct {
	CategorieID uint   `json:"categorie_id"`
	Titre       string `json:"titre" binding:"required"`
	Contenu     string `json:"contenu" binding:"required"`
}

type ForumMessageInput struct {
	Contenu string `json:"contenu" binding:"required"`
}
