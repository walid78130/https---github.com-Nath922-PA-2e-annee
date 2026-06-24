package models

type CategorieObjet struct {
	ID          uint             `json:"id" gorm:"primaryKey"`
	Nom         string           `json:"nom" gorm:"not null"`
	Description string           `json:"description"`
	Icone       string           `json:"icone"`
	ParentID    *uint            `json:"parent_id"`
	SubCategories []CategorieObjet `json:"sub_categories,omitempty" gorm:"foreignKey:ParentID"`
}

func (CategorieObjet) TableName() string {
	return "categories_objets"
}

type CategorieInput struct {
	Nom         string `json:"nom" binding:"required"`
	Description string `json:"description"`
	Icone       string `json:"icone"`
	ParentID    *uint  `json:"parent_id"`
}
