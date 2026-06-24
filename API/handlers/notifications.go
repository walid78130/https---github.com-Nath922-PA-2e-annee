package handlers

import (
	"strings"

	"API/config"
	"API/models"
)

func createNotification(utilisateurID uint, titre string, message string, notifType string) {
	titre = strings.TrimSpace(titre)
	message = strings.TrimSpace(message)
	if utilisateurID == 0 || titre == "" || message == "" {
		return
	}
	if notifType == "" {
		notifType = "info"
	}

	config.DB.Create(&models.Notification{
		UtilisateurID: utilisateurID,
		Titre:         titre,
		Message:       message,
		Type:          notifType,
		Lu:            false,
	})
}

func notifyAdmins(titre string, message string, notifType string, excludeUserID uint) {
	var admins []models.Utilisateur
	query := config.DB.
		Joins("JOIN utilisateurs_roles ON utilisateurs_roles.utilisateur_id = utilisateurs.id").
		Joins("JOIN roles ON roles.id = utilisateurs_roles.role_id").
		Where("roles.nom = ? AND utilisateurs.actif = ?", "admin", true)

	if excludeUserID != 0 {
		query = query.Where("utilisateurs.id <> ?", excludeUserID)
	}
	if err := query.Find(&admins).Error; err != nil {
		return
	}

	for _, admin := range admins {
		createNotification(admin.ID, titre, message, notifType)
	}
}

func notifyActiveUsers(titre string, message string, notifType string, excludeUserID uint) {
	var users []models.Utilisateur
	query := config.DB.Where("actif = ?", true)
	if excludeUserID != 0 {
		query = query.Where("id <> ?", excludeUserID)
	}
	if err := query.Find(&users).Error; err != nil {
		return
	}

	for _, user := range users {
		createNotification(user.ID, titre, message, notifType)
	}
}
