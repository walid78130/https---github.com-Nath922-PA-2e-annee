package handlers

import "API/config"

func dbColumnExists(tableName string, columnName string) bool {
	var count int64
	config.DB.Raw(`
		SELECT COUNT(*)
		FROM information_schema.COLUMNS
		WHERE TABLE_SCHEMA = DATABASE()
		  AND TABLE_NAME = ?
		  AND COLUMN_NAME = ?
	`, tableName, columnName).Scan(&count)
	return count > 0
}
