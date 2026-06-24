package models

import "time"

type Notification struct {
	ID            uint      `json:"id" gorm:"primaryKey"`
	UtilisateurID uint      `json:"utilisateur_id"`
	Titre         string    `json:"titre"`
	Message       string    `json:"message"`
	Type          string    `json:"type"`
	Lu            bool      `json:"lu"`
	OnesignalID   string    `json:"onesignal_id"`
	CreatedAt     time.Time `json:"created_at"`
}

func (Notification) TableName() string {
	return "notifications"
}
