namespace backend.Application.DTOs.Storage;

public class StorageLocationResponseDto
{
    // Technische Identifikation des Regalfachs
    public int Id { get; set; }

    // Regalfachcode (A1.1 - C3.3)
    public string Code { get; set; } = string.Empty;

    // Maximale Anzahl Schlittschuhpaare pro Regalfach
    public int MaxCapacity { get; set; }

    // Belegte Kapazität einschließlich ausgeliehener Paare
    public int OccupiedPairs { get; set; }

    // Verbleibende freie Regalfachkapazität
    public int FreeCapacity { get; set; }
}