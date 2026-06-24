package services

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

func WriteSimplePDF(webPath string, title string, lines []string) error {
	localPath, err := webPathToLocalUploadPath(webPath)
	if err != nil {
		return err
	}

	if err := os.MkdirAll(filepath.Dir(localPath), 0755); err != nil {
		return err
	}

	content := buildSimplePDF(title, lines)
	return os.WriteFile(localPath, content, 0644)
}

func webPathToLocalUploadPath(webPath string) (string, error) {
	cleanPath := filepath.Clean(strings.TrimSpace(webPath))
	cleanPath = strings.TrimPrefix(cleanPath, string(filepath.Separator))
	cleanPath = strings.TrimPrefix(cleanPath, "uploads"+string(filepath.Separator))

	if cleanPath == "." || strings.HasPrefix(cleanPath, "..") {
		return "", fmt.Errorf("chemin PDF invalide")
	}

	return filepath.Join("uploads", cleanPath), nil
}

func buildSimplePDF(title string, lines []string) []byte {
	stream := buildPDFTextStream(title, lines)
	objects := []string{
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(stream), stream),
	}

	var buffer bytes.Buffer
	offsets := make([]int, 0, len(objects)+1)
	buffer.WriteString("%PDF-1.4\n")
	offsets = append(offsets, 0)

	for index, object := range objects {
		offsets = append(offsets, buffer.Len())
		buffer.WriteString(fmt.Sprintf("%d 0 obj\n%s\nendobj\n", index+1, object))
	}

	xrefOffset := buffer.Len()
	buffer.WriteString(fmt.Sprintf("xref\n0 %d\n", len(offsets)))
	buffer.WriteString("0000000000 65535 f \n")
	for _, offset := range offsets[1:] {
		buffer.WriteString(fmt.Sprintf("%010d 00000 n \n", offset))
	}
	buffer.WriteString(fmt.Sprintf("trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(offsets), xrefOffset))

	return buffer.Bytes()
}

func buildPDFTextStream(title string, lines []string) string {
	var builder strings.Builder
	builder.WriteString("BT\n")
	builder.WriteString("/F1 18 Tf\n")
	builder.WriteString("50 792 Td\n")
	builder.WriteString(fmt.Sprintf("(%s) Tj\n", pdfEscape(title)))
	builder.WriteString("/F1 11 Tf\n")

	currentYStep := -30
	for _, line := range wrapPDFLines(lines, 92) {
		builder.WriteString(fmt.Sprintf("0 %d Td\n", currentYStep))
		builder.WriteString(fmt.Sprintf("(%s) Tj\n", pdfEscape(line)))
		currentYStep = -16
	}

	builder.WriteString("ET")
	return builder.String()
}

func wrapPDFLines(lines []string, max int) []string {
	wrapped := make([]string, 0, len(lines))
	for _, line := range lines {
		remaining := strings.TrimSpace(line)
		for len(remaining) > max {
			cut := strings.LastIndex(remaining[:max], " ")
			if cut < 40 {
				cut = max
			}
			wrapped = append(wrapped, strings.TrimSpace(remaining[:cut]))
			remaining = strings.TrimSpace(remaining[cut:])
		}
		wrapped = append(wrapped, remaining)
	}
	return wrapped
}

func pdfEscape(value string) string {
	value = strings.ReplaceAll(value, "\\", "\\\\")
	value = strings.ReplaceAll(value, "(", "\\(")
	value = strings.ReplaceAll(value, ")", "\\)")
	value = strings.ReplaceAll(value, "\r", " ")
	value = strings.ReplaceAll(value, "\n", " ")
	return value
}
