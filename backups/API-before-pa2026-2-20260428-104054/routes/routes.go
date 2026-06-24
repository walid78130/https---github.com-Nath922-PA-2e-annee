package routes

import (
	"github.com/gin-gonic/gin"

	"API/handlers"
	"API/middleware"
)

func SetupRoutes(r *gin.Engine) {

	// Routes publiques
	api := r.Group("/api")
	{
		// Auth
		auth := api.Group("/auth")
		{
			auth.POST("/register", handlers.Register)
			auth.POST("/login", handlers.Login)
		}
	}

	// Routes protégées (JWT obligatoire)
	protected := r.Group("/api")
	protected.Use(middleware.AuthRequired())
	{
		// Profil
		protected.GET("/auth/me", handlers.Me)
		// Annonces
		protected.GET("/annonces", handlers.GetAnnonces)
		protected.GET("/annonces/:id", handlers.GetAnnonce)
		protected.POST("/annonces", handlers.CreateAnnonce)
		protected.PUT("/annonces/:id", handlers.UpdateAnnonce)
		protected.DELETE("/annonces/:id", handlers.DeleteAnnonce)
		protected.PUT("/annonces/:id/valider", handlers.ValiderAnnonce)

		// Conteneurs
		protected.GET("/conteneurs", handlers.GetConteneurs)
		protected.POST("/conteneurs/demandes", handlers.CreerDemandeDepot)
		protected.GET("/conteneurs/demandes", handlers.GetMesDemandes)
		protected.GET("/conteneurs/demandes/toutes", handlers.GetToutesDemandes)
		protected.PUT("/conteneurs/demandes/:id/valider", handlers.ValiderDemandeDepot)
		protected.PUT("/conteneurs/demandes/:id/scanner", handlers.ScannerCodeBarcode)

		// Événements
		protected.GET("/evenements", handlers.GetEvenements)
		protected.GET("/evenements/:id", handlers.GetEvenement)
		protected.POST("/evenements", handlers.CreateEvenement)
		protected.PUT("/evenements/:id/valider", handlers.ValiderEvenement)
		protected.POST("/evenements/:id/inscrire", handlers.InscrireEvenement)
		protected.GET("/evenements/:id/inscrits", handlers.GetInscrits)
		protected.DELETE("/evenements/:id/inscrire", handlers.AnnulerInscription)

		// Projets
		protected.GET("/projets", handlers.GetProjets)
		protected.GET("/projets/mes-projets", handlers.GetMesProjets)
		protected.GET("/projets/:id", handlers.GetProjet)
		protected.POST("/projets", handlers.CreateProjet)
		protected.PUT("/projets/:id", handlers.UpdateProjet)
		protected.PUT("/projets/:id/publier", handlers.PublierProjet)
		protected.POST("/projets/:id/etapes", handlers.AddEtapeProjet)
		protected.GET("/projets/:id/etapes", handlers.GetEtapesProjet)

		// Score
		protected.GET("/scores/mon-score", handlers.GetMonScore)

		// Profil utilisateur
		protected.GET("/utilisateurs/profil", handlers.GetProfil)
		protected.PUT("/utilisateurs/profil", handlers.UpdateProfil)
		protected.PUT("/utilisateurs/tutoriel-vu", handlers.MarquerTutorielVu)

		// Notifications
		protected.GET("/utilisateurs/notifications", handlers.GetNotifications)
		protected.PUT("/utilisateurs/notifications/:id/lire", handlers.MarquerNotificationLue)
		protected.PUT("/utilisateurs/notifications/tout-lire", handlers.MarquerToutesLues)

		// Admin
		protected.GET("/admin/utilisateurs", handlers.GetAllUtilisateurs)
		protected.PUT("/admin/utilisateurs/:id/activer", handlers.ToggleUtilisateurActif)
	}
}
