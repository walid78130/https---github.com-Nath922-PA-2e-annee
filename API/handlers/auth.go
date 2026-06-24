package handlers

import (
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"

	"API/config"
	"API/models"
	"API/services"
)

func Register(c *gin.Context) {
	var input models.RegisterInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var existing models.Utilisateur
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if result := config.DB.Where("email = ?", email).First(&existing); result.Error == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Cet email est déjà utilisé"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(input.MotDePasse), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	user := models.Utilisateur{
		Nom:        strings.TrimSpace(input.Nom),
		Prenom:     strings.TrimSpace(input.Prenom),
		Email:      email,
		MotDePasse: string(hash),
		Telephone:  strings.TrimSpace(input.Telephone),
		LangueID:   1,
	}

	tx := config.DB.Begin()
	if err := tx.Create(&user).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'utilisateur"})
		return
	}

	var selectedRole models.Role
	if err := tx.Where("nom = ?", input.TypeUtilisateur).First(&selectedRole).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusBadRequest, gin.H{"error": "Type d'utilisateur invalide"})
		return
	}

	if err := tx.Model(&user).Association("Roles").Append(&selectedRole); err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'attribuer le rôle utilisateur"})
		return
	}

	if input.TypeUtilisateur == "particulier" {
		particulier := models.Particulier{UtilisateurID: user.ID}
		if err := tx.Create(&particulier).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le profil particulier"})
			return
		}
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de finaliser la création du compte"})
		return
	}

	user.Roles = []models.Role{selectedRole}

	go services.SendEmail(
		user.Email,
		"Bienvenue sur UpcycleConnect",
		fmt.Sprintf(`
			<h2>Bienvenue %s !</h2>
			<p>Votre compte UpcycleConnect a bien été créé.</p>
			<p>Vous pouvez maintenant gérer vos annonces, dépôts, événements et projets depuis votre espace.</p>
			<p><i>L'équipe UpcycleConnect</i></p>
		`, user.Prenom),
	)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Compte créé avec succès",
		"user": gin.H{
			"id":     user.ID,
			"nom":    user.Nom,
			"prenom": user.Prenom,
			"email":  user.Email,
			"roles":  []string{selectedRole.Nom},
		},
	})
}

func Login(c *gin.Context) {
	var input models.LoginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var user models.Utilisateur
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if err := config.DB.Preload("Roles").Where("email = ?", email).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email ou mot de passe incorrect"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.MotDePasse), []byte(input.MotDePasse)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email ou mot de passe incorrect"})
		return
	}

	if !user.Actif {
		c.JSON(http.StatusForbidden, gin.H{"error": "Compte désactivé. Contactez l'administration."})
		return
	}

	ensureDefaultParticulierRole(&user)

	var roles []string
	for _, r := range user.Roles {
		roles = append(roles, r.Nom)
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"utilisateur_id": user.ID,
		"email":          user.Email,
		"roles":          roles,
		"exp":            time.Now().Add(24 * time.Hour).Unix(),
	})

	tokenString, err := token.SignedString([]byte(os.Getenv("JWT_SECRET")))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur génération token"})
		return
	}

	now := time.Now()
	config.DB.Model(&user).Update("derniere_connexion", now)

	c.JSON(http.StatusOK, gin.H{
		"token": tokenString,
		"user": gin.H{
			"id":     user.ID,
			"nom":    user.Nom,
			"prenom": user.Prenom,
			"email":  user.Email,
			"roles":  roles,
		},
	})
}

func Me(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	var user models.Utilisateur
	if err := config.DB.Preload("Roles").First(&user, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Utilisateur introuvable"})
		return
	}

	c.JSON(http.StatusOK, user)
}

func ensureDefaultParticulierRole(user *models.Utilisateur) {
	if len(user.Roles) > 0 {
		return
	}

	var particulierRole models.Role
	if err := config.DB.Where("nom = ?", "particulier").First(&particulierRole).Error; err != nil {
		return
	}

	config.DB.Model(user).Association("Roles").Append(&particulierRole)
	user.Roles = []models.Role{particulierRole}
}
