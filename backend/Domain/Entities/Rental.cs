namespace backend.Domain.Entities;

public class Rental
{
    public int Id { get; set; }

    // Fremdschlüssel zur ausgeliehenen Bestandsposition
    public int SkateId { get; set; }

    // Navigationseigenschaft zum zugehörigen Schlittschuhbestand
    public Skate Skate { get; set; } = null!;

    // Zeitpunkt der Ausleihe (UTC)
    public DateTime RentedAt { get; set; }

    // Eindeutiger Rückgabecode
    public string ReturnCode { get; set; } = string.Empty;
}