namespace backend.Application.DTOs.Rentals;

public class ReturnResponseDto
{
    // Zugehörige Bestandsposition
    public int SkateId { get; set; }

    // Modellinformationen des zurückgegebenen Schlittschuhpaars
    public string Type { get; set; } = string.Empty;

    public string Category { get; set; } = string.Empty;

    public string Color { get; set; } = string.Empty;

    public int Size { get; set; }

    // Aktueller Lagerort des zurückgegebenen Schlittschuhpaars
    public string StorageLocation { get; set; } = string.Empty;
}