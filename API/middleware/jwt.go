package middleware

import (
	"net/http"
	"os"
	"strings"

	"API/config"
	"API/models"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

func AuthRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Token manquant"})
			c.Abort()
			return
		}

		parts := strings.Split(authHeader, " ")
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Format du token invalide"})
			c.Abort()
			return
		}

		tokenString := parts[1]

		token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
			return []byte(os.Getenv("JWT_SECRET")), nil
		})

		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Token invalide ou expiré"})
			c.Abort()
			return
		}

		claims, ok := token.Claims.(jwt.MapClaims)
		if !ok {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Token invalide"})
			c.Abort()
			return
		}

		rawUserID, ok := claims["utilisateur_id"].(float64)
		if !ok || rawUserID <= 0 {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Token invalide"})
			c.Abort()
			return
		}

		userID := uint(rawUserID)
		if config.DB != nil {
			var user models.Utilisateur
			if err := config.DB.Select("id", "actif").First(&user, userID).Error; err != nil || !user.Actif {
				c.JSON(http.StatusForbidden, gin.H{"error": "Compte désactivé ou introuvable"})
				c.Abort()
				return
			}
		}

		c.Set("utilisateur_id", userID)

		// On stocke les rôles dans le contexte pour les middlewares suivants
		if roles, ok := claims["roles"].([]interface{}); ok {
			rolesStr := make([]string, 0, len(roles))
			for _, r := range roles {
				if role, ok := r.(string); ok {
					rolesStr = append(rolesStr, role)
				}
			}
			c.Set("roles", rolesStr)
		}

		c.Next()
	}
}

func AdminRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		roles, exists := c.Get("roles")
		if !exists {
			c.JSON(http.StatusForbidden, gin.H{"error": "Accès refusé : aucun rôle trouvé"})
			c.Abort()
			return
		}

		isAdmin := false
		for _, r := range roles.([]string) {
			if r == "admin" {
				isAdmin = true
				break
			}
		}

		if !isAdmin {
			c.JSON(http.StatusForbidden, gin.H{"error": "Accès réservé aux administrateurs"})
			c.Abort()
			return
		}

		c.Next()
	}
}
