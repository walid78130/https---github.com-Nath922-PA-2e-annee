package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"API/config"
	"API/models"
)

func GetCategories(c *gin.Context) {
	var categories []models.CategorieObjet
	if err := config.DB.Where("parent_id IS NULL").Preload("SubCategories").Find(&categories).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erreur serveur"})
		return
	}
	c.JSON(http.StatusOK, categories)
}

func CreateCategorie(c *gin.Context) {
	var input models.CategorieInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	cat := models.CategorieObjet{
		Nom:         input.Nom,
		Description: input.Description,
		Icone:       input.Icone,
		ParentID:    input.ParentID,
	}

	if err := config.DB.Create(&cat).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer la catégorie"})
		return
	}

	c.JSON(http.StatusCreated, cat)
}

func UpdateCategorie(c *gin.Context) {
	id := c.Param("id")
	var cat models.CategorieObjet
	if err := config.DB.First(&cat, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Catégorie introuvable"})
		return
	}

	var input models.CategorieInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	config.DB.Model(&cat).Updates(models.CategorieObjet{
		Nom:         input.Nom,
		Description: input.Description,
		Icone:       input.Icone,
		ParentID:    input.ParentID,
	})

	c.JSON(http.StatusOK, cat)
}

func DeleteCategorie(c *gin.Context) {
	id := c.Param("id")
	if err := config.DB.Delete(&models.CategorieObjet{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de supprimer la catégorie"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Catégorie supprimée"})
}
