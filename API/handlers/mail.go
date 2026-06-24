package handlers

import (
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
	"API/services"
)

type mailInput struct {
	Subject string `json:"subject" binding:"required"`
	Body    string `json:"body" binding:"required"`
}

type testMailInput struct {
	To      string `json:"to" binding:"required,email"`
	Subject string `json:"subject"`
	Body    string `json:"body"`
}

func AdminSendEmailToUser(c *gin.Context) {
	id := c.Param("id")

	var input mailInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var user models.Utilisateur
	if err := config.DB.First(&user, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Utilisateur introuvable"})
		return
	}

	body := fmt.Sprintf(`
		<h2>Bonjour %s,</h2>
		%s
		<p><i>L'équipe UpcycleConnect</i></p>
	`, user.Prenom, services.PlainTextToHTML(input.Body))

	if err := services.SendEmail(user.Email, input.Subject, body); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'envoyer l'email"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":   "Email envoyé",
		"simulated": !services.MailConfigured(),
	})
}

func AdminSendTestEmail(c *gin.Context) {
	var input testMailInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	subject := input.Subject
	if subject == "" {
		subject = "Test email UpcycleConnect"
	}

	body := input.Body
	if body == "" {
		body = "Ceci est un email de test envoyé depuis UpcycleConnect."
	}

	if err := services.SendEmail(input.To, subject, services.PlainTextToHTML(body)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'envoyer l'email de test"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":   "Email de test envoyé",
		"simulated": !services.MailConfigured(),
	})
}
