package handlers

import (
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"

	"API/config"
	"API/models"
)

func loadUserRoles(userID uint) ([]string, error) {
	var roles []string

	err := config.DB.
		Table("roles").
		Joins("JOIN utilisateurs_roles ON utilisateurs_roles.role_id = roles.id").
		Where("utilisateurs_roles.utilisateur_id = ?", userID).
		Order("roles.id ASC").
		Pluck("roles.nom", &roles).Error

	return roles, err
}

// Register godoc
// @Summary Inscription utilisateur
// @Description Crée un nouveau compte pour un particulier, artisan ou professionnel
// @Tags Authentification
// @Accept json
// @Produce json
// @Param input body models.RegisterInput true "Informations d'inscription"
// @Success 201 {object} map[string]interface{}
// @Failure 400 {object} map[string]interface{}
// @Failure 409 {object} map[string]interface{}
// @Router /api/auth/register [post]
func Register(c *gin.Context) {
	var input models.RegisterInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Vérifie si l'email existe déjà
	var existing models.Utilisateur
	if result := config.DB.Where("email = ?", input.Email).First(&existing); result.Error == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Cet email est déjà utilisé"})
		return
	}

	// Hash du mot de passe
	hash, err := bcrypt.GenerateFromPassword([]byte(input.MotDePasse), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	user := models.Utilisateur{
		Nom:        input.Nom,
		Prenom:     input.Prenom,
		Email:      input.Email,
		MotDePasse: string(hash),
		Telephone:  input.Telephone,
		LangueID:   1, // Français par défaut
	}

	tx := config.DB.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	if err := tx.Create(&user).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer l'utilisateur"})
		return
	}

	var particulierRole struct {
		ID uint
	}
	if err := tx.Table("roles").Select("id").Where("nom = ?", "particulier").First(&particulierRole).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Role particulier introuvable"})
		return
	}

	if err := tx.Exec(
		"INSERT INTO utilisateurs_roles (utilisateur_id, role_id) VALUES (?, ?)",
		user.ID,
		particulierRole.ID,
	).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible d'associer le role utilisateur"})
		return
	}

	if err := tx.Create(&models.Particulier{UtilisateurID: user.ID}).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le profil particulier"})
		return
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}

	user.Roles = []string{"particulier"}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Compte créé avec succès",
		"user": gin.H{
			"id":     user.ID,
			"nom":    user.Nom,
			"prenom": user.Prenom,
			"email":  user.Email,
			"roles":  user.Roles,
		},
	})
}

// Login godoc
// @Summary Connexion utilisateur
// @Description Authentification et récupération du token JWT
// @Tags Authentification
// @Accept json
// @Produce json
// @Param input body models.LoginInput true "Informations de connexion"
// @Success 200 {object} map[string]interface{}
// @Failure 400 {object} map[string]interface{}
// @Failure 401 {object} map[string]interface{}
// @Router /api/auth/login [post]
func Login(c *gin.Context) {
	var input models.LoginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Cherche l'utilisateur
	var user models.Utilisateur
	if err := config.DB.Where("email = ?", input.Email).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email ou mot de passe incorrect"})
		return
	}

	// Vérifie le mot de passe
	if err := bcrypt.CompareHashAndPassword([]byte(user.MotDePasse), []byte(input.MotDePasse)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email ou mot de passe incorrect"})
		return
	}

	roles, err := loadUserRoles(user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les roles utilisateur"})
		return
	}
	user.Roles = roles

	// Génère le JWT
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"utilisateur_id": user.ID,
		"email":          user.Email,
		"exp":            time.Now().Add(24 * time.Hour).Unix(),
	})

	tokenString, err := token.SignedString([]byte(os.Getenv("JWT_SECRET")))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur génération token"})
		return
	}

	// Met à jour la dernière connexion
	now := time.Now()
	config.DB.Model(&user).Update("derniere_connexion", now)

	c.JSON(http.StatusOK, gin.H{
		"token": tokenString,
		"user": gin.H{
			"id":     user.ID,
			"nom":    user.Nom,
			"prenom": user.Prenom,
			"email":  user.Email,
			"roles":  user.Roles,
		},
	})
}

// Me godoc
// @Summary Profil utilisateur connecté
// @Description Récupère les données de l'utilisateur actuellement connecté via son token JWT
// @Tags Authentification
// @Security BearerAuth
// @Produce json
// @Success 200 {object} models.Utilisateur
// @Failure 404 {object} map[string]interface{}
// @Router /api/auth/me [get]
func Me(c *gin.Context) {
	userID := c.MustGet("utilisateur_id").(uint)

	var user models.Utilisateur
	if err := config.DB.First(&user, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Utilisateur introuvable"})
		return
	}

	roles, err := loadUserRoles(user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de charger les roles utilisateur"})
		return
	}
	user.Roles = roles

	c.JSON(http.StatusOK, user)
}
