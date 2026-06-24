package routes

import (
	"github.com/gin-gonic/gin"

	"API/handlers"
	"API/middleware"
)

func SetupRoutes(r *gin.Engine) {

	api := r.Group("/api")
	{
		auth := api.Group("/auth")
		{
			auth.POST("/register", handlers.Register)
			auth.POST("/login", handlers.Login)
		}
		api.GET("/i18n/langues", handlers.GetLangues)
		api.GET("/i18n/:code", handlers.GetTraductions)
		api.POST("/stripe/webhook", handlers.StripeWebhook)
	}

	protected := r.Group("/api")
	protected.Use(middleware.AuthRequired())
	{
		protected.GET("/auth/me", handlers.Me)
		protected.GET("/references", handlers.GetReferences)
		protected.GET("/references/types-evenements", handlers.GetTypesEvenements)
		protected.GET("/references/catalogue-types", handlers.GetCatalogueTypes)
		protected.GET("/references/sites", handlers.GetSites)
		protected.GET("/annonces", handlers.GetAnnonces)
		protected.GET("/annonces/:id", handlers.GetAnnonce)
		protected.POST("/annonces", handlers.CreateAnnonce)
		protected.POST("/annonces/:id/reserver", handlers.ReserveAnnonce)
		protected.PUT("/annonces/:id", handlers.UpdateAnnonce)
		protected.DELETE("/annonces/:id", handlers.DeleteAnnonce)

		protected.GET("/conteneurs", handlers.GetConteneurs)
		protected.POST("/conteneurs/demandes", handlers.CreerDemandeDepot)
		protected.GET("/conteneurs/demandes", handlers.GetMesDemandes)
		protected.GET("/conteneurs/demandes/toutes", handlers.GetToutesDemandes)
		protected.PUT("/conteneurs/demandes/:id/scanner", handlers.ScannerCodeBarcode)

		protected.GET("/evenements", handlers.GetEvenements)
		protected.GET("/evenements/mes-inscriptions", handlers.GetMesInscriptionsEvenements)
		protected.GET("/evenements/:id", handlers.GetEvenement)
		protected.POST("/evenements", handlers.CreateEvenement)
		protected.POST("/evenements/:id/inscrire", handlers.InscrireEvenement)
		protected.GET("/evenements/:id/inscrits", handlers.GetInscrits)
		protected.DELETE("/evenements/:id/inscrire", handlers.AnnulerInscription)

		protected.GET("/projets", handlers.GetProjets)
		protected.GET("/projets/mes-projets", handlers.GetMesProjets)
		protected.GET("/projets/:id", handlers.GetProjet)
		protected.POST("/projets", handlers.CreateProjet)
		protected.PUT("/projets/:id", handlers.UpdateProjet)
		protected.PUT("/projets/:id/publier", handlers.PublierProjet)
		protected.POST("/projets/:id/etapes", handlers.AddEtapeProjet)
		protected.GET("/projets/:id/etapes", handlers.GetEtapesProjet)

		protected.GET("/scores/mon-score", handlers.GetMonScore)

		protected.GET("/catalogue", handlers.GetCatalogueServices)
		protected.POST("/catalogue", handlers.CreateCatalogueService)
		protected.POST("/catalogue/:id/reserver", handlers.ReserveCatalogueService)
		protected.GET("/business/summary", handlers.GetBusinessSummary)
		protected.GET("/paiements", handlers.GetPaiements)
		protected.POST("/paiements/:id/checkout", handlers.CreateStripeCheckoutSession)
		protected.POST("/paiements/checkout-groupe", handlers.CreateStripeCheckoutGroupSession)
		protected.POST("/paiements/stripe/sync", handlers.SyncStripeCheckoutSession)
		protected.PUT("/paiements/:id/annuler", handlers.CancelPaiement)
		protected.GET("/documents", handlers.GetDocuments)
		protected.GET("/conseils", handlers.GetConseils)
		protected.POST("/conseils", handlers.CreateConseil)
		protected.GET("/conseils/:id", handlers.GetConseil)
		protected.GET("/forums/categories", handlers.GetForumCategories)
		protected.GET("/forums/sujets", handlers.GetForumSubjects)
		protected.POST("/forums/sujets", handlers.CreateForumSubject)
		protected.GET("/forums/sujets/:id/messages", handlers.GetForumMessages)
		protected.POST("/forums/sujets/:id/messages", handlers.CreateForumMessage)
		protected.PUT("/forums/messages/:id/signaler", handlers.ReportForumMessage)
		protected.PUT("/forums/messages/:id/moderer", handlers.ModerateForumMessage)
		protected.PUT("/forums/sujets/:id/statut", handlers.UpdateForumSubjectStatus)

		protected.GET("/utilisateurs/profil", handlers.GetProfil)
		protected.PUT("/utilisateurs/profil", handlers.UpdateProfil)
		protected.PUT("/utilisateurs/langue", handlers.UpdateLangueUtilisateur)
		protected.PUT("/utilisateurs/tutoriel-vu", handlers.MarquerTutorielVu)

		protected.GET("/utilisateurs/notifications", handlers.GetNotifications)
		protected.PUT("/utilisateurs/notifications/:id/lire", handlers.MarquerNotificationLue)
		protected.PUT("/utilisateurs/notifications/tout-lire", handlers.MarquerToutesLues)

		admin := protected.Group("/admin")
		admin.Use(middleware.AdminRequired())
		{
			admin.GET("/utilisateurs", handlers.GetAllUtilisateurs)
			admin.PUT("/utilisateurs/:id/activer", handlers.ToggleUtilisateurActif)
			admin.POST("/utilisateurs/:id/mail", handlers.AdminSendEmailToUser)
			admin.POST("/mails/test", handlers.AdminSendTestEmail)
			admin.POST("/i18n/langues", handlers.AdminCreateLangue)
			admin.PUT("/i18n/:code", handlers.AdminUpsertTraductions)
			admin.POST("/catalogue", handlers.CreateCatalogueService)
			admin.PUT("/catalogue/:id/activer", handlers.ToggleCatalogueService)
			admin.DELETE("/catalogue/:id", handlers.DeleteCatalogueService)
			admin.POST("/conseils", handlers.CreateConseil)
			admin.PUT("/conseils/:id", handlers.UpdateConseil)
			admin.PUT("/conseils/:id/publier", handlers.PublishConseil)
			admin.PUT("/conseils/:id/archiver", handlers.ArchiveConseil)
			admin.DELETE("/conseils/:id", handlers.DeleteConseil)

			admin.GET("/annonces", handlers.AdminGetAllAnnonces)
			admin.PUT("/annonces/:id/valider", handlers.ValiderAnnonce)
			admin.PUT("/annonces/:id/refuser", handlers.RefuserAnnonce)

			admin.GET("/projets", handlers.AdminGetAllProjets)
			admin.PUT("/projets/:id/valider", handlers.AdminValiderProjet)
			admin.PUT("/projets/:id/refuser", handlers.AdminRefuserProjet)

			admin.GET("/categories", handlers.GetCategories)
			admin.POST("/categories", handlers.CreateCategorie)
			admin.PUT("/categories/:id", handlers.UpdateCategorie)
			admin.DELETE("/categories/:id", handlers.DeleteCategorie)
			admin.POST("/forums/categories", handlers.AdminCreateForumCategory)

			admin.POST("/conteneurs", handlers.AdminCreateConteneur)
			admin.PUT("/conteneurs/:id/activer", handlers.AdminToggleConteneur)
			admin.POST("/conteneurs/:id/boxes", handlers.AdminCreateBox)
			admin.PUT("/conteneurs/demandes/:id/valider", handlers.ValiderDemandeDepot)
			admin.GET("/evenements", handlers.AdminGetAllEvenements)
			admin.POST("/evenements", handlers.AdminCreateEvenement)
			admin.PUT("/evenements/:id/valider", handlers.ValiderEvenement)
			admin.PUT("/evenements/:id/refuser", handlers.RefuserEvenement)
			admin.DELETE("/evenements/:id", handlers.DeleteEvenement)
			admin.DELETE("/evenements/:id/inscrits/:inscription_id", handlers.EjecterInscritEvenement)
		}

	}
}
