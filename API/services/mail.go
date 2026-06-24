package services

import (
	"fmt"
	"html"
	"net/smtp"
	"os"
	"strings"
)

func MailConfigured() bool {
	return os.Getenv("SMTP_HOST") != "" &&
		os.Getenv("SMTP_USER") != "" &&
		os.Getenv("SMTP_PASS") != ""
}

func SendEmail(to string, subject string, body string) error {
	from := strings.TrimSpace(os.Getenv("SMTP_FROM"))
	pass := strings.TrimSpace(os.Getenv("SMTP_PASS"))
	user := strings.TrimSpace(os.Getenv("SMTP_USER"))
	host := strings.TrimSpace(os.Getenv("SMTP_HOST"))
	port := strings.TrimSpace(os.Getenv("SMTP_PORT"))
	to = strings.TrimSpace(to)
	subject = sanitizeHeader(subject)

	if from == "" {
		from = user
	}
	if port == "" {
		port = "587"
	}

	if host == "" || user == "" || pass == "" {
		fmt.Printf("\n--- [SIMULATION EMAIL] ---\nTo: %s\nSubject: %s\nBody: %s\n--------------------------\n\n", to, subject, body)
		return nil
	}

	header := make(map[string]string)
	header["From"] = from
	header["To"] = to
	header["Subject"] = subject
	header["MIME-Version"] = "1.0"
	header["Content-Type"] = "text/html; charset=\"UTF-8\""

	message := ""
	for k, v := range header {
		message += fmt.Sprintf("%s: %s\r\n", k, v)
	}
	message += "\r\n" + body

	auth := smtp.PlainAuth("", user, pass, host)
	err := smtp.SendMail(host+":"+port, auth, from, []string{to}, []byte(message))

	if err != nil {
		fmt.Printf("Erreur d'envoi d'email à %s: %v\n", to, err)
		return err
	}

	return nil
}

func PlainTextToHTML(text string) string {
	escaped := html.EscapeString(text)
	escaped = strings.ReplaceAll(escaped, "\r\n", "\n")
	escaped = strings.ReplaceAll(escaped, "\n", "<br>")
	return "<p>" + escaped + "</p>"
}

func sanitizeHeader(value string) string {
	value = strings.ReplaceAll(value, "\r", "")
	value = strings.ReplaceAll(value, "\n", "")
	return strings.TrimSpace(value)
}
