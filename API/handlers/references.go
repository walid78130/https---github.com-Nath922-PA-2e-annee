package handlers

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

type referenceOption struct {
	Code  string `json:"code"`
	Label string `json:"label"`
}

type referencesResponse struct {
	TypesEvenements       []models.TypeEvenement `json:"types_evenements"`
	Sites                 []referenceOption      `json:"sites"`
	EvenementStatuts      []referenceOption      `json:"evenement_statuts"`
	CatalogueTypes        []referenceOption      `json:"catalogue_types"`
	AnnonceTypes          []referenceOption      `json:"annonce_types"`
	AnnonceStatuts        []referenceOption      `json:"annonce_statuts"`
	ConseilTypes          []referenceOption      `json:"conseil_types"`
	ForumStatuts          []referenceOption      `json:"forum_statuts"`
	DemandeDepotDecisions []referenceOption      `json:"demande_depot_decisions"`
}

func GetReferences(c *gin.Context) {
	c.JSON(http.StatusOK, referencesResponse{
		TypesEvenements:       loadTypesEvenements(),
		Sites:                 loadSites(),
		EvenementStatuts:      loadOptionsFromColumn("evenements", "statut", defaultEvenementStatuts()),
		CatalogueTypes:        loadCatalogueTypes(),
		AnnonceTypes:          loadOptionsFromColumn("annonces", "type", defaultAnnonceTypes()),
		AnnonceStatuts:        loadOptionsFromColumn("annonces", "statut", defaultAnnonceStatuts()),
		ConseilTypes:          loadOptionsFromColumn("conseils", "type", defaultConseilTypes()),
		ForumStatuts:          loadOptionsFromColumn("forums_sujets", "statut", defaultForumStatuts()),
		DemandeDepotDecisions: loadOptionsFromColumn("demandes_depot", "decision_check", defaultDemandeDepotDecisions()),
	})
}

func GetTypesEvenements(c *gin.Context) {
	c.JSON(http.StatusOK, loadTypesEvenements())
}

func GetCatalogueTypes(c *gin.Context) {
	c.JSON(http.StatusOK, loadCatalogueTypes())
}

func GetSites(c *gin.Context) {
	c.JSON(http.StatusOK, loadSites())
}

func loadTypesEvenements() []models.TypeEvenement {
	var eventTypes []models.TypeEvenement
	config.DB.
		Model(&models.TypeEvenement{}).
		Select("MIN(id) AS id, nom").
		Group("nom").
		Order("nom ASC").
		Find(&eventTypes)
	return eventTypes
}

func loadCatalogueTypes() []referenceOption {
	return loadOptionsFromColumn("catalogue_services", "type", []referenceOption{})
}

func loadSites() []referenceOption {
	rows, err := config.DB.
		Table("sites").
		Select("id, nom, ville").
		Where("actif = ?", true).
		Order("nom ASC").
		Rows()
	if err != nil {
		return []referenceOption{}
	}
	defer rows.Close()

	options := make([]referenceOption, 0)
	for rows.Next() {
		var id uint64
		var nom string
		var ville string
		if err := rows.Scan(&id, &nom, &ville); err != nil {
			continue
		}
		label := strings.TrimSpace(nom)
		if strings.TrimSpace(ville) != "" {
			label = label + " - " + strings.TrimSpace(ville)
		}
		options = append(options, referenceOption{Code: strconv.FormatUint(id, 10), Label: label})
	}
	return options
}

func loadOptionsFromColumn(tableName string, columnName string, fallback []referenceOption) []referenceOption {
	rows, err := config.DB.
		Table(tableName).
		Select(columnName + " AS code").
		Where(columnName + " IS NOT NULL AND " + columnName + " <> ''").
		Group(columnName).
		Order(columnName + " ASC").
		Rows()
	if err != nil {
		return fallback
	}
	defer rows.Close()

	options := make([]referenceOption, 0)
	seen := map[string]bool{}
	for rows.Next() {
		var code string
		if err := rows.Scan(&code); err != nil {
			continue
		}
		option := optionFromCode(code)
		if option.Code == "" || seen[option.Code] {
			continue
		}
		seen[option.Code] = true
		options = append(options, option)
	}

	for _, option := range fallback {
		if option.Code == "" || seen[option.Code] {
			continue
		}
		seen[option.Code] = true
		options = append(options, option)
	}

	return options
}

func optionFromCode(code string) referenceOption {
	trimmed := strings.TrimSpace(code)
	if trimmed == "" {
		return referenceOption{}
	}

	labels := map[string]string{
		"abonnement":            "Abonnement",
		"archive":               "Archivé",
		"astuce":                "Astuce",
		"atelier":               "Atelier",
		"autre":                 "Autre",
		"brouillon":             "Brouillon",
		"cloturee":              "Clôturée",
		"conseil":               "Conseil",
		"don":                   "Don",
		"en_attente":            "En attente",
		"en_attente_validation": "En attente",
		"epingle":               "Épinglé",
		"ferme":                 "Fermé",
		"formation":             "Formation",
		"news":                  "Actualité",
		"ouvert":                "Ouvert",
		"publie":                "Publié",
		"refuse":                "Refusé",
		"refusee":               "Refusée",
		"refuse_projet":         "Projet refusé",
		"ressource_pedagogique": "Ressource pédagogique",
		"service":               "Service",
		"supprime":              "Supprimé",
		"valide":                "Publié",
		"validee":               "Publiée",
		"vente":                 "Vente",
	}
	if label, ok := labels[trimmed]; ok {
		return referenceOption{Code: trimmed, Label: label}
	}

	label := strings.ReplaceAll(trimmed, "_", " ")
	return referenceOption{Code: trimmed, Label: strings.ToUpper(label[:1]) + label[1:]}
}

func defaultAnnonceTypes() []referenceOption {
	return []referenceOption{optionFromCode("don"), optionFromCode("vente")}
}

func defaultEvenementStatuts() []referenceOption {
	return []referenceOption{optionFromCode("en_attente_validation"), optionFromCode("valide"), optionFromCode("refuse")}
}

func defaultAnnonceStatuts() []referenceOption {
	return []referenceOption{optionFromCode("en_attente"), optionFromCode("validee"), optionFromCode("refusee"), optionFromCode("cloturee")}
}

func defaultConseilTypes() []referenceOption {
	return []referenceOption{optionFromCode("conseil"), optionFromCode("astuce"), optionFromCode("news"), optionFromCode("ressource_pedagogique")}
}

func defaultForumStatuts() []referenceOption {
	return []referenceOption{optionFromCode("ouvert"), optionFromCode("epingle"), optionFromCode("ferme"), optionFromCode("supprime")}
}

func defaultDemandeDepotDecisions() []referenceOption {
	return []referenceOption{optionFromCode("don"), optionFromCode("vente"), optionFromCode("refuse")}
}
