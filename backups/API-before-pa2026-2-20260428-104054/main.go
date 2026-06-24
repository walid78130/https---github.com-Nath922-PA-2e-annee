package main

import (
	"net"
	"os"
	"strings"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"

	"API/config"
	_ "API/docs"
	"API/routes"

	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
)

// @title API UpcycleConnect
// @version 1.0
// @description Backend de la plateforme UpcycleConnect (Mission 1)
// @termsOfService http://swagger.io/terms/

// @contact.name Support UpcycleConnect
// @contact.email contact@upcycleconnect.fr

// @host localhost:8080
// @BasePath /

// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization

func main() {
	godotenv.Load()

	config.ConnectDB()

	r := gin.Default()

	// Configuration du CORS pour permettre au frontend de communiquer avec l'API
	r.Use(cors.New(cors.Config{
		AllowOriginFunc: func(origin string) bool {
			if origin == "" {
				return false
			}

			origin = strings.TrimSpace(origin)
			host := origin
			if strings.Contains(origin, "://") {
				parts := strings.SplitN(origin, "://", 2)
				host = parts[1]
			}

			host = strings.Split(host, "/")[0]
			host = strings.Split(host, ":")[0]

			if host == "localhost" || host == "127.0.0.1" {
				return true
			}

			ip := net.ParseIP(host)
			return ip != nil && (ip.IsPrivate() || ip.IsLoopback())
		},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
	}))

	routes.SetupRoutes(r)

	// Swagger Route
	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	r.Run(":" + port)
}
