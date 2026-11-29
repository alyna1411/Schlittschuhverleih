namespace backend.Domain.Entities;

public class Skate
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

    // Required FK (Fremdschlüssel) zum Regalfach
    public int StorageLocationId { get; set; }

    // Navigationseigenschaft
    public StorageLocation StorageLocationEntity { get; set; } = null!;
}