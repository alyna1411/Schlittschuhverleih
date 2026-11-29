namespace backend.Application.DTOs.Skates;

public class SkateResponseDto
{
    public int Id { get; set; }

    public string Type { get; set; } = string.Empty;

    public string Category { get; set; } = string.Empty;

    public string Color { get; set; } = string.Empty;

    public int Size { get; set; }

    // Gesamtanzahl der Paare einschließlich ausgeliehener Paare
    public int TotalQuantity { get; set; }

    // Anzahl der aktuell verfügbaren Paare
    public int AvailableQuantity { get; set; }

    // Regalfachcode (A1.1 - C3.3)
    public string StorageLocation { get; set; } = string.Empty;
}