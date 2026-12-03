namespace backend.Application.DTOs.Rentals;

public class RentalResponseDto
{
    // Technische Identifikation der Ausleihe
    public int Id { get; set; }

    // Zugehörige Bestandsposition
    public int SkateId { get; set; }

    // Modellinformationen des ausgeliehenen Schlittschuhpaars
    public string Type { get; set; } = string.Empty;

    public string Category { get; set; } = string.Empty;

    public string Color { get; set; } = string.Empty;

    public int Size { get; set; }

    // Zeitpunkt der Ausleihe (UTC)
    public DateTime RentedAt { get; set; }

    // Individueller Rückgabecode
    public string ReturnCode { get; set; } = string.Empty;
}